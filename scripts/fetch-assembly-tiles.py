import importlib.util,json,urllib.parse
from pathlib import Path
root=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('v',root/'scripts/fetch-vworld-3d-models.py');v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
config=json.loads((root/'local-data/vworld-3d-probe/vworld-map.json').read_text());urls=[]
def walk(o):
 if isinstance(o,dict):
  if o.get('id')=='facility_build':urls.append(o['options']['url'])
  for q in o.values():walk(q)
 elif isinstance(o,list):
  for q in o:walk(q)
walk(config);queue=urls;seen=set();models=[]
while queue:
 url=queue.pop(0)
 if url in seen:continue
 seen.add(url);d=json.loads(v.fetch(url).decode('utf-8-sig'))
 for c in v.contents(d['root'],[[126.9131,37.5311,126.9152,37.533]]):
  u=urllib.parse.urljoin(url,c.get('uri') or c.get('url'))
  if u.endswith('.json'):queue.append(u)
  else:models.append({'url':u,'content':c})
 if len(seen)>80:raise RuntimeError('Unexpected index count')
models=list({m['url']:m for m in models}.values());(root/'local-data/vworld-3d-models/assembly-tile-index.json').write_text(json.dumps({'models':models}))
print('Assembly target tiles:',len(models))
for m in models:
 ft,batch,g=v.parse_b3dm(v.fetch(m['url']));print(m['url'],{k:q for k,q in batch.items() if k in ['MODEL_NAME','MODEL_ID']})
