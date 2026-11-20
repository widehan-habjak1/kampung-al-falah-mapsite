import json,struct,zlib,math,collections
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
r=json.loads((root/'src/map/stationLod4.json').read_text());part=r['parts'][0];p=np.array(part['positions']);lon,lat=126.9075,37.51567
p[:,0]=(p[:,0]-lon)*math.pi/180*6378137*math.cos(lat*math.pi/180);p[:,1]=(p[:,1]-lat)*math.pi/180*6378137;p=p[:,[0,2,1]];p[:,2]*=-1
ix=np.array(part['indices']).reshape(-1,3);points=p[ix];uv=np.array(part['uv']).reshape(-1,2)[ix]
b=(root/'public/data/station-lod4/atlas-0.png').read_bytes();pos=8;data=b''
while pos<len(b):
 n=struct.unpack_from('>I',b,pos)[0]
 if b[pos+4:pos+8]==b'IDAT':data+=b[pos+8:pos+8+n]
 pos+=n+12
T=part['textureSize'][0];tex=np.frombuffer(zlib.decompress(data),dtype=np.uint8).reshape(T,T*4+1)[:,1:].reshape(T,T,4)[:,:,:3]
styles=[];stats=collections.Counter()
for v,q in zip(points,uv):
 n=np.cross(v[1]-v[0],v[2]-v[0]);area=np.linalg.norm(n)/2;n=n/(2*area) if area>.000001 else np.array([0,1,0])
 colors=[]
 for a in range(1,9):
  for b in range(1,9-a):
   w=np.array([a,b,9-a-b])/9;u=w@q;colors.append(tex[min(T-1,int(u[1]*T)),min(T-1,int(u[0]*T))])
 rgb=np.median(colors,axis=0);red,green,blue=rgb;luma=float(rgb@[.2126,.7152,.0722]);span=float(v[:,1].max()-v[:,1].min())
 if abs(n[1])>.65:
  if green>red*1.07 and green>blue*1.06:style='garden'
  elif blue>red*1.1 and blue>green*.98:style='canopy'
  elif red>green*1.15 and red>blue*1.2 and luma>70:style='terrace'
  else:style='roof'
 elif span<2.8:style='trim'
 elif blue>red*1.15 and green>red*1.1 and 75<luma<155:style='glazing'
 elif luma<125:style='banded'
 else:style='stone'
 styles.append(style);stats[style]+=1
# Weld coplanar neighbours by their geometric edges. One facade panel must not
# get a diagonal material seam because the two source photo triangles had
# different baked shadows. Coordinates/triangles themselves are never changed.
parent=list(range(len(points)))
def find(i):
 while parent[i]!=i:
  parent[i]=parent[parent[i]];i=parent[i]
 return i
face_normals=[]
for v in points:
 n=np.cross(v[1]-v[0],v[2]-v[0]);size=np.linalg.norm(n);face_normals.append(n/size if size>1e-8 else np.array([0,1,0]))
edges=collections.defaultdict(list)
for i,v in enumerate(points):
 keys=[tuple(np.round(q,2)) for q in v]
 for a,b in [(0,1),(1,2),(2,0)]:
  key=tuple(sorted([keys[a],keys[b]]))
  for j in edges[key]:
   if abs(face_normals[i]@face_normals[j])>.9998:
    parent[find(i)]=find(j)
  edges[key].append(i)
components=collections.defaultdict(list)
for i in range(len(points)):components[find(i)].append(i)
for group in components.values():
 votes=collections.Counter()
 for i in group:
  v=points[i];votes[styles[i]]+=np.linalg.norm(np.cross(v[1]-v[0],v[2]-v[0]))/2
 winner=votes.most_common(1)[0][0]
 for i in group:styles[i]=winner
stats=collections.Counter(styles)
metadata={'source':'Native LoD4 face normals, dimensions and median UV colour observations; clean procedural KAF materials replace baked photo pixels.','modelId':r['modelId'],'styles':styles,'palette':{'trim':'#eee8d8','stone':'#eee8d8','glazing':'#649ba9','banded':'#7399a2','roof':'#c2c8be','garden':'#7ba248','canopy':'#7fb8c8','terrace':'#c4a68a'},'referencePages':[{'url':'https://www.newsis.com/view/NISX20260901_0003771896','published':'2026-09-01','imageCredit':'LOTTE Department Store','captureDateVerified':False},{'url':'https://dealsite.co.kr/articles/168228','published':'2026-09-01','imageCredit':'LOTTE Shopping','captureDateVerified':False},{'url':'https://www.lotteshopping.com/store/main?cstrCd=0010','role':'official branch facade reference','captureDateVerified':False},{'url':'https://data.visitkorea.or.kr/page/2908321','role':'primary tourism facade reference','captureDateVerified':False}],'limitations':'Surface assignments interpret native UV evidence and reference photos. Window spacing and signage are stylized; 2026 article publication does not establish photo capture date.'}
(root/'src/map/stationSurfaceStyles.json').write_text(json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+'\n');print(stats)
