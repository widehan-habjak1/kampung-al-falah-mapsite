"""Fetch public official road centerlines; verified HTTPS, no resident data sent."""
import json,subprocess,urllib.parse,datetime
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def fetch():
 env=dict(l.split('=',1) for l in (ROOT/'.env.local').read_text().splitlines() if '=' in l and not l.lstrip().startswith('#'))
 key=env.get('VITE_VWORLD_API_KEY','').strip().strip('\"\'')
 bounds=json.loads((ROOT/'src/mapCoverage.json').read_text())['bounds'];box=bounds[0]+bounds[1]
 features={};page=1
 while True:
  q=dict(service='data',request='GetFeature',version='2.0',data='LT_L_SPRD',geomFilter='BOX('+','.join(map(str,box))+')',crs='EPSG:4326',size=1000,page=page,geometry='true',attribute='true',format='json',key=key,domain='http://127.0.0.1:5422')
  r=subprocess.run(['curl','--config','-'],input='url = '+json.dumps('https://api.vworld.kr/req/data?'+urllib.parse.urlencode(q))+'\nsilent\nshow-error\nmax-time = 45\n',capture_output=True,text=True)
  if r.returncode:raise RuntimeError('Verified HTTPS request failed; cache unchanged')
  res=json.loads(r.stdout)['response']
  if res['status']!='OK':raise RuntimeError('VWorld status '+res['status'])
  for f in res['result']['featureCollection']['features']:features[f['id']]=f
  print('Official roads',page,len(features),flush=True)
  if page>=int(res['page']['total']):
   if len(features)!=int(res['record']['total']):raise RuntimeError('Incomplete pages; cache unchanged')
   break
  page+=1
 # Liang–Barsky segment clipping: GetFeature returns full roads intersecting the box.
 def clip(a,b):
  dx=b[0]-a[0];dy=b[1]-a[1];lo=0.;hi=1.
  for p,q in [(-dx,a[0]-box[0]),(dx,box[2]-a[0]),(-dy,a[1]-box[1]),(dy,box[3]-a[1])]:
   if p==0:
    if q<0:return None
   else:
    t=q/p
    if p<0:lo=max(lo,t)
    else:hi=min(hi,t)
    if lo>hi:return None
  return [[a[0]+lo*dx,a[1]+lo*dy],[a[0]+hi*dx,a[1]+hi*dy]]
 output=[]
 for f in features.values():
  paths=f['geometry']['coordinates'] if f['geometry']['type']=='MultiLineString' else [f['geometry']['coordinates']]
  for part,path in enumerate(paths):
   chunks=[];current=[]
   for a,b in zip(path,path[1:]):
    c=clip(a,b)
    if not c or c[0]==c[1]:
     if current:chunks.append(current);current=[]
     continue
    if current and current[-1]!=c[0]:chunks.append(current);current=[]
    if not current:current=[c[0]]
    current.append(c[1])
   if current:chunks.append(current)
   for chunk,line in enumerate(chunks):
    name=f['properties'].get('rn','')
    output.append(dict(type='Feature',id=f['id']+f':{part}:{chunk}',geometry=dict(type='LineString',coordinates=line),properties=dict(name=name,source='VWorld LT_L_SPRD',sourceId=f['id'],**{'class':'residential','width':12 if name.endswith('대로') else 8 if name.endswith('로') else 4,'widthEstimated':True})))
 data=dict(type='FeatureCollection',features=output,metadata=dict(source='국토교통부 / VWorld LT_L_SPRD',fetchedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),bounds=bounds,complete=True,sourceCount=len(features),note='Road width is illustrative; address-road geometry does not certify pedestrian access or grade separation.'))
 target=ROOT/'public/data/korean-roads.geojson';temporary=target.with_suffix('.tmp');temporary.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));temporary.replace(target)
 print('Saved',len(output),'clipped roads')
if __name__=='__main__':fetch()
