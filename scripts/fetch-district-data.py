"""Fetch official public district data, without transmitting resident coordinates."""
from pathlib import Path
import json,subprocess,urllib.parse,datetime,time
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape,box
ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'local-data/district-fetch';CACHE.mkdir(exist_ok=True)
boundary=json.loads((ROOT/'public/data/yeongdeungpo-boundary.geojson').read_text());district=shape(boundary['features'][0]['geometry']);w,s,e,n=district.bounds
ENV={}
for line in (ROOT/'.env.local').read_text().splitlines():
 if '=' in line and not line.lstrip().startswith('#'):
  k,v=line.split('=',1);ENV[k.strip()]=v.strip().strip('\"\'')

def fetch_cell(item):
 layer,i,bounds=item;target=CACHE/f'{layer}-{i}.json'
 if target.exists():
  cached=json.loads(target.read_text())
  if cached.get('complete') and cached.get('bounds')==bounds:return cached['features']
 items={};page=1
 while True:
  q=dict(service='data',request='GetFeature',version='2.0',data=layer,geomFilter='BOX('+','.join(map(str,bounds))+')',crs='EPSG:4326',size=1000,page=page,geometry='true',attribute='true',format='json',key=ENV['VITE_VWORLD_API_KEY'],domain='http://127.0.0.1:5422')
  response=None
  for attempt in range(3):
   result=subprocess.run(['curl','--config','-'],input='url = '+json.dumps('https://api.vworld.kr/req/data?'+urllib.parse.urlencode(q))+'\nsilent\nshow-error\nmax-time = 45\n',capture_output=True,text=True)
   if not result.returncode:
    try:response=json.loads(result.stdout)['response']
    except (ValueError,KeyError):pass
   if response and response.get('status') in ['OK','NOT_FOUND']:break
   time.sleep(attempt+1)
  if not response or response.get('status') not in ['OK','NOT_FOUND']:raise RuntimeError(f'{layer} cell {i}: request failed, previous public files retained')
  if response['status']=='NOT_FOUND':break
  for f in response['result']['featureCollection']['features']:items[f['id']]=f
  pages=int(response['page']['total']);total=int(response['record']['total'])
  print(layer,'cell',i,'page',page,'/',pages,'records',len(items),flush=True)
  if page>=pages:
   assert len(items)==total,(layer,i,'Incomplete pagination');break
  page+=1
  if page>100:raise RuntimeError('Unexpected pagination size')
  time.sleep(.15)
 data={'complete':True,'bounds':bounds,'features':list(items.values())};tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));tmp.replace(target)
 return data['features']

def main():
 cells=[]
 for x in range(2):
  for y in range(2):
   b=[w+(e-w)*x/2,s+(n-s)*y/2,w+(e-w)*(x+1)/2,s+(n-s)*(y+1)/2]
   if district.intersects(box(*b)):cells.append(('LT_C_BLDGINFO',f'{x}-{y}',b))
 roads_box=[w-.001,s-.003,e+.001,n+.001]
 jobs=cells+[('LT_L_SPRD','routing',roads_box)]
 with ThreadPoolExecutor(max_workers=3) as pool:results=list(pool.map(fetch_cell,jobs))
 now=datetime.datetime.now(datetime.timezone.utc).isoformat()
 buildings={f['id']:f for collection in results[:-1] for f in collection};roads={f['id']:f for f in results[-1]}
 for name,features in [('vworld-district-api-buildings',buildings),('vworld-district-api-roads',roads)]:
  data={'type':'FeatureCollection','features':list(features.values()),'metadata':{'source':'VWorld Data API 2.0','fetchedAt':now,'complete':True,'sigunguCode':'11560','scope':'District bbox query; exact district filtering performed during merge'}}
  p=ROOT/f'local-data/{name}.geojson';tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));tmp.replace(p)
 print('Complete caches:',len(buildings),'building records;',len(roads),'road records',flush=True)
if __name__=='__main__':main()
