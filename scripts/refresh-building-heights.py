"""Apply positive official heights from a complete VWorld cache, never infer values.
Match cached API identity AND polygon IoU >= .90. No parcel/nearest joins.
Run fetch-vworld-buildings.py first. Requires shapely; source geometries stay intact.
"""
import collections,json,math
from pathlib import Path
from shapely.geometry import shape
from shapely.strtree import STRtree
ROOT=Path(__file__).resolve().parents[1]
def main():
 cache=json.loads((ROOT/'local-data/vworld-api-buildings.geojson').read_text())
 assert cache['metadata']['complete']
 fetched=cache['metadata']['fetchedAt'];api={f['id']:f for f in cache['features']}
 geoms=[shape(f['geometry']) for f in cache['features']];tree=STRtree(geoms)
 positions={f['id']:i for i,f in enumerate(cache['features'])}
 counts=collections.Counter();checks=[];outputs=[]
 def positive(v):
  try:
   h=float(v);return h if math.isfinite(h) and 0<h<=500 else None
  except (ValueError,TypeError):return None
 for file in ['building-surveys','building-outlines']:
  path=ROOT/f'public/data/{file}.geojson';data=json.loads(path.read_text())
  for f in data['features']:
   p=f['properties'];g=shape(f['geometry']);match=None
   candidates=[positions[p['apiId']]] if p.get('apiId') in positions else tree.query(g,predicate='intersects')
   scored=[]
   for i in candidates:
    other=geoms[i]
    if not g.is_valid or not other.is_valid or not g.area or not other.area:continue
    iou=g.intersection(other).area/g.union(other).area
    if iou>=.90:scored.append((iou,int(i)))
   scored.sort(reverse=True)
   if len(scored)==1:match=cache['features'][scored[0][1]]
   old=positive(p.get('heightM'))
   if match:
    value=positive(match['properties'].get('height'))
    p.update(apiId=match['id'],heightCheckedAt=fetched,heightApiStatus='positive' if value else 'missing')
    if value:
     if old!=value:counts['filled' if old is None else 'updated']+=1
     p['heightM']=value;p['heightSource']=dict(kind='official-gis',reference='VWorld Data API 2.0 / LT_C_BLDGINFO / height / '+match['id'])
    else:counts['apiMissing']+=1
    counts['matched']+=1
   else:
    p['heightApiStatus']='unmatched';counts['unmatched']+=1
   h=positive(p.get('heightM'));counts['positiveOfficial' if h else 'heightUnavailable']+=1
   checks.append(dict(id=p['id'],apiId=p.get('apiId'),heightM=h,status=p['heightApiStatus']))
  outputs.append((path,data))
 for path,data in outputs:
  tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')));tmp.replace(path)
 report=dict(source='VWorld Data API 2.0 / LT_C_BLDGINFO / height',fetchedAt=fetched,apiObjects=len(api),apiPositiveHeights=sum(bool(positive(f['properties'].get('height'))) for f in api.values()),counts=dict(counts),policy='Only positive official heights, API identity plus polygon IoU >= .90, no floor multiplication or assumed height. A zero API value never erases an existing positive documented registry height. Unavailable heights remain null in display; original geometry unchanged.')
 (ROOT/'public/data/building-height-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 (ROOT/'local-data/building-height-checks.json').write_text(json.dumps(checks,ensure_ascii=False,separators=(',',':')))
 print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
