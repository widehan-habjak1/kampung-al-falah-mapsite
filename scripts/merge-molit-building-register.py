"""Join 건축HUB through VWorld's exact GIS ID + parcel -> register PK bridge.
No proximity, floor-height estimates, or parcel-only height assignments.
"""
import collections
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = '국토교통부 건축HUB / getBrTitleInfo / heit'
spec = importlib.util.spec_from_file_location('properties_merge', Path(__file__).with_name('merge-vworld-building-properties.py'))
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)

def identifier(value):
    return str(value or '').strip()

def parcel(row):
    try:
        city = identifier(row['sigunguCd']).zfill(5)
        dong = identifier(row['bjdongCd']).zfill(5)
        land = str(int(row.get('platGbCd') or 0) + 1)
        bun = str(int(row['bun'])).zfill(4)
        ji = str(int(row['ji'])).zfill(4)
        result = city + dong + land + bun + ji
        return result if len(result) == 19 and result.isdigit() else None
    except (ValueError, TypeError, KeyError):
        return None

def merge_register(datasets, records, bridge_records, fetched_at):
    bridge = collections.defaultdict(set)
    for row in bridge_records:
        gid, pnu, pk = (identifier(row.get(k)) for k in ['gisIdntfcNo','pnu','buldIdntfcNo'])
        if gid and len(pnu) == 19 and pk: bridge[(gid,pnu)].add(pk)
    register = collections.defaultdict(list)
    for row in records:
        pk, pnu = identifier(row.get('mgmBldrgstPk')), parcel(row)
        if pk and pnu: register[(pk,pnu)].append(row)
    counts = collections.Counter(); checks = []
    for data in datasets:
        for feature in data['features']:
            p = feature['properties']; pnu = identifier(p.get('pnu'))
            identities = bridge.get((identifier(p.get('gisId')),pnu), set())
            if len(identities) > 1:
                counts['ambiguousBridge'] += 1; continue
            if not identities:
                counts['withoutRegistryBridge'] += 1; continue
            pk = next(iter(identities)); rows = register.get((pk,pnu), [])
            if not rows:
                counts['registryNotFound'] += 1; continue
            counts['matched'] += 1
            heights = {helpers.positive(r.get('heit')) for r in rows}
            heights.discard(None); heights = {h for h in heights if h <= 500}
            before = helpers.positive(p.get('heightM')); status = 'missing'
            if len(heights) > 1:
                counts['conflictingRegistryHeights'] += 1; status = 'conflict'
            elif heights:
                height = next(iter(heights)); status = 'positive'
                if before is None:
                    p['heightM'] = height
                    p['heightSource'] = {'kind':'official-gis', 'reference':SOURCE + ' / PK ' + pk}
                    counts['heightsFilled'] += 1
                elif abs(before-height) > .01:
                    counts['existingHeightDisagreements'] += 1; status = 'official-sources-disagree'
            else: counts['missingRegistryHeight'] += 1
            for upstream, local in {'archArea':'buildingAreaM2','totArea':'grossFloorAreaM2','platArea':'siteAreaM2'}.items():
                values = {helpers.positive(r.get(upstream)) for r in rows}; values.discard(None)
                if not helpers.positive(p.get(local)) and len(values) == 1:
                    p[local] = next(iter(values)); counts['areaFieldsFilled'] += 1
            p.update(registerSource=SOURCE, registerCheckedAt=fetched_at, registerHeightStatus=status, buildingRegisterPk=pk)
            checks.append({'id':p['id'],'registerPk':pk,'previousHeightM':before,'registryHeightsM':sorted(heights),'status':status,'heightM':helpers.positive(p.get('heightM'))})
    counts['totalBuildings'] = sum(len(d['features']) for d in datasets)
    counts['officialPositiveHeight'] = sum(bool(helpers.positive(f['properties'].get('heightM'))) for d in datasets for f in d['features'])
    counts['heightUnavailable'] = counts['totalBuildings'] - counts['officialPositiveHeight']
    for key in ['matched','heightsFilled','areaFieldsFilled','missingRegistryHeight','registryNotFound','withoutRegistryBridge','ambiguousBridge','conflictingRegistryHeights','existingHeightDisagreements']:
        counts.setdefault(key, 0)
    return dict(counts), checks

def main():
    cache = json.loads((ROOT / 'local-data/molit-building-register.json').read_text())
    bridge = json.loads((ROOT / 'local-data/vworld-building-properties.json').read_text())
    if not cache['metadata'].get('complete') or not bridge['metadata'].get('complete'):
        raise RuntimeError('Incomplete source cache; data unchanged')
    paths = [ROOT / f'public/data/{name}.geojson' for name in ['building-surveys','building-outlines']]
    datasets = [json.loads(p.read_text()) for p in paths]
    counts, checks = merge_register(datasets, cache['records'], bridge['records'], cache['metadata']['fetchedAt'])
    for path, data in zip(paths, datasets):
        tmp = path.with_suffix('.tmp'); tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))); tmp.replace(path)
    report = {'source':SOURCE, 'documentation':'https://www.data.go.kr/data/15134735/openapi.do', 'fetchedAt':cache['metadata']['fetchedAt'], 'registerRecords':len(cache['records']), 'counts':counts, 'policy':'Exact VWorld GIS ID and PNU -> buldIdntfcNo -> 건축HUB mgmBldrgstPk and same PNU. Positive heit only; existing positive heights and polygons preserved. No parcel-only joins or estimated heights.'}
    (ROOT / 'public/data/building-register-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
    (ROOT / 'local-data/molit-register-checks.json').write_text(json.dumps(checks, ensure_ascii=False, separators=(',',':')))
    path = ROOT / 'public/data/building-enrichment.json'
    summary = json.loads(path.read_text()); summary['counts']['officialPositiveHeight'] = counts['officialPositiveHeight']; summary['buildingRegisterAudit'] = 'building-register-audit.json'; path.write_text(json.dumps(summary, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == '__main__': main()
