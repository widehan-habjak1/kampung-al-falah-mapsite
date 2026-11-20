"""Fetch public VWorld building geometry/attributes; never sends resident data.

python3 scripts/fetch-vworld-buildings.py
Reads VITE_VWORLD_API_KEY from .env.local; requires curl with verified HTTPS.
Only a complete, deduplicated result replaces the local cache.
"""
import datetime
import json
from pathlib import Path
import subprocess
import time
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]


def fetch_buildings():
    env = dict(line.split('=', 1) for line in (ROOT / '.env.local').read_text().splitlines()
               if '=' in line and not line.lstrip().startswith('#'))
    key = env.get('VITE_VWORLD_API_KEY', '').strip().strip('\"\'')
    if not key:
        raise RuntimeError('VITE_VWORLD_API_KEY missing')
    features = {}
    counts = []
    coverage = json.loads((ROOT / 'src/mapCoverage.json').read_text())
    regions = [coverage['bounds'][0] + coverage['bounds'][1], *coverage['extraBounds']]
    for bounds in regions:
        page = 1
        region_ids = set()
        while True:
            query = dict(service='data', request='GetFeature', version='2.0',
                         data='LT_C_BLDGINFO', geomFilter='BOX(' + ','.join(map(str, bounds)) + ')',
                         crs='EPSG:4326', size=1000, page=page, geometry='true',
                         attribute='true', format='json', key=key, domain='http://127.0.0.1:5422')
            url = 'https://api.vworld.kr/req/data?' + urllib.parse.urlencode(query)
            result = subprocess.run(['curl', '--config', '-'],
                                    input='url = ' + json.dumps(url) + '\nsilent\nshow-error\nmax-time = 45\n',
                                    capture_output=True, text=True)
            if result.returncode:
                raise RuntimeError(f'HTTPS request failed (curl {result.returncode}); cache unchanged')
            try:
                response = json.loads(result.stdout)['response']
            except (ValueError, KeyError):
                raise RuntimeError('Invalid VWorld response; cache unchanged') from None
            if response['status'] != 'OK':
                raise RuntimeError('VWorld error: ' + response.get('error', {}).get('code', response['status']))
            batch = response['result']['featureCollection']['features']
            for feature in batch:
                features[feature['id']] = feature
                region_ids.add(feature['id'])
            total = int(response['record']['total'])
            pages = int(response['page']['total'])
            print(f'VWorld page {page}/{pages}: {len(region_ids)}/{total}', flush=True)
            if page >= pages:
                if len(region_ids) != total:
                    raise RuntimeError('Pagination count mismatch; cache unchanged')
                counts.append(total)
                break
            if page >= 100:
                raise RuntimeError('Unexpected pagination size; cache unchanged')
            page += 1
            time.sleep(0.15)
    output = dict(type='FeatureCollection', features=list(features.values()),
                  metadata=dict(source='VWorld Data API 2.0 LT_C_BLDGINFO',
                                fetchedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                                regionCounts=counts, bounds=coverage["bounds"], complete=True))
    target = ROOT / 'local-data/vworld-api-buildings.geojson'
    temporary = target.with_suffix('.tmp')
    temporary.write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')))
    temporary.replace(target)
    print(f'Complete cache: {len(features)} public buildings')


if __name__ == '__main__':
    fetch_buildings()
