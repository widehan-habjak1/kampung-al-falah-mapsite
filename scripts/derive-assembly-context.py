import json,math,collections,hashlib,datetime
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon,mapping,shape
from shapely.ops import unary_union,transform
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1];r=json.loads((ROOT/'src/map/assemblyLod4.json').read_text());part=r['parts'][0];p=np.array(part['positions']);ix=np.array(part['indices']).reshape(-1,3)
metric=Transformer.from_crs(4326,5186,always_xy=True);xy=np.array([metric.transform(*q[:2]) for q in p]);local=np.c_[xy[:,0],p[:,2],-xy[:,1]]
high=p[p[:,2]>r['heightM']-1];center=np.mean(high[:,:2],axis=0);mx,my=metric.transform(*center);styles=[]
for face in ix:
 v=local[face];n=np.cross(v[1]-v[0],v[2]-v[0]);area=np.linalg.norm(n)/2;ny=abs(n[1])/(2*area) if area>1e-8 else 1;lo=np.min(v[:,1]);hi=np.max(v[:,1]);width=np.max(np.linalg.norm(v[:,[0,2]][:,None]-v[:,[0,2]][None,:],axis=2));c=np.mean(v,axis=0);dist=math.hypot(c[0]-mx,c[2]+my)
 if lo>33 and max(math.hypot(q[0]-mx,q[2]+my) for q in v)<36.5:kind='dome'
 elif ny>.65:kind='roof' if hi>25 else 'stone'
 elif hi-lo>8 and width>4 and area>45:kind='glass'
 else:kind='stone'
 styles.append(kind)
part['surfaceStyles']=styles;r['source']='VWorld native LoD4 National Assembly main building mesh';r['tdId']=None
polys=[Polygon(q[:2] for q in p[face]) for face in ix if Polygon(q[:2] for q in p[face]).area>1e-13];footprint=unary_union(polys).buffer(0).simplify(1e-8,preserve_topology=True)
modelGeom=transform(metric.transform,footprint);replaced=[];heights=[]
for name in ['building-surveys','building-outlines']:
 for f in json.loads((ROOT/f'public/data/{name}.geojson').read_text())['features']:
  g=transform(metric.transform,shape(f['geometry']));overlap=modelGeom.intersection(g).area
  if overlap>20 and overlap/g.area>.8:
   replaced.append(f['properties']['id']);heights.append({'id':f['properties']['id'],'heightM':f['properties'].get('heightM'),'coverage':round(overlap/g.area,5)})
fid='vworld-lod4-national-assembly';coords=[round(float(q),10) for q in center];address='서울특별시 영등포구 의사당대로 1'
refs=['https://english.visitkorea.or.kr/svc/contents/contentsView.do?menuSn=351&vcontsId=111256','https://korean.visitseoul.net/attractions1/국회의사당/KOP005763','https://data.si.re.kr/photo/06T00305Da82000']
feature={'type':'Feature','geometry':mapping(footprint),'properties':{'id':fid,'name':'국회의사당 본관','address':address,'role':'building','heightM':0,'modelHeightM':round(r['heightM'],3),'modelHeightSource':{'kind':'vworld-3d-model','reference':'VWorld native LoD4 / complete main building mesh, including dome','modelId':r['modelId'],'tileUrl':r['tileUrl'],'matchIoU':1,'footprintCoverage':1,'modelCoverage':1,'samePnu':False,'matchMethod':'Identity: footprint projected from the same native mesh; no nearest-building height transfer'},'footprintSource':{'kind':'official-gis','reference':'VWorld native LoD4 / native triangle footprint union / '+r['modelId']},'attributeSource':'VWorld native LoD4, National Assembly main building','mainUseName':'공공업무시설','mainUseCode':'14000','districtCode':'11560','sourceRegistryHeights':heights}}
spot={'id':'place-national-assembly','type':'facility','name':'Gedung DPR Korea · National Assembly','ko':'국회의사당','coords':coords,'amenity':'townhall','address':address,'surveyId':fid,'source':'VWorld LoD4 geometry; address verified with KTO / VisitSeoul; marker is a building anchor, not an entrance','description':{'id':'Gedung Majelis Nasional Republik Korea di Yeouido. Kubah hijau dan deretan pilar putih mengikuti geometri LoD4 VWorld, dengan material diorama KAF. Alamat: '+address+'. Informasi kunjungan mengikuti situs resmi Majelis Nasional.','ko':'여의도 대한민국 국회 본관입니다. VWorld LoD4 원본 돔·기둥 형상에 KAF 재질을 적용했습니다. 방문 정보는 국회 공식 안내를 확인하세요.','en':'The Republic of Korea National Assembly main building in Yeouido. The green dome and white colonnades retain VWorld LoD4 geometry with KAF diorama materials. Consult the Assembly website for visitor information.'},'references':refs}
context={'feature':feature,'spot':spot,'replacedRegistryIds':replaced,'references':refs,'sourceRegistryHeights':heights,'surfaceInterpretation':'Geometry-based copper-green dome, light stone columns, muted recessed glazing and slate roof; window pattern interprets official reference photos.'}
(ROOT/'src/map/assemblyLod4.json').write_text(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n');(ROOT/'src/map/assemblyContext.json').write_text(json.dumps(context,ensure_ascii=False,separators=(',',':'))+'\n');print(json.dumps({'model':r['modelId'],'heightM':r['heightM'],'spot':coords,'replaced':replaced,'styles':dict(collections.Counter(styles))}))
