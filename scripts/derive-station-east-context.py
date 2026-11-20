import json,math,zlib,struct,collections
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon,mapping
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[1];data=json.loads((root/'src/map/stationEastLod4.json').read_text());features=[]
for part in data['parts']:
 p=np.array(part['positions']);ix=np.array(part['indices']).reshape(-1,3);uv=np.array(part['uv']).reshape(-1,2);ref=root/('public'+part['texture']);b=ref.read_bytes();offset=8;compressed=b''
 while offset<len(b):
  size=struct.unpack_from('>I',b,offset)[0]
  if b[offset+4:offset+8]==b'IDAT':compressed+=b[offset+8:offset+8+size]
  offset+=12+size
 W,H=part['textureSize'];tex=np.frombuffer(zlib.decompress(compressed),dtype=np.uint8).reshape(H,W*4+1)[:,1:].reshape(H,W,4)[:,:,:3]
 local=p.copy();local[:,0]=(p[:,0]-126.91)*111319.490793*math.cos(math.radians(37.516));local[:,1]=(p[:,1]-37.516)*111319.490793;local=local[:,[0,2,1]];local[:,2]*=-1
 styles=[];areas=[];normals=[];edges=collections.defaultdict(list);parents=list(range(len(ix)))
 def find(i):
  while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
  return i
 for i,face in enumerate(ix):
  v=local[face];n=np.cross(v[1]-v[0],v[2]-v[0]);area=np.linalg.norm(n)/2;n=n/(2*area) if area>1e-8 else np.array([0,1,0]);normals.append(n);areas.append(area)
  colors=[]
  for a in range(1,8):
   for c in range(1,8-a):
    weights=np.array([a,c,8-a-c])/8;q=weights@uv[face];colors.append(tex[min(H-1,int(q[1]*H)),min(W-1,int(q[0]*W))])
  rgb=np.median(colors,axis=0);r,g,b=rgb;variance=np.mean(np.std(colors,axis=0));span=np.ptp(v[:,1])
  if abs(n[1])>.65:kind='roof'
  elif span<1.5:kind='trim'
  elif r>g*1.12 and r>b*1.2 and r-b>23:kind='accent'
  elif variance/(float(np.mean(rgb))+1)<.10 and area>35:kind='blank'
  else:kind='wall'
  styles.append(kind)
  keys=[tuple(np.round(q,2)) for q in v]
  for a,c in [(0,1),(1,2),(2,0)]:
   key=tuple(sorted([keys[a],keys[c]]))
   for j in edges[key]:
    if abs(n@normals[j])>.9998:parents[find(i)]=find(j)
   edges[key].append(i)
 groups=collections.defaultdict(list)
 for i in range(len(ix)):groups[find(i)].append(i)
 for group in groups.values():
  votes=collections.Counter()
  for i in group:votes[styles[i]]+=areas[i]
  kind=votes.most_common(1)[0][0]
  for i in group:styles[i]=kind
 part['surfaceStyles']=styles;part['label']='101' if part['modelId']=='11901873' else '102';part['featureId']='vworld-lod4-'+part['modelId']
 polys=[Polygon(p[face,:2]) for face in ix if Polygon(p[face,:2]).area>1e-13];footprint=unary_union(polys).buffer(0).simplify(1e-8,preserve_topology=True)
 part['footprint']=mapping(footprint)
 features.append({'type':'Feature','geometry':mapping(footprint),'properties':{'id':part['featureId'],'name':'라르파크 '+part['label']+'동','address':'서울특별시 영등포구 신길로61길 28','role':'building','heightM':0,'modelHeightM':round(part['heightM'],3),'modelHeightSource':{'kind':'vworld-3d-model','reference':'VWorld native LoD4 / direct model mesh vertical extent','matchIoU':1,'samePnu':False,'footprintCoverage':1,'modelCoverage':1,'matchMethod':'Footprint and height come from the identical native mesh; not transferred from a nearby building','modelId':part['modelId'],'tileUrl':part['tileUrl']},'footprintSource':{'kind':'official-gis','reference':'VWorld LoD4 / direct projection of native model triangles / '+part['modelId']},'attributeSource':'VWorld native LoD4 / station-east contextual replacement','mainUseName':'공동주택(아파트)','mainUseCode':'02000','block':part['label']+'동','category':'apartment','districtCode':'11560'}})
 print(part['modelId'],collections.Counter(styles))
# The source model remains unchanged; additional display metadata is separate.
(root/'src/map/stationEastLod4.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n');(root/'src/map/stationEastFeatures.json').write_text(json.dumps(features,ensure_ascii=False,separators=(',',':'))+'\n')
# Observed track centrelines digitized from the georeferenced satellite tile grid.
xs=[0,128,256,384,512,640];ys=[207,165,135,115,101,92];spans=[88,81,74,67,60,53]
fractions=[0,.10,.40,.52,.64,.76,.88,1]
def geo(x,y):
 tx=223484+x/256;ty=101561+y/256;n=2**18
 return [round(tx/n*360-180,10),round(math.degrees(math.atan(math.sinh(math.pi*(1-2*ty/n)))),10)]
tracks=[[geo(x,y+span*f) for x,y,span in zip(xs,ys,spans)] for f in fractions]
rail={'source':'VWorld Satellite WMTS, EPSG:3857 tiles z18, columns 223484–223486, rows 101561–101562; visually digitized track centrelines','captureDateVerified':False,'method':'Manual georeferenced image interpretation, not measured railway survey. Track spacing, sleepers, poles and vertical dimensions are illustrative. No rooftop tracks.','tracks':tracks,'gantryStations':[.08,.32,.57,.82],'gaugeM':1.435,'railHeightM':.12}
(root/'src/map/stationEastRailway.json').write_text(json.dumps(rail,ensure_ascii=False,indent=2)+'\n')
