"""Fetch official 건축HUB title records using server-only MOLIT_SERVICE_KEY.
Only public cadastral codes are sent, never resident data. Complete cache only.
"""
import argparse
import datetime
import importlib.util
import json
from pathlib import Path
import subprocess
import time
import urllib.parse
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo'
spec = importlib.util.spec_from_file_location('vworld_properties', Path(__file__).with_name('fetch-vworld-building-properties.py'))
config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(config)

class RegisterError(RuntimeError):
    pass

def parse_response(raw):
    try:
        payload = json.loads(raw)
        gateway = payload.get('OpenAPI_ServiceResponse', {}).get('cmmMsgHeader')
        if gateway:
            raise RegisterError('건축HUB rejected request: ' + str(gateway.get('returnReasonCode')) + ' ' + str(gateway.get('errMsg')))
        data = payload['response']
        header = data.get('header', {})
        if str(header.get('resultCode')) not in ('00', '0'):
            raise RegisterError('건축HUB rejected request: ' + str(header.get('resultCode')) + ' ' + str(header.get('resultMsg')))
        body = data['body']
        items = body.get('items') or {}
        rows = items.get('item', []) if isinstance(items, dict) else []
        if isinstance(rows, dict): rows = [rows]
        return rows, int(body['totalCount'])
    except (ValueError, KeyError, TypeError):
        try:
            tree = ET.fromstring(raw)
            code = tree.findtext('.//returnReasonCode') or tree.findtext('.//resultCode')
            message = tree.findtext('.//returnAuthMsg') or tree.findtext('.//resultMsg')
            if code:
                raise RegisterError('건축HUB rejected request: ' + code + ' ' + str(message))
        except ET.ParseError:
            pass
        raise RegisterError('Unexpected 건축HUB response; cache unchanged') from None

def request_once(key, prefix, page, parcel=None):
    query = dict(serviceKey=urllib.parse.unquote(key), sigunguCd=prefix[:5], bjdongCd=prefix[5:], _type='json', numOfRows=100, pageNo=page)
    if parcel:
        query.update(platGbCd=str(int(parcel[10])-1), bun=parcel[11:15], ji=parcel[15:19])
    url = ENDPOINT + '?' + urllib.parse.urlencode(query)
    result = subprocess.run(['curl', '--config', '-'], input='url = ' + json.dumps(url) + '\nsilent\nshow-error\nmax-time = 55\nwrite-out = "\\n%{http_code}"\n', capture_output=True, text=True)
    if result.returncode: raise RegisterError('건축HUB HTTPS request failed; cache unchanged')
    body, _, status = result.stdout.rpartition('\n')
    raw = body.replace(key, '[redacted]').replace(urllib.parse.unquote(key), '[redacted]')
    (ROOT / 'local-data/molit-register-last-response.txt').write_text(raw)
    if not raw.strip(): raise RegisterError('Empty 건축HUB response (HTTP ' + status + '); cache unchanged')
    return parse_response(raw)

