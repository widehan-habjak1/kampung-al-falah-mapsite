"""Match native VWorld 3D model heights by geometry, never by nearest location.
Keep registry heights untouched; native model dimensions use separate properties.
"""
import argparse
import collections
import datetime
import gzip
import json
import math
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import Polygon, shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

ROOT=Path(__file__).resolve().parents[1]
ecef=Transformer.from_crs(4978,4979,always_xy=True)
metric=Transformer.from_crs(4326,5186,always_xy=True)

def model_geometry(record):
    if not record['points']:return None
    lon,lat,alt=ecef.transform(*zip(*record['points']))
    points=list(zip(lon,lat,alt))
    if not points or any(not all(math.isfinite(v) for v in p) for p in points):return None
    xs,ys=metric.transform([p[0] for p in points],[p[1] for p in points])
    triangles=[]
    for face in record['faces']:
        polygon=Polygon([(xs[i],ys[i]) for i in face])
        if polygon.is_valid and polygon.area>.05:triangles.append(polygon)
    if not triangles:return None
    polygon=unary_union(triangles).buffer(0)
    if polygon.area<1:return None
    span=max(p[2] for p in points)-min(p[2] for p in points)
    return polygon,span

def choose_candidate(geometry,pnu,features,geometries,tree):
    ranked=[]
    for raw in tree.query(geometry):
        i=int(raw);target=geometries[i]
        if not geometry.intersects(target):continue
        overlap=geometry.intersection(target).area
        iou=overlap/(geometry.area+target.area-overlap)
        same=bool(pnu) and pnu==str(features[i]['properties'].get('pnu') or '')
        target_coverage=overlap/target.area if target.area else 0
        model_coverage=overlap/geometry.area if geometry.area else 0
        strong=iou >= (.80 if same else .90)
        mutually_aligned=iou>=.65 and min(target_coverage,model_coverage)>=.80
        if strong or mutually_aligned:ranked.append((iou,i,same))
    ranked.sort(reverse=True)
    if not ranked:return []
    best=ranked[0]
    # Identical duplicate GIS outlines may share one model, but adjacent buildings may not.
    if len(ranked)>1 and ranked[1][0]>best[0]-.10 and not geometries[best[1]].equals(geometries[ranked[1][1]]):return []
    return [r for r in ranked if geometries[r[1]].equals(geometries[best[1]])]

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--apply',action='store_true');parser.add_argument('--layer',choices=['lod1','lod2','lod3','lod4'],default='lod1');args=parser.parse_args()
    paths=[ROOT/f'public/data/{n}.geojson' for n in ['building-surveys','building-outlines']]
    datasets=[json.loads(p.read_text()) for p in paths];features=[f for d in datasets for f in d['features']]
    geometries=[transform(metric.transform,shape(f['geometry'])).buffer(0) for f in features];tree=STRtree(geometries)
    matches=collections.defaultdict(list);counts=collections.Counter();now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    cache=ROOT/f'local-data/vworld-3d-models/{args.layer}-decoded.jsonl.gz'
    with gzip.open(cache,'rt') as source:
        for line in source:
            record=json.loads(line);counts['modelInstances']+=1
            result=model_geometry(record)
            if not result:counts['invalidModelGeometry']+=1;continue
            geometry,span=result;p=record['properties'];value=p.get('BLDH_HT') if p.get('BLDH_HT') is not None else span
            try:height=float(value)
            except (ValueError,TypeError):continue
            if not 0<height<=500:continue
            if p.get('BLDH_HT') is not None and abs(height-span)>max(.25,height*.02):
                counts['attributeGeometryHeightDisagreement']+=1;continue
            for iou,i,same in choose_candidate(geometry,str(p.get('PNU_NO') or ''),features,geometries,tree):
                overlap=geometry.intersection(geometries[i]).area
                matches[i].append({'heightM':round(height,3),'geometryHeightM':round(span,3),'iou':iou,'samePnu':same,'footprintCoverage':overlap/geometries[i].area,'modelCoverage':overlap/geometry.area,'modelId':p.get('MODEL_ID') or p.get('MODEL_NAME'),'tdId':p.get('TD_ID'),'tileUrl':record['tileUrl']})
            if counts['modelInstances']%5000==0:print(f"Compared {counts['modelInstances']} models; {len(matches)} GIS footprints matched",flush=True)
    checks=[]
    for i,candidates in matches.items():
        p=features[i]['properties'];candidates.sort(key=lambda c:c['iou'],reverse=True);best=candidates[0]
        close=[c for c in candidates if c['iou']>=best['iou']-.05]
        if max(c['heightM'] for c in close)-min(c['heightM'] for c in close)>.5:
            counts['conflictingModelHeights']+=1;continue
        counts['matchedBuildings']+=1
        counts['samePnuMatches' if best['samePnu'] else 'geometryOnlyMatches']+=1
        if not (0<float(p.get('heightM') or 0)<=500) and not (0<float(p.get('modelHeightM') or 0)<=500):
            p['modelHeightM']=best['heightM']
            p['modelHeightSource']={'kind':'vworld-3d-model','reference':'VWorld native 3D / '+args.layer+' / '+('BLDH_HT' if args.layer=='lod1' else 'mesh vertical extent'),'modelId':best['modelId'],'tdId':best['tdId'],'tileUrl':best['tileUrl'],'matchIoU':round(best['iou'],5),'samePnu':best['samePnu'],'footprintCoverage':round(best['footprintCoverage'],5),'modelCoverage':round(best['modelCoverage'],5),'checkedAt':now}
            counts['heightsAdded']+=1
            checks.append({'id':p['id'],**best})
    counts['totalBuildings']=len(features)
    counts['registryPositiveHeight']=sum(0<float(f['properties'].get('heightM') or 0)<=500 for f in features)
    counts['nativeModelHeightOnly']=sum(not(0<float(f['properties'].get('heightM') or 0)<=500) and 0<float(f['properties'].get('modelHeightM') or 0)<=500 for f in features)
    counts['heightUnavailable']=counts['totalBuildings']-counts['registryPositiveHeight']-counts['nativeModelHeightOnly']
    for key in ['heightsAdded','matchedBuildings','conflictingModelHeights','attributeGeometryHeightDisagreement']:counts.setdefault(key,0)
    counts['layerHeightsSuppliedTotal']=sum(args.layer in str(f['properties'].get('modelHeightSource',{}).get('reference','')) for f in features)
    report={'source':'VWorld native 3D Tiles','layer':args.layer,'checkedAt':now,'applied':args.apply,'counts':dict(counts),'policy':'Registry height untouched. Model height kept separately. Same-PNU IoU >=80%, otherwise >=90%; alternatively both footprints overlap >=80% with IoU >=65%. A unique dominant geometry match is required; ambiguous geometry or conflicting heights skipped. No floor multipliers or nearest-building assignments.'}
    if args.apply:
        for path,data in zip(paths,datasets):
            tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));tmp.replace(path)
        (ROOT/f'public/data/building-{args.layer}-height-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        (ROOT/f'local-data/vworld-3d-models/{args.layer}-height-matches.json').write_text(json.dumps(checks,ensure_ascii=False,separators=(',',':')))
        path=ROOT/'public/data/building-enrichment.json';summary=json.loads(path.read_text());summary['counts']['nativeModelHeightOnly']=counts['nativeModelHeightOnly'];summary['nativeModelHeightAudit']=f'building-{args.layer}-height-audit.json';path.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
