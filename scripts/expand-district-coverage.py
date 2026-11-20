"""Expand GIS using the official district boundary; retain source geometries/heights.
Keep an audit snapshot; never edit private residents. Outside-district roads are
routing-only and are not rendered as city environment.
"""
import collections,datetime,json,shutil,sys,tempfile,zipfile
from pathlib import Path
import shapefile
from pyproj import Transformer
from shapely.geometry import shape,mapping
from shapely.ops import transform
from shapely.strtree import STRtree
ROOT=Path(__file__).resolve().parents[1]
SOURCE='국토교통부 GIS건물통합정보 AL_D010 / 2026-10-09'
URL='https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?dsId=18&svcCde=NA'
API='VWorld Data API 2.0 / LT_C_BLDGINFO'
def number(v):
 try:return float(v) if float(v)>=0 else None
 except (ValueError,TypeError):return None

def main():
 boundary=json.loads((ROOT/'public/data/yeongdeungpo-boundary.geojson').read_text());district=shape(boundary['features'][0]['geometry']);counts=collections.Counter()
 backup=ROOT/'local-data/before-district-expansion';backup.mkdir(exist_ok=True)
 for name in ['building-surveys.geojson','building-outlines.geojson','building-enrichment.json','korean-roads.geojson','building-display-audit.json']:
  p=ROOT/'public/data'/name
  if p.exists() and not (backup/name).exists():shutil.copy2(p,backup/name)
 if not (backup/'mapCoverage.json').exists():shutil.copy2(ROOT/'src/mapCoverage.json',backup/'mapCoverage.json')
 original=[f for name in ['building-surveys','building-outlines'] for f in json.loads((ROOT/f'public/data/{name}.geojson').read_text())['features']]
 def inside(f):
  g=shape(f['geometry']);return g.is_valid and not g.is_empty and district.covers(g.representative_point())
 features=[f for f in original if inside(f)];counts['retainedExisting']=len(features);counts['removedOutsideDistrict']=len(original)-len(features)
 ids={f['properties']['id'] for f in features}
 project=Transformer.from_crs(4326,5186,always_xy=True).transform;unproject=Transformer.from_crs(5186,4326,always_xy=True).transform;metric=transform(project,district)
 archive=zipfile.ZipFile(sys.argv[1]);stem=next(n[:-4] for n in archive.namelist() if n.endswith('.shp'));handles={}
 for suffix in ['shp','shx','dbf']:
  h=tempfile.TemporaryFile();
  with archive.open(stem+'.'+suffix) as src:shutil.copyfileobj(src,h,length=1024*1024)
  h.seek(0);handles[suffix]=h
 reader=shapefile.Reader(**handles,encoding='cp949');print('Read district SHP',flush=True)
 existing_geometries=[shape(f['geometry']) for f in features];existing_tree=STRtree(existing_geometries)
 for item in reader.iterShapeRecords(bbox=metric.bounds):
  record=item.record.as_dict()
  if str(record['A23'])!='11560':continue
  geom=shape(item.shape.__geo_interface__)
  if not geom.is_valid or geom.is_empty or not metric.covers(geom.representative_point()):continue
  identity=f'{record["A23"]}-{record["A0"]}-{item.shape.oid}'
  if identity in ids:continue
  ref=f'{SOURCE} / A0={record["A0"]} / A1={record["A1"]} / row={item.shape.oid}'
  p=dict(id=identity,address=f'{record["A4"]} {record["A5"]}',heightM=number(record['A16']),name=record['A24'],block=record['A25'],gisId=record['A1'],pnu=record['A2'],registerId=record['A19'],role='building',mainUseCode=str(record['A8']).zfill(5),mainUseName=record['A9'],structureCode=record['A10'],structureName=record['A11'],buildingAreaM2=number(record['A12']),grossFloorAreaM2=number(record['A14']),siteAreaM2=number(record['A15']),floors=number(record['A26']),undergroundFloors=number(record['A27']),approvalDate=str(record['A13'] or ''),dataDate=str(record['A22'] or ''),attributeSource=SOURCE,footprintSource=dict(kind='official-gis',reference=ref),heightSource=dict(kind='official-gis',reference=ref+' / A16'),license='CC BY',sourceUrl=URL)
  converted=transform(unproject,geom);ranked=[]
  for raw in existing_tree.query(converted,predicate='intersects'):
   idx=int(raw);other=existing_geometries[idx];overlap=converted.intersection(other).area
   if overlap>0:ranked.append((overlap/(converted.area+other.area-overlap),overlap/min(converted.area,other.area),idx))
  ranked.sort(reverse=True)
  if ranked and ranked[0][0]>=.90 and (len(ranked)==1 or ranked[1][0]<.1):
   existing=features[ranked[0][2]]['properties']
   for key,value in p.items():
    if key not in ['id','footprintSource','heightSource'] and value and not existing.get(key):
     existing[key]=value
     if key=='heightM':existing['heightSource']=p['heightSource']
   existing['sourceShpId']=identity;counts['shpMatchedExistingGeometry']+=1;continue
  if ranked and max(v[1] for v in ranked)>.15:
   counts['ambiguousShpOverlapSkipped']+=1;continue
  feature=dict(type='Feature',properties=p,geometry=mapping(converted))
  if not inside(feature):continue
  features.append(feature);ids.add(identity);counts['addedShpBuildings']+=1
 for h in handles.values():h.close()
 print('SHP district records ready:',len(features),flush=True)
 cache=json.loads((ROOT/'local-data/vworld-district-api-buildings.geojson').read_text());assert cache['metadata']['complete']
 geometries=[shape(f['geometry']) for f in features];tree=STRtree(geometries);api_ids={f['properties'].get('apiId'):i for i,f in enumerate(features) if f['properties'].get('apiId')}
 additions=[]
 for api in cache['features']:
  if not inside(api):counts['apiOutsideDistrict']+=1;continue
  geom=shape(api['geometry']);a=api['properties'];candidate=api_ids.get(api['id']);ranked=[]
  if candidate is None:
   for raw in tree.query(geom,predicate='intersects'):
    i=int(raw);other=geometries[i];overlap=geom.intersection(other).area
    if overlap<=0:continue
    ranked.append((overlap/(geom.area+other.area-overlap),overlap/min(geom.area,other.area),i))
   ranked.sort(reverse=True)
   if ranked and ranked[0][0]>=.9 and (len(ranked)==1 or ranked[1][0]<.1):candidate=ranked[0][2]
   elif ranked and max(v[1] for v in ranked)>.15:counts['ambiguousApiOverlapSkipped']+=1;continue
  values=dict(name=a.get('bld_nm'),block=a.get('dong_nm'),mainUseCode=a.get('usability'),heightM=number(a.get('height')),floors=number(a.get('grnd_flr')),undergroundFloors=number(a.get('ugrnd_flr')),structureCode=a.get('strct_cd'),buildingAreaM2=number(a.get('archarea')),grossFloorAreaM2=number(a.get('totalarea')),siteAreaM2=number(a.get('platarea')),approvalDate=a.get('useapr_day'))
  if candidate is not None:
   p=features[candidate]['properties'];filled=[]
   for k,v in values.items():
    if v and not p.get(k):p[k]=v;filled.append(k)
   if 'heightM' in filled:p['heightSource']=dict(kind='official-gis',reference=API+' / height / '+api['id'])
   p.update(apiId=api['id'],apiFetchedAt=cache['metadata']['fetchedAt']);counts['apiMatchedExisting']+=1;continue
  identity='vworld-api-'+api['id'].split('.')[-1]
  if identity in ids:continue
  evidence=dict(kind='official-gis',reference=API+' / '+api['id'])
  p=dict(id=identity,**values,address='Alamat belum tersedia · '+api['id'],role='building',apiId=api['id'],apiFetchedAt=cache['metadata']['fetchedAt'],footprintSource=evidence,heightSource=evidence,attributeSource=API,license='CC BY',sourceUrl=URL)
  additions.append(dict(type='Feature',properties=p,geometry=api['geometry']));ids.add(identity)
 features+=additions;counts['addedApiBuildings']=len(additions)
 for f in features:
  p=f['properties'];p['districtCode']='11560'
  if not p.get('footprintSource') and 'AL_D010' in str(p.get('attributeSource','')):
   p['footprintSource']=dict(kind='official-gis',reference=p['attributeSource']+' / GIS '+str(p.get('gisId') or p['id']))
 counts['totalBuildings']=len(features);counts['officialPositiveHeight']=sum(0<(f['properties'].get('heightM') or 0)<=500 for f in features)
 now=datetime.datetime.now(datetime.timezone.utc).isoformat();metadata=dict(source=SOURCE+' + '+API,boundary='yeongdeungpo-boundary.geojson',sigunguCode='11560',fetchedAt=now,complete=True,policy='Whole building polygons retained when a representative interior point belongs to the official district; no rectangular neighbour district fill. Existing positive heights and native-model evidence retained.')
 for name,selected in [('building-surveys',[f for f in features if 0<(f['properties'].get('heightM') or 0)<=500]),('building-outlines',[f for f in features if not 0<(f['properties'].get('heightM') or 0)<=500])]:
  p=ROOT/f'public/data/{name}.geojson';tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(dict(type='FeatureCollection',features=selected,metadata=metadata),ensure_ascii=False,separators=(',',':')));tmp.replace(p)
 road_cache=json.loads((ROOT/'local-data/vworld-district-api-roads.geojson').read_text());assert road_cache['metadata']['complete'];rendered=[];routing=[]
 for f in road_cache['features']:
  geometry=shape(f['geometry']);name=f['properties'].get('rn','');properties=dict(name=name,source='VWorld LT_L_SPRD',sourceId=f['id'],**{'class':'residential','width':12 if name.endswith('대로') else 8 if name.endswith('로') else 4,'widthEstimated':True})
  parts=list(geometry.geoms) if geometry.geom_type=='MultiLineString' else [geometry]
  for part,g in enumerate(parts):
   if g.is_empty or g.length==0:continue
   routing.append(dict(type='Feature',id=f'{f["id"]}:{part}',geometry=mapping(g),properties=properties))
  clipped=geometry.intersection(district)
  parts=list(clipped.geoms) if clipped.geom_type in ['MultiLineString','GeometryCollection'] else [clipped]
  for part,g in enumerate(parts):
   if g.geom_type!='LineString' or g.is_empty or g.length==0:continue
   rendered.append(dict(type='Feature',id=f'{f["id"]}:{part}',geometry=mapping(g),properties=properties))
 for name,values,scope in [('korean-roads',rendered,'Exact administrative district, clipped'),('korean-routing-roads',routing,'Public road network for routing to outside-district residents; never rendered as environment')]:
  data=dict(type='FeatureCollection',features=values,metadata=dict(source='국토교통부 / VWorld LT_L_SPRD',sourceCount=len(road_cache['features']),fetchedAt=now,complete=True,scope=scope,boundary='yeongdeungpo-boundary.geojson',note='Road width and access are illustrative; pedestrian access/grade separation not certified.'))
  p=ROOT/f'public/data/{name}.geojson';p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 counts.update(renderedRoadSegments=len(rendered),routingRoadSegments=len(routing))
 report=dict(source=metadata['source'],boundary=metadata['boundary'],areaKm2=boundary['metadata']['areaKm2'],counts=dict(counts),policy=metadata['policy'],outsideResidentPolicy='Pin and road-following blue connection only; no Sillim building/environment expansion.',updatedAt=now)
 (ROOT/'public/data/district-coverage-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 # Preserve existing source-level fields; counts are recomputed by the display audit.
 enrichment=json.loads((ROOT/'public/data/building-enrichment.json').read_text());enrichment['counts'].update(totalBuildings=len(features),officialPositiveHeight=counts['officialPositiveHeight'],nativeModelHeightOnly=sum(not(0<(f['properties'].get('heightM') or 0)<=500) and 0<(f['properties'].get('modelHeightM') or 0)<=500 for f in features));enrichment['districtCoverageAudit']='district-coverage-audit.json';(ROOT/'public/data/building-enrichment.json').write_text(json.dumps(enrichment,ensure_ascii=False,indent=2)+'\n')
 coverage=json.loads((ROOT/'src/mapCoverage.json').read_text());w,s,e,n=district.bounds;coverage.update(bounds=[[w,s],[e,n]],extraBounds=[],boundary='data/yeongdeungpo-boundary.geojson',administrativeCode='11560',scope='Yeongdeungpo-gu official administrative boundary',allView=dict(center=[(w+e)/2,(s+n)/2],zoom=13.6,pitch=45,bearing=-20),navigationBounds=[[w-.01,s-.012],[e+.01,n+.01]]);(ROOT/'src/mapCoverage.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
if __name__=='__main__':main()
