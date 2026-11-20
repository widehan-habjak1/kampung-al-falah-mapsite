"""Enrich GIS with public AL_D010 fields and a complete VWorld API cache.
Usage: python scripts/merge-vworld-buildings.py /path/to/AL_D010_11_20261009.zip
Requires shapely. Strict polygon overlap matching; never joins on parcel alone.
"""
import collections
import json
from pathlib import Path
import struct
import sys
import zipfile
from shapely.geometry import shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
SOURCE = '국토교통부 GIS건물통합정보 AL_D010 / 2026-10-09'
URL = 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?dsId=18&svcCde=NA'
API = 'VWorld Data API 2.0 / LT_C_BLDGINFO'

def number(value):
    try:
        result = float(value)
        return result if result >= 0 else None
    except (ValueError, TypeError):
        return None

def main():
    paths = [ROOT / f'public/data/{name}.geojson' for name in ['building-surveys', 'building-outlines']]
    datasets = [json.loads(p.read_text()) for p in paths]
    # Re-running rebuilds API additions from the cache, without accumulating copies.
    for d in datasets:
        d['features'] = [f for f in d['features'] if not f['properties']['id'].startswith('vworld-api-')]
    features = [f for d in datasets for f in d['features']]
    rows = {int(f['properties']['id'].split('-')[-1]): f for f in features}
    counts = collections.Counter()
    archive = zipfile.ZipFile(sys.argv[1])
    with archive.open(next(n for n in archive.namelist() if n.endswith('.dbf'))) as stream:
        header = stream.read(32)
        total = struct.unpack_from('<I', header, 4)[0]
        header_len, record_len = struct.unpack_from('<HH', header, 8)
        descriptors = stream.read(header_len - 32)
        fields = {}; offset = 1
        for pos in range(0, len(descriptors) - 31, 32):
            desc = descriptors[pos:pos + 32]
            if desc[0] == 13: break
            name = desc[:11].split(b'\0')[0].decode('ascii')
            fields[name] = (offset, desc[16]); offset += desc[16]
        for index in range(total):
            raw = stream.read(record_len)
            if index not in rows: continue
            r = {k: raw[a:a + b].decode('cp949').strip(' \x00') for k, (a,b) in fields.items()}
            p = rows[index]['properties']
            assert str(r['A0']) == p['id'].split('-')[1]
            p.update(gisId=r['A1'], pnu=r['A2'], name=r['A24'], block=r['A25'],
                     mainUseCode=r['A8'].zfill(5) if r['A8'] else None, mainUseName=r['A9'],
                     structureCode=r['A10'], structureName=r['A11'],
                     buildingAreaM2=number(r['A12']), grossFloorAreaM2=number(r['A14']),
                     siteAreaM2=number(r['A15']), floors=number(r['A26']), undergroundFloors=number(r['A27']),
                     approvalDate=r['A13'], dataDate=r['A22'], attributeSource=SOURCE,
                     license='CC BY', sourceUrl=URL)
            counts['dbfEnriched'] += 1
    geoms = [shape(f['geometry']) for f in features]
    tree = STRtree(geoms)
    cache = json.loads((ROOT / 'local-data/vworld-api-buildings.geojson').read_text())
    assert cache['metadata']['complete']
    coverage = json.loads((ROOT / 'src/mapCoverage.json').read_text())
    assert cache['metadata']['bounds'] == coverage['bounds'], 'Refresh API cache for the current coverage'
    additions = []
    for api in cache['features']:
        geom = shape(api['geometry'])
        if not geom.is_valid or geom.area <= 0:
            counts['invalidAPI'] += 1; continue
        matches = []
        for idx in tree.query(geom, predicate='intersects'):
            other = geoms[idx]
            if not other.is_valid or other.area <= 0: continue
            overlap = geom.intersection(other).area
            matches.append((overlap / geom.union(other).area, overlap / min(geom.area, other.area), int(idx)))
        matches.sort(reverse=True)
        a = api['properties']
        values = dict(name=a.get('bld_nm'), block=a.get('dong_nm'), mainUseCode=a.get('usability'),
                      heightM=number(a.get('height')), floors=number(a.get('grnd_flr')),
                      undergroundFloors=number(a.get('ugrnd_flr')), structureCode=a.get('strct_cd'),
                      buildingAreaM2=number(a.get('archarea')), grossFloorAreaM2=number(a.get('totalarea')),
                      siteAreaM2=number(a.get('platarea')), approvalDate=a.get('useapr_day'))
        if matches and matches[0][0] >= 0.90 and (len(matches) == 1 or matches[1][0] < 0.1):
            p = features[matches[0][2]]['properties']
            counts['matchedAPI'] += 1
            filled = []
            for key, value in values.items():
                if value and not p.get(key):
                    p[key] = value; filled.append(key)
            if 'heightM' in filled:
                counts['officialHeightsFilled'] += 1
                p['heightSource'] = dict(kind='official-gis', reference=API + ' / height / ' + api['id'])
            p.update(apiId=api['id'], apiFetchedAt=cache['metadata']['fetchedAt'], apiFilledFields=filled)
        elif matches and max(m[1] for m in matches) > 0.15:
            counts['ambiguousOverlapSkipped'] += 1
        else:
            evidence = dict(kind='official-gis', reference=API + ' / ' + api['id'])
            p = dict(id='vworld-api-' + api['id'].split('.')[-1], **values,
                     address='Alamat belum tersedia · ' + api['id'], role='building',
                     apiId=api['id'], apiFetchedAt=cache['metadata']['fetchedAt'],
                     footprintSource=evidence, heightSource=evidence, attributeSource=API,
                     license='CC BY', sourceUrl=URL)
            additions.append(dict(type='Feature', properties=p, geometry=api['geometry']))
    datasets[1]['features'].extend(additions)
    counts['addedBuildings'] = len(additions)
    counts['addedApartmentsNamed'] = sum('아파트' in (f['properties'].get('name') or '') for f in additions)
    for path, data in zip(paths, datasets):
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    combined = features + additions
    counts['totalBuildings'] = len(combined)
    counts['officialPositiveHeight'] = sum(0 < (f['properties'].get('heightM') or 0) <= 500 for f in combined)
    counts['buildingAreaAvailable'] = sum((f['properties'].get('buildingAreaM2') or 0) > 0 for f in combined)
    counts['grossFloorAreaAvailable'] = sum((f['properties'].get('grossFloorAreaM2') or 0) > 0 for f in combined)
    report = dict(source=API, fetchedAt=cache['metadata']['fetchedAt'], bounds=coverage['bounds'], counts=dict(counts),
                  policy='Existing positive official values preserved; API fills gaps. IoU >= .90 only. Ambiguous overlaps skipped; heights never copied between buildings.')
    (ROOT / 'public/data/building-enrichment.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == '__main__': main()
