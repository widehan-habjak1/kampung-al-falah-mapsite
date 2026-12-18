"""Match decoded VWorld LoD4 models to GIS footprints and derive KAF facade panels.

Usage (from the PKAF root, Shapely 2.1+):
  python3 scripts/neighborhood/match_blocks.py --name singil --center 126.9147442 37.5131264 --radius 200 \
      --edge-road 신길로60 --out blender/references/singil/blocks.json
  python3 scripts/neighborhood/match_blocks.py --name daesin --center 126.917586 37.511071 --radius 110 \
      --exclude blender/references/singil/blocks.json --out blender/references/daesin/blocks.json

Coordinates are always metres east/north/up from the Masjid Al-Falah origin so every
neighbourhood GLB shares the singil-lane parent. Footprints are accepted at IoU >= 0.62
with no other GIS footprint overlapping more than 5 m2. Recovered from the Fase 6 Singil run.
"""
import argparse
from pathlib import Path
ap=argparse.ArgumentParser()
ap.add_argument('--name',required=True)
ap.add_argument('--center',nargs=2,type=float,required=True)
ap.add_argument('--radius',type=float,default=200)
ap.add_argument('--edge-road',default=None)
ap.add_argument('--exclude',nargs='*',default=[])
ap.add_argument('--out',required=True)
args=ap.parse_args()
import json,math
from shapely import Polygon,Point,LineString,STRtree,union_all,get_parts
from shapely.ops import transform
from shapely.geometry import shape
lon,lat=json.load(open('src/map/mosqueLod4.json'))['origin']
k=6378137*math.cos(math.radians(lat))
def xy(x,y):
 return (round(k*math.radians(x-lon),3),round(k*math.log(math.tan(math.pi/4+math.radians(y)/2)/math.tan(math.pi/4+math.radians(lat)/2)),3))
CX,CY=xy(*args.center)
C=Point(CX,CY)
R=args.radius
def read(name):
 for f in json.load(open('public/data/'+name+'.geojson'))['features']:
  p=f['geometry']['coordinates']
  while isinstance(p[0],list):p=p[0]
  if math.hypot(*xy(*p[:2]))<350 or C.distance(Point(*xy(*p[:2])))<R+150:yield f['properties'],transform(xy,shape(f['geometry'])).buffer(0) if name!='korean-roads' else transform(xy,shape(f['geometry']))
roads=[(p,g) for p,g in read('korean-roads') if g.distance(C)<R+10]
network=union_all([g for p,g in roads])
gis={p['id']:(p,g) for a in ['building-surveys','building-outlines'] for p,g in read(a) if g.area>=30}
ids=list(gis)
idx=STRtree([g for p,g in gis.values()])
skip={p['id'] for p,g in read('building-assumptions')}|{'11560-20990-508675','11560-21976-507828','11560-20869-509359'}
for f in args.exclude:skip|=set(json.load(open(f))['buildings'])
out={};ground={};total=0
for key,m in json.load(open(f'local-data/vworld-3d-models/{args.name}/models.json')).items():
 if key in ['41920990','41920213','41920798','41920581']:continue
 zs=[v[2] for vs,c in m['faces'] for v in vs]
 h=round(max(zs)-min(zs),3)
 if not 3<h<55:continue
 faces=[[[[*xy(a,b),round(z-min(zs),3)] for a,b,z in vs],c] for vs,c in m['faces']]
 poly=union_all([g for vs,c in faces if (g:=Polygon([v[:2] for v in vs])).area>.01])
 if poly.is_empty or poly.centroid.distance(C)>R:continue
 total+=1
 matches=[]
 for i in idx.query(poly):
  id=ids[i];p,g=gis[id]
  overlap=g.intersection(poly).area
  if overlap>0:matches.append((overlap/(g.area+poly.area-overlap),id,overlap))
 if not matches:continue
 score,id,_=max(matches)
 if id in skip or score<.62 or any(o>5 and other!=id for _,other,o in matches):continue
 if any(g.intersection(poly).area>2 for g in ground.values() if g.intersects(poly)):continue
 p,g=gis[id]
 if id in out:continue
 from shapely.ops import nearest_points
 pt=nearest_points(poly.centroid,network)[1]
 out[id]=dict(model=key,tile=m['tile'],height=h,floors=p.get('floors'),iou=round(score,3),r=round(poly.centroid.distance(Point(0,0)),2),street=[round(pt.x,2),round(pt.y,2)],faces=faces)
 ground[id]=poly
