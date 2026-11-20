"""Apply getBuildingUse properties by exact GIS building identity AND parcel.
No nearest/parcel-only joins and no inferred heights. Leaves geometries unchanged.
"""
import collections,json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCE='VWorld national data / getBuildingUse'
DOC='https://www.vworld.kr/dtna/dtna_apiSvcFc_s001.do?apiNum=6'

def positive(value):
    try:
        n=float(value)
        return n if math.isfinite(n) and n>0 else None
    except (ValueError,TypeError):return None

def merge_properties(datasets,records,fetched_at):
    index=collections.defaultdict(list)
    for row in records:
        gid=str(row.get('gisIdntfcNo') or '').strip();pnu=str(row.get('pnu') or '').strip()
        if gid and len(pnu)==19:index[(gid,pnu)].append(row)
    counts=collections.Counter();checks=[]
    fields={'buldBildngAr':'buildingAreaM2','buldTotar':'grossFloorAreaM2','buldPlotAr':'siteAreaM2'}
    for data in datasets:
        for feature in data['features']:
            p=feature['properties'];rows=index.get((str(p.get('gisId') or '').strip(),str(p.get('pnu') or '').strip()),[])
            if not rows:
                counts['unmatched']+=1;continue
            counts['matched']+=1
            heights={positive(r.get('buldHg')) for r in rows};heights.discard(None)
            heights={h for h in heights if h<=500}
            if len(heights)>1:
                counts['heightConflicts']+=1;status='conflicting-official-heights'
            elif heights:
                height=next(iter(heights));old=positive(p.get('heightM'))
                if old is None:
                    p['heightM']=height;p['heightSource']={'kind':'official-gis','reference':SOURCE+' / buldHg / GIS '+str(p['gisId'])};counts['heightsFilled']+=1
                elif abs(old-height)>.01:
                    # Two positive official sources disagree. Do not silently replace one.
                    counts['existingHeightDisagreements']+=1
                status='positive'
            else:
                counts['missingPropertyHeight']+=1;status='missing'
            filled=[]
            for upstream,local in fields.items():
                values={positive(r.get(upstream)) for r in rows};values.discard(None)
                if not positive(p.get(local)) and len(values)==1:
                    p[local]=next(iter(values));filled.append(local);counts['areaFieldsFilled']+=1
            p.update(buildingPropertiesSource=SOURCE,buildingPropertiesCheckedAt=fetched_at,buildingPropertiesHeightStatus=status,buildingPropertiesFilledFields=filled)
            checks.append({'id':p['id'],'gisId':p.get('gisId'),'heightM':positive(p.get('heightM')),'status':status})
    counts['totalBuildings']=sum(len(d['features']) for d in datasets)
    counts['officialPositiveHeight']=sum(bool(positive(f['properties'].get('heightM'))) for d in datasets for f in d['features'])
    counts['heightUnavailable']=counts['totalBuildings']-counts['officialPositiveHeight']
    return dict(counts),checks

def main():
    cache=json.loads((ROOT/'local-data/vworld-building-properties.json').read_text())
    if not cache['metadata'].get('complete'):raise RuntimeError('Incomplete properties cache; source unchanged')
    paths=[ROOT/f'public/data/{name}.geojson' for name in ['building-surveys','building-outlines']]
    datasets=[json.loads(p.read_text()) for p in paths]
    counts,checks=merge_properties(datasets,cache['records'],cache['metadata']['fetchedAt'])
    for path,data in zip(paths,datasets):
        tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));tmp.replace(path)
    report={'source':SOURCE,'documentation':DOC,'fetchedAt':cache['metadata']['fetchedAt'],'propertyRecords':len(cache['records']),'counts':counts,'policy':'Exact GIS building ID plus PNU. Positive official buldHg only, no estimates. Conflicts stay unresolved; geometry unchanged.'}
    (ROOT/'public/data/building-properties-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    (ROOT/'local-data/building-properties-checks.json').write_text(json.dumps(checks,ensure_ascii=False,separators=(',',':')))
    # Keep the existing public aggregate used by the renderer's integrity checks current.
    enrichment=ROOT/'public/data/building-enrichment.json'
    if enrichment.exists():
        summary=json.loads(enrichment.read_text());summary['counts']['officialPositiveHeight']=counts['officialPositiveHeight'];summary['buildingPropertiesAudit']='building-properties-audit.json';enrichment.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
