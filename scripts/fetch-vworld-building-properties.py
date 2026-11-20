"""Fetch VWorld national building properties (getBuildingUse), server-side only.
No resident identities or private address files are used. Verified HTTPS via curl.
Uses VWORLD_BUILDINGPROPS_API_KEY, or the legacy local VITE_ name.
Optional VWORLD_BUILDINGPROPS_DOMAIN must match the registered service URL.

python3 scripts/fetch-vworld-building-properties.py --probe
python3 scripts/fetch-vworld-building-properties.py
"""
import argparse,datetime,json,subprocess,urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ENDPOINT='https://api.vworld.kr/ned/data/getBuildingUse'
class PropertiesError(RuntimeError):pass

def read_env(path):
    result={}
    for line in path.read_text().splitlines():
        line=line.strip()
        if not line or line.startswith('#') or '=' not in line:continue
        k,v=line.removeprefix('export ').split('=',1);v=v.strip()
        if v[:1] in ('"',"'"):
            quote=v[0];end=v.find(quote,1)
            if end<0:raise PropertiesError('Unclosed quote in local configuration')
            v=v[1:end]
        else:v=v.split(' #',1)[0].strip()
        result[k.strip()]=v
    return result

def parse_page(payload):
    data=payload.get('buildingUses') or payload.get('response') or {}
    code=data.get('resultCode')
    if code not in (None,'','0','00','NORMAL_SERVICE'):
        # No request URL or echoed authentication data is included in exceptions.
        raise PropertiesError('VWorld building properties rejected request: '+str(code))
    fields=data.get('field',data.get('fields',[]))
    if isinstance(fields,dict):fields=fields.get('field',[])
    if isinstance(fields,dict):fields=[fields]
    if not isinstance(fields,list):raise PropertiesError('Unexpected VWorld properties response')
    total=data.get('totalCount')
    if total is None:raise PropertiesError('VWorld properties response has no totalCount; cache unchanged')
    return fields,int(total)

def request_page(key,domain,pnu,page):
    query=dict(key=key,pnu=pnu,format='json',numOfRows=1000,pageNo=page)
    if domain:query['domain']=domain
    url=ENDPOINT+'?'+urllib.parse.urlencode(query)
    r=subprocess.run(['curl','--config','-'],input='url = '+json.dumps(url)+'\nsilent\nshow-error\nmax-time = 45\n',capture_output=True,text=True)
    if r.returncode:raise PropertiesError('Verified HTTPS request failed; cache unchanged')
    try:payload=json.loads(r.stdout.replace(key,'[redacted]'))
    except ValueError:raise PropertiesError('Non-JSON VWorld response; cache unchanged') from None
    (ROOT/'local-data/vworld-building-properties-last-response.json').write_text(json.dumps(payload,ensure_ascii=False))
    return parse_page(payload)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--probe',action='store_true');parser.add_argument('--domain');parser.add_argument('--key-source',choices=['properties','map'],default='properties');args=parser.parse_args()
    env=read_env(ROOT/'.env.local')
    key=(env.get('VWORLD_BUILDINGPROPS_API_KEY') or env.get('VITE_VWORLD_BUILDINGPROPS_API_KEY')) if args.key_source=='properties' else env.get('VITE_VWORLD_API_KEY')
    if not key:raise PropertiesError('Building properties key not configured in .env.local')
    domain=args.domain if args.domain is not None else env.get('VWORLD_BUILDINGPROPS_DOMAIN',env.get('VWORLD_DOMAIN',''))
    paths=[ROOT/f'public/data/{name}.geojson' for name in ['building-surveys','building-outlines']]
    features=[f for p in paths for f in json.loads(p.read_text())['features']]
    prefixes=sorted({str(f['properties'].get('pnu',''))[:10] for f in features if len(str(f['properties'].get('pnu','')))==19})
    if args.probe:
        rows,total=request_page(key,domain,'1156013200101860356',1)
        safe=[{k:r.get(k) for k in ['gisIdntfcNo','buldIdntfcNo','buldHg','buldBildngAr','buldTotar','buldNm']} for r in rows[:3]]
        print(json.dumps(dict(status='OK',total=total,sample=safe),ensure_ascii=False,indent=2));return
    rows=[];region_counts={}
    for prefix in prefixes:
        found=[];page=1
        while True:
            batch,total=request_page(key,domain,prefix,page);found.extend(batch)
            print(f'Properties region {len(region_counts)+1}/{len(prefixes)} page {page}: {len(found)}/{total}',flush=True)
            if len(found)>=total:
                if len(found)!=total:raise PropertiesError('Properties pagination count mismatch; cache unchanged')
                break
            if not batch or page>=100:raise PropertiesError('Incomplete properties pagination; cache unchanged')
            page+=1
        rows.extend(found);region_counts[prefix]=len(found)
    result=dict(metadata=dict(source='VWorld national data getBuildingUse',endpoint=ENDPOINT,fetchedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),complete=True,regionCounts=region_counts),records=rows)
    dest=ROOT/'local-data/vworld-building-properties.json';tmp=dest.with_suffix('.tmp');tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')));tmp.replace(dest)
    print(f'Complete building properties cache: {len(rows)} records',flush=True)
if __name__=='__main__':
    try:main()
    except PropertiesError as e:raise SystemExit(str(e))