print(len(gis),total,len(out),sum(m['r']<100 for m in out.values()),max(m['r'] for m in out.values()),sum(len(m['faces']) for m in out.values()))
print(sorted((m['r'],id,m['height']) for id,m in out.items())[:10])
edge=[]
obstacles=union_all([g for p,g in gis.values()]+list(ground.values())).buffer(.42)
for p,g in roads:
 if not args.edge_road or args.edge_road not in p['name'] or p['width']>10:continue
 others=union_all([r.buffer(2.8) for q,r in roads if r!=g])
 for side in [-1,1]:
  path=g.offset_curve(side*min(2.35,p['width']*.34)).intersection(C.buffer(R-2)).difference(Point(0,0).buffer(21)).difference(obstacles).difference(others)
  for seg in get_parts(path):
   if seg.length>4:edge.append([[round(a,2),round(b,2)] for a,b in seg.simplify(.06).coords])
print(len(edge))
from collections import defaultdict
for id,m in out.items():
 groups=defaultdict(list)
 for vs,c in m['faces']:
  (x,y,z),(a,b,h),(d,e,l)=vs
  nx=(b-y)*(l-z)-(h-z)*(e-y); ny=(h-z)*(d-x)-(a-x)*(l-z)
  if math.hypot(nx,ny)<.12 or abs((a-x)*(e-y)-(b-y)*(d-x))>.03:continue
  t=round(math.atan2(ny,nx),2)
  u,v=math.cos(t),math.sin(t)
  groups[t,round(x*u+y*v,1)].append(vs)
 panels=[]
 for (t,_),fs in groups.items():
  u,v=math.cos(t),math.sin(t)
  origin=min([p for tri in fs for p in tri],key=lambda p:p[0]*-v+p[1]*u)
  x,y=origin[:2]
  # Fit the horizontal tangent to the longest span for flush glazing.
  a,b,_=max([p for tri in fs for p in tri],key=lambda p:p[0]*-v+p[1]*u)
  w=math.hypot(a-x,b-y)
  if w<1.85:continue
  U,V=(a-x)/w,(b-y)/w
  surface=union_all([Polygon([((i-x)*U+(j-y)*V,k) for i,j,k in tri]).buffer(.004) for tri in fs])
  left,base,right,top=surface.bounds
  if top-base<2.3:continue
  front=(m['street'][0]-x)*V-(m['street'][1]-y)*U>0
  levels=int(m['floors'] or 0)
  if not levels or not 2.55<(top-base)/levels<4.4:levels=max(1,round((top-base)/3.2))
  count=max(1,round(w/(3.1 if front else 4.1)))
  step=(top-base)/levels
  add=[]
  for i in range(levels):
   for j in range(count):
    center=(j+.5)*w/count
    width=min(2.55 if front else 1.65,w/count*.66)
    h=min(1.64,step*.5)
    door=front and i==0 and j==0 and base<.55 and count>1
    bottom=base+i*step+(.08 if door else step*.32)
    if door:h=2.15;width=1.42
    from shapely.geometry import box
    if surface.covers(box(center-width/2-.09,bottom-.04,center+width/2+.09,bottom+h+.07)):
     add.append([round(center,2),round(bottom,2),round(width,2),round(h,2),2 if door else int(front)])
  if add:
   panels.append([x,y,round(U,5),round(V,5),round(w,3),round(top-.23,3) if surface.covers(box(.05,top-.36,w-.05,top-.1)) else 0,add])
 m['walls']=panels
print('windows',sum(len(p[-1]) for m in out.values() for p in m['walls']),sum(bool(m['walls']) for m in out.values()))
# Give only entrances with enough clear space a planter. Keep kerbs free.
from shapely.geometry import Point
trees=[]
for m in sorted(out.values(),key=lambda m:m["r"]):
 for x,y,u,v,w,t,openings in m["walls"]:
  if not any(o[-1]==2 for o in openings):continue
  p=Point(x+u*(w-.55)+v*.59,y+v*(w-.55)-u*.59)
  if p.distance(network)>4.6 or p.distance(network)<2.15 or obstacles.contains(p):continue
  if any(p.distance(Point(a,b))<9 for a,b in trees):continue
  trees.append([round(p.x,2),round(p.y,2)])
  break
print('pots',len(trees))
Path(args.out).parent.mkdir(parents=True,exist_ok=True)
json.dump(dict(buildings=out,edges=edge,pots=trees),open(args.out,'w'),separators=(',',':'))