def request(key, prefix, page, parcel=None):
    for attempt in range(5):
        try:
            return request_once(key, prefix, page, parcel)
        except RegisterError as error:
            if attempt == 4 or any(code in str(error) for code in ['SERVICE_KEY', 'PERMISSION', ' 22 ', ' 30 ', ' 31 ']): raise
            print(f'Temporary provider failure; retry {attempt + 1}/4', flush=True)
            time.sleep(4 * (attempt + 1))

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--probe', action='store_true')
    parser.add_argument('--refresh', action='store_true', help='Re-fetch completed regions instead of resuming local checkpoints')
    parser.add_argument('--prefetch-sparse', action='store_true', help='Pre-cache only mapped parcels in regions with at most 50 mapped parcels')
    args = parser.parse_args()
    key = config.read_env(ROOT / '.env.local').get('MOLIT_SERVICE_KEY')
    if not key: raise RegisterError('MOLIT_SERVICE_KEY is not configured')
    if args.probe:
        rows, total = request(key, '1156013200', 1, '1156013200101860356')
        print(json.dumps({'status':'OK', 'total':total, 'sample':[{k:r.get(k) for k in ['mgmBldrgstPk','bldNm','dongNm','heit','archArea','totArea','grndFlrCnt']} for r in rows[:4]]}, ensure_ascii=False, indent=2))
        return
    features = [f for name in ['building-surveys','building-outlines'] for f in json.loads((ROOT / f'public/data/{name}.geojson').read_text())['features']]
    prefixes = sorted({str(f['properties'].get('pnu',''))[:10] for f in features if len(str(f['properties'].get('pnu',''))) == 19})
    parcels = {prefix:sorted({str(f['properties']['pnu']) for f in features if str(f['properties'].get('pnu','')).startswith(prefix)}) for prefix in prefixes}
    if args.prefetch_sparse: prefixes = [prefix for prefix in prefixes if len(parcels[prefix]) <= 50]
    checkpoint = ROOT / 'local-data/molit-register-regions'
    checkpoint.mkdir(exist_ok=True)
    rows = []; counts = {}; scopes = {}
    for prefix in prefixes:
        dest = checkpoint / (prefix + '.json')
        if dest.exists() and not args.refresh:
            saved = json.loads(dest.read_text())
            found = saved['records']
        elif len(parcels[prefix]) <= 50:
            sparse = checkpoint / (prefix + '.parcels.json')
            saved = json.loads(sparse.read_text()) if sparse.exists() and not args.refresh else {}
            for pnu in parcels[prefix]:
                if pnu in saved: continue
                found_parcel = []; page = 1
                while True:
                    batch, total = request(key, prefix, page, pnu)
                    found_parcel.extend(batch)
                    if len(found_parcel) == total: break
                    if len(found_parcel) > total or not batch or page >= 500: raise RegisterError('Incomplete parcel pagination')
                    page += 1
                saved[pnu] = found_parcel
                sparse.write_text(json.dumps(saved, ensure_ascii=False, separators=(',',':')))
                print(f'Sparse region {prefix}: {len(saved)}/{len(parcels[prefix])} mapped parcels', flush=True)
            found = [row for entries in saved.values() for row in entries]
            dest.write_text(json.dumps({'scope':'mapped-public-parcels','records':found}, ensure_ascii=False, separators=(',',':')))
        else:
            partial = checkpoint / (prefix + '.partial.json')
            state = json.loads(partial.read_text()) if partial.exists() and not args.refresh else {'records':[], 'page':1}
            found = state['records']; page = state['page']
            while True:
                batch, total = request(key, prefix, page)
                found.extend(batch)
                print(f'Region {len(counts)+1}/{len(prefixes)} page {page}: {len(found)}/{total}', flush=True)
                if len(found) == total:
                    if len({str(r.get('mgmBldrgstPk')) for r in found}) != len(found):
                        raise RegisterError('Duplicate register identity in pagination; complete cache unchanged')
                    break
                if len(found) > total or not batch or page >= 500:
                    raise RegisterError('Incomplete pagination; complete cache unchanged')
                page += 1
                partial.write_text(json.dumps({'records':found, 'page':page}, ensure_ascii=False, separators=(',',':')))
            dest.write_text(json.dumps({'records':found}, ensure_ascii=False, separators=(',',':')))
        rows.extend(found); counts[prefix] = len(found)
        scopes[prefix] = json.loads(dest.read_text()).get('scope', 'legal-dong-bulk')
    if args.prefetch_sparse:
        print('Sparse-region checkpoint complete; full cache unchanged', flush=True)
        return
    result = {'metadata':{'source':'국토교통부 건축HUB / getBrTitleInfo','endpoint':ENDPOINT,'fetchedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'complete':True,'regionCounts':counts,'regionScopes':scopes}, 'records':rows}
    dest = ROOT / 'local-data/molit-building-register.json'
    tmp = dest.with_suffix('.tmp'); tmp.write_text(json.dumps(result, ensure_ascii=False, separators=(',',':'))); tmp.replace(dest)
    print(f'Complete register cache: {len(rows)} records', flush=True)

if __name__ == '__main__':
    try: main()
    except RegisterError as error: raise SystemExit(str(error))
