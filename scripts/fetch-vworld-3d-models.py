"""Inspect VWorld native building 3D Tiles, scoped to public GIS map coverage.
Caches stay local. Does not fetch textures or expose authentication material.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess
import urllib.parse
import concurrent.futures
import time

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'local-data/vworld-3d-models'
BASE='https://cdn.vworld.kr/TDServer/services/map4/'

def fetch(url):
    if urllib.parse.urlparse(url).hostname!='cdn.vworld.kr':raise RuntimeError('Unexpected model host')
    CACHE.mkdir(exist_ok=True)
    dest=CACHE/(hashlib.sha256(url.encode()).hexdigest()+Path(urllib.parse.urlparse(url).path).suffix)
    if dest.exists():return dest.read_bytes()
    for attempt in range(3):
        result=subprocess.run(['curl','--config','-'],input=('url = '+json.dumps(url)+'\nsilent\nshow-error\nlocation\nfail\nmax-time = 45\n').encode(),capture_output=True)
        if not result.returncode:break
        if attempt==2:raise RuntimeError('VWorld 3D HTTPS request failed')
        time.sleep(attempt+1)
    tmp=dest.with_suffix('.tmp');tmp.write_bytes(result.stdout);tmp.replace(dest)
    return result.stdout

def intersects(node,bounds):
    region=(node.get('boundingVolume') or {}).get('region')
    if not region:return True
    west,south,east,north=map(math.degrees,region[:4])
    return any(not(east<b[0] or west>b[2] or north<b[1] or south>b[3]) for b in bounds)

def contents(node,bounds):
    if not intersects(node,bounds):return
    content=node.get('content')
    if content:yield {**content,'nodeGeometricError':node.get('geometricError',0),'nodeBoundingVolume':node.get('boundingVolume')}
    for child in node.get('children',[]):yield from contents(child,bounds)

def parse_b3dm(raw):
    if raw[:4]!=b'b3dm':raise ValueError('Not a b3dm model')
    magic,version,length,ftj,ftb,btj,btb=struct.unpack_from('<4s6I',raw)
    if length!=len(raw) or version!=1:raise ValueError('Unsupported model header')
    feature=json.loads(raw[28:28+ftj].decode('utf-8').strip(' \x00')) if ftj else {}
    start=28+ftj+ftb
    batch=json.loads(raw[start:start+btj].decode('utf-8').strip(' \x00')) if btj else {}
    return feature,batch,raw[start+btj+btb:]

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--probe',action='store_true');parser.add_argument('--download',action='store_true');parser.add_argument('--finest',action='store_true');parser.add_argument('--needed',action='store_true');parser.add_argument('--layer',choices=['lod1','lod2','lod3','lod4'],default='lod1');args=parser.parse_args()
    coverage=json.loads((ROOT/'src/mapCoverage.json').read_text());b=coverage['bounds'];bounds=[[b[0][0],b[0][1],b[1][0],b[1][1]],*coverage.get('extraBounds',[])]
    layers={}
    def find_layers(value):
        if isinstance(value,dict):
            ident=value.get('id','')
            if ident in ['facility_build','facility_build_lod1','facility_build_lod2','facility_build_lod3']:
                layers['lod4' if ident=='facility_build' else ident.rsplit('_',1)[-1]]=value['options']['url']
            for child in value.values():find_layers(child)
        elif isinstance(value,list):
            for child in value:find_layers(child)
    find_layers(json.loads((ROOT/'local-data/vworld-3d-probe/vworld-map.json').read_text()))
    url=layers[args.layer]
    queue=[url];seen=set();models=[]
    while queue:
        url=queue.pop(0)
        if url in seen:continue
        seen.add(url)
        data=json.loads(fetch(url).decode('utf-8-sig'))
        for content in contents(data['root'],bounds):
            target=urllib.parse.urljoin(url,content.get('uri') or content.get('url'))
            if urllib.parse.urlparse(target).path.endswith('.json'):queue.append(target)
            else:models.append({'url':target,'content':content})
        if args.probe and models:break
        if len(seen)>2000:raise RuntimeError('Unexpected index expansion; stop before downloading models')
        print(f'{args.layer}: {len(seen)} indices, {len(models)} model tiles found',flush=True)
    if args.finest:models=[m for m in models if m['content'].get('nodeGeometricError')==0]
    if args.needed:
        from shapely.geometry import box,shape
        from shapely.strtree import STRtree
        features=[f for name in ['building-surveys','building-outlines'] for f in json.loads((ROOT/f'public/data/{name}.geojson').read_text())['features'] if not float(f['properties'].get('heightM') or 0)>0 and not float(f['properties'].get('modelHeightM') or 0)>0]
        tree=STRtree([shape(f['geometry']) for f in features])
        def needed(model):
            region=(model['content'].get('nodeBoundingVolume') or {}).get('region')
            return not region or len(tree.query(box(*[math.degrees(v) for v in region[:4]])))>0
        models=[m for m in models if needed(m)]
    models=list({m['url']:m for m in models}.values())
    (CACHE/(args.layer+'-tile-index.json')).write_text(json.dumps({'complete':not args.probe,'finestOnly':args.finest,'indices':len(seen),'models':models},ensure_ascii=False))
    if args.probe:
        for model in models[:1]:
            ft,bt,glb=parse_b3dm(fetch(model['url']))
            print(json.dumps({'url':model['url'],'featureTable':ft,'batchKeys':list(bt),'firstRecords':{k:v[:3] if isinstance(v,list) else v for k,v in bt.items()},'glbBytes':len(glb)},ensure_ascii=False,indent=2)[:8000])
    if args.download:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futures=[pool.submit(fetch,m['url']) for m in models]
            for i,future in enumerate(concurrent.futures.as_completed(futures)):
                future.result()
                if i%250==0 or i==len(models)-1:print(f'{args.layer}: downloaded {i+1}/{len(models)} model tiles',flush=True)

if __name__=='__main__':main()
