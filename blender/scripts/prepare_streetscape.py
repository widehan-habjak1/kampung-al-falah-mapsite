"""Offline placement in the Singil ENU frame. Run from PKAF root with Shapely 2."""
import json, math, subprocess
from pathlib import Path
from shapely import Point, LineString, Polygon, STRtree, union_all
from shapely.geometry import shape
from shapely.ops import transform

folder = Path("blender/references/singil")
blocks = json.loads((folder/"blocks.json").read_text())
origin = json.loads(Path("src/map/mosqueLod4.json").read_text())["origin"]
lon, lat = origin
k = 6378137*math.cos(math.radians(lat))

def xy(x,y):
    return (k*math.radians(x-lon), k*math.log(math.tan(math.pi/4+math.radians(y)/2)/math.tan(math.pi/4+math.radians(lat)/2)))

def read(name):
    for f in json.loads(Path(f"public/data/{name}.geojson").read_text())["features"]:
        p=f["geometry"]["coordinates"]
        while isinstance(p[0],list): p=p[0]
        if name!="korean-roads" and math.hypot(*xy(*p[:2]))>350: continue
        g=transform(xy,shape(f["geometry"]))
        if g.distance(Point(0,0))<209: yield f["properties"],g

# Keep the same spacing model and reserve space even for lamps culled by the GIS layer.
lamps=json.loads(subprocess.check_output(["node","--input-type=module","-e", """
import fs from 'node:fs';
import {localProject} from './src/map/diorama.js';
import {layoutStreetLights} from './src/map/streetLights.js';
const roads=JSON.parse(fs.readFileSync('public/data/korean-roads.geojson')).features;
console.log(JSON.stringify(layoutStreetLights(roads,localProject(JSON.parse(process.argv[1])),[[126.91,37.51],[126.92,37.52]]).filter(o=>Math.hypot(o.x,o.y)<205)));
""",json.dumps(origin)]))
roads=[(p,g) for p,g in read("korean-roads") if p["source"]=="VWorld LT_L_SPRD"]
street=STRtree([g.buffer(p["width"]/2) for p,g in roads])
obstacles=[g for name in ["building-outlines","building-surveys"] for _,g in read(name)]
obstacles += [Point(*a).buffer(.6) for a in blocks["pots"]]
obstacles += [Point(o["x"],o["y"]).buffer(.72) for o in lamps]
obstacles += [Point(x,y).buffer(.5) for x,y,_ in json.loads((folder/"paving.json").read_text())["grates"]]
# Existing mosque/annex and the opposite entrance, including their small hand-modelled pots.
obstacles.append(LineString([(-10,12),(11,-11)]).buffer(5.3))
for b in blocks["buildings"].values():
    for pts,_ in b["faces"]:
        tri=Polygon([v[:2] for v in pts])
        if tri.area>.01: obstacles.append(tri)
    for x,y,u,v,_,_,panels in b["walls"]:
        for a,_,w,_,kind in panels:
            if kind==2:
                door=Point(x+a*u,y+a*v)
                obstacles.append(LineString([door,(door.x+2*v,door.y-2*u)]).buffer(w/2+.3))
solid=STRtree(obstacles)
def gap(index,p):return p.distance(index.geometries[index.nearest(p)])

placed=[]
def place(kind,pt,angle,r,spacing,source):
    x,y=round(pt.x,3),round(pt.y,3)
    p=Point(x,y)
    if math.hypot(x,y)+r>=199.9 or gap(solid,p)<r+.07 or gap(street,p)<r+.055:return False
    if any(math.hypot(x-t['x'],y-t['y'])<max(r+t['r']+.25,spacing if t['kind']==kind else 0) for t in placed):return False
    placed.append(dict(kind=kind,x=x,y=y,a=round(angle,4),r=r,source=source))
    return True

# School sports court. Interpolate the edge between the two mapped side streets.
fence=[]
for i in range(17):
    x,y=51+2.45*i,120-1.84*i
    if place("fence",Point(x,y),-.644,1.21,2.6,"1213093275"):fence.append((x,y))
    if i%2==0:place("tree",Point(x-2.2,y-2.95),i,1.83,5.5,"1213093275")
candidates=[]
for p,g in roads:
    for d in range(1,int(g.length),2):
        a=g.interpolate(d)
        if math.hypot(a.x,a.y)>202:continue
        b=g.interpolate(d+.2)
        t=math.atan2(b.y-a.y,b.x-a.x)
        for side in (1,-1):
            yaw=t if side==1 else t+math.pi
            candidates.append((a,yaw,p["width"]/2,p["sourceId"],p["name"]))
def offset(c,w):
    a,t,r,_,_=c
    return Point(a.x-math.sin(t)*(r+w),a.y+math.cos(t)*(r+w))
# Approximate roadside features near the observed panoramas only.
for x,y,kind in [(-52,54,"mirror"),(17,91,"mirror"),(-51,51,"sign"),(-5,96,"sign"),(48,-57,"sign")]:
    for c in sorted(candidates,key=lambda c:offset(c,.86).distance(Point(x,y))):
        if offset(c,.86).distance(Point(x,y))>13:break
        if kind=="sign" and c[4] not in ("신길로60다길","신길로62길","신길로60길"):continue
        if place(kind,offset(c,.86),c[1],.76,24,c[3]):
            if kind=="sign":placed[-1]["label"]=c[4]
            break
for kind,w,r,spacing in [("pole",.99,.88,39),("tree",2.25,1.83,14),("bush",1.12,.79,9),("flowers",.82,.62,13)]:
    for c in candidates:
        a,t,half,src,name=c
        if kind=="tree" and half<3 and (a.y<60 or a.x<0):continue
        if kind=="bush" and half<3 and int(abs(a.x))%5:continue
        place(kind,offset(c,w),t,r,spacing,src)
from collections import Counter
print(Counter(t["kind"] for t in placed))
print([(t["kind"],t.get("label"),t["x"],t["y"]) for t in placed if t["kind"] in ("sign","mirror")])
(folder/"streetscape.json").write_text(json.dumps(placed,ensure_ascii=False,indent=2)+"\n")

