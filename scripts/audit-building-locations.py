"""Audit every rendered public GIS footprint; record direct Naver website observations.
Never edits source geometry or equates geocoding with a verified building outline.
"""
import collections, datetime, json
from pathlib import Path
from shapely.geometry import shape, box
from shapely import normalize
from shapely.validation import explain_validity
ROOT=Path(__file__).resolve().parents[1]
LOCAL=ROOT/'local-data'; LOCAL.mkdir(exist_ok=True)
features={}
for name in ['building-surveys','building-outlines']:
 for f in json.loads((ROOT/f'public/data/{name}.geojson').read_text())['features']:
  features[f['properties']['id']]=f
coverage=json.loads((ROOT/'src/mapCoverage.json').read_text()); bounds=coverage['bounds']
regions=[box(*bounds[0],*bounds[1])]+[box(*b) for b in coverage['extraBounds']]
ledger=json.loads((ROOT/'src/map/locationReviews.json').read_text())
reviews={id:r for r in ledger['reviews'] for id in r['ids']}
groups=collections.defaultdict(list); geometry_problems=[]; seen={}; duplicates=[]; rows=[]
for id,f in features.items():
 p=f['properties']; g=shape(f['geometry']); issues=[]
 if g.is_empty or not g.is_valid: issues.append('invalid-geometry: '+explain_validity(g))
 if not any(g.intersects(r) for r in regions): issues.append('outside-render-coverage')
 if g.is_valid and not g.is_empty:
  signature=normalize(g).wkb_hex
  if signature in seen:duplicates.append([seen[signature],id]); issues.append('duplicate-footprint')
  else:seen[signature]=id
 if issues:geometry_problems.append(dict(id=id,issues=issues))
 address=p.get('address','').strip(); groups[address].append(id)
 row=dict(id=id,address=address,name=p.get('name',''),geometryIssues=issues,geometryStatus='not-visually-reviewed',positionStatus='not-checked',provider=None)
 match=reviews.get(id)
 if match:
  row.update(provider=match['provider'],checkedAt=ledger['checkedAt'],positionStatus=match['status'],referenceUrl=match['url'])
 rows.append(row)
for row in rows:
 row['sharedAddressBuildings']=len(groups[row['address']])
 if row['positionStatus']=='address-mismatch-review' and len(groups[row['address']])>1:row['positionStatus']='shared-address-review'
queue=[]
for address,ids in groups.items():
 if not address:continue
 members=[features[id]['properties'] for id in ids]
 priority=0 if any(p.get('name') for p in members) else 1
 queue.append(dict(address=address,ids=ids,priority=priority))
queue.sort(key=lambda r:(r['priority'],r['address']))
(LOCAL/'building-location-audit-input.json').write_text(json.dumps(dict(totalBuildings=len(rows),totalAddresses=len(queue),queries=queue),ensure_ascii=False,separators=(',',':')))
summary=dict(totalBuildings=len(rows),uniquePublicAddresses=len(queue),geometryProblems=len(geometry_problems),duplicateFootprints=len(duplicates),positionStatuses=dict(collections.Counter(r['positionStatus'] for r in rows)),websiteSearchesReviewed=len(ledger["reviews"]),recordsWithIdentityOrAddressObservation=len(reviews),footprintsVisuallyVerified=0,uniqueFootprints=len(rows)-len(duplicates))
report=dict(createdAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),preferredMap='Naver Map; Kakao Map comparison accepted',scope=coverage,summary=summary,websiteReviewBlocker=ledger['blockedReason'],limitations=['Address points can identify parcels or entrances, not exact building corners.','A shared parcel address does not prove the position of each separate building.','No footprint is marked visually verified by an address geocoding result.','Geometry is never moved automatically to an address point.'],geometryProblems=geometry_problems,duplicatePairs=duplicates,buildings=rows)
(LOCAL/'building-location-audit-report.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')))
(ROOT/'public/data/building-location-audit-summary.json').write_text(json.dumps({k:v for k,v in report.items() if k not in ['buildings','geometryProblems','duplicatePairs']},ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False))
