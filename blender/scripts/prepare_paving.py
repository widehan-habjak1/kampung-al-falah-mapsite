"""Run from project root with Shapely >=2.1. No network or private data."""
import json,math
from pathlib import Path
from shapely import Polygon, Point, LineString, union_all, get_parts, constrained_delaunay_triangles
from shapely.ops import transform
from shapely.geometry import shape
folder=Path('blender/references/singil')
lon,lat=json.load(open('src/map/mosqueLod4.json'))['origin']
k=6378137*math.cos(math.radians(lat))
def xy(x,y):
    return (round(k*math.radians(x-lon),3),round(k*math.log(math.tan(math.pi/4+math.radians(y)/2)/math.tan(math.pi/4+math.radians(lat)/2)),3))
center=Point(0,0)
limit=center.buffer(199.8,quad_segs=64)
def nearby(name):
    for f in json.load(open('public/data/'+name+'.geojson'))['features']:
        p=f['geometry']['coordinates']
        while isinstance(p[0],list):p=p[0]
        if name!='korean-roads' and math.hypot(*xy(*p[:2]))>350:continue
        g=transform(xy,shape(f['geometry']))
        if g.distance(center)<205:yield f['properties'],g
roads=[(p,g) for p,g in nearby('korean-roads') if p['source']=='VWorld LT_L_SPRD']
for p,g in roads:
    if g.distance(center)<8:print(p['name'],g.distance(center),list(g.coords)[:4])
blocks=json.load(open(folder/'blocks.json'))
avoid=[g.buffer(.04) for a in ('building-surveys','building-outlines') for _,g in nearby(a)]
for m in blocks['buildings'].values():
    avoid.extend(Polygon([p[:2] for p in pts]) for pts,c in m['faces'] if Polygon(pts).area>.02)
avoid.extend(Point(p).buffer(.32) for p in blocks['pots'])
clear=limit.difference(union_all(avoid).buffer(.03))
def lane(x,y):
    return (.68*x+.733*y,-.733*x+.68*y)
# Existing paving at the entrance was already hand-modelled.
entrance=Polygon([lane(x,y) for x,y in [(-16,.36),(15,.36),(15,7.35),(-16,7.35)]])
def surface(offset):
    return union_all([g.buffer(p['width']/2+offset,quad_segs=4) for p,g in roads])
road=surface(0).union(entrance).buffer(.48).buffer(-.48).simplify(.045)
apron=surface(.66).difference(road).difference(entrance.buffer(.22)).intersection(clear)
curb=road.buffer(.115).difference(road).intersection(apron)
gutter=road.difference(road.buffer(-.32)).difference(entrance.buffer(.24)).intersection(clear)
def triangles(g):
    return [[[round(x,3),round(y,3)] for x,y in list(t.exterior.coords)[:3][::-1]] for t in get_parts(constrained_delaunay_triangles(g.simplify(.034))) if t.area>.00005]
out=dict(sources=[p['sourceId'] for p,g in roads],asphalt=triangles(road.intersection(clear)),apron=triangles(apron),curb=triangles(curb),gutter=triangles(gutter))
drains=[];joints=[];covers=[]
for p,g in roads:
    for side in (-1,1):
        edge=g.offset_curve(side*(p['width']/2-.16))
        for n in range(1,math.floor(edge.length/1.65)):
            s=1.65*n
            a=edge.interpolate(s)
            if not gutter.contains(a):continue
            b=edge.interpolate(s+.2)
            angle=math.atan2(b.y-a.y,b.x-a.x)
            u,v=math.cos(angle),math.sin(angle)
            ends=LineString([(a.x-.29*u,a.y-.29*v),(a.x+.29*u,a.y+.29*v)])
            if not gutter.covers(ends.buffer(.105,cap_style=2)): continue
            row=[round(a.x,3),round(a.y,3),round(angle,4)]
            if all(a.distance(Point(x,y))>14 for x,y,_ in drains):drains.append(row)
            else:joints.append(row)
    for n in range(12,int(g.length),38):
        a=g.interpolate(n)
        if road.contains(a) and clear.contains(a.buffer(.45)) and all(a.distance(Point(pt))>25 for pt in covers):
            covers.append([round(a.x,3),round(a.y,3)])
out.update(grates=drains,joints=joints,covers=covers)
print({k:len(v) for k,v in out.items()})
(folder/'paving.json').write_text(json.dumps(out,separators=(',',':')))

