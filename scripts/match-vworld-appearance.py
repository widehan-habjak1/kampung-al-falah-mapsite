"""Join native texture observations to GIS by unique geometric overlap.
Does not mutate source polygons/heights or claim Roadview verification.
"""
import collections,datetime,gzip,importlib.util,json
from pathlib import Path
from shapely.geometry import shape
from shapely.ops import transform
from shapely.strtree import STRtree
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('height_match',ROOT/'scripts/match-vworld-3d-heights.py');matcher=importlib.util.module_from_spec(spec);spec.loader.exec_module(matcher)

def main():
 cache=ROOT/'local-data/vworld-3d-models'
 observations={}
 for line in (cache/'lod4-appearance-observations.jsonl').read_text().splitlines():
  r=json.loads(line);observations[(r['tileUrl'],str(r['modelId']))]=r
 features=[f for n in ['building-surveys','building-outlines'] for f in json.loads((ROOT/f'public/data/{n}.geojson').read_text())['features']]
 geometries=[transform(matcher.metric.transform,shape(f['geometry'])).buffer(0) for f in features];tree=STRtree(geometries)
 matches=collections.defaultdict(list);counts=collections.Counter()
 with gzip.open(cache/'lod4-decoded.jsonl.gz','rt') as source:
  for line in source:
   r=json.loads(line);p=r['properties'];ob=observations.get((r['tileUrl'],str(p.get('MODEL_ID') or p.get('MODEL_NAME'))));counts['modelsRead']+=1
   if not ob:continue
   result=matcher.model_geometry(r)
   if not result:continue
   geom,span=result
   for iou,i,same in matcher.choose_candidate(geom,str(p.get('PNU_NO') or ''),features,geometries,tree):
    overlap=geom.intersection(geometries[i]).area
    matches[i].append({'iou':round(iou,5),'samePnu':same,'footprintCoverage':round(overlap/geometries[i].area,5),'modelCoverage':round(overlap/geom.area,5),**ob})
   if counts['modelsRead']%3000==0:print('Compared',counts['modelsRead'],'models;',len(matches),'candidate footprints',flush=True)
 buildings={};tiles=[];tileids={}
 for i,values in matches.items():
  values.sort(key=lambda r:r['iou'],reverse=True);best=values[0]
  if any(v['modelId']!=best['modelId'] and v['iou']>best['iou']-.05 for v in values[1:]):counts['ambiguousSkipped']+=1;continue
  url=best.pop('tileUrl')
  if url not in tileids:tileids[url]=len(tiles);tiles.append(url)
  buildings[features[i]['properties']['id']]={**best,'tile':tileids[url]}
 counts['matchedFootprints']=len(buildings);counts['modelsWithTextureObservations']=len(observations);counts['sourceFeatures']=len(features)
 report={'source':'VWorld native LoD4 embedded KTX2 texture UV samples','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'counts':dict(counts),'method':'Per-model UV samples; vertical walls separated from upper horizontal roof faces. Dominant sampled colours matched to the exact GIS footprint by unique polygon overlap. No nearest-neighbour transfer.','limitations':'Colour observations only, not reproduced photo textures. Window rhythm, hidden elevations and roof shape remain procedural interpretations. No Kakao Roadview or KAF browser verification performed in this run.'}
 target=ROOT/'public/data/facade-native-observations.json';target.write_text(json.dumps({'metadata':report,'tiles':tiles,'buildings':buildings},ensure_ascii=False,separators=(',',':'))+'\n')
 (ROOT/'public/data/building-facade-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
