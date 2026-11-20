"""Extract public GIS outlines; pip install pyshp pyproj shapely. No resident data.
Usage: python scripts/extract-vworld.py /path/to/AL_D010_11_20261009
Outputs all outlines locally for audit, and positive-height volumes publicly.
Schema: VWorld 국가중점데이터 컬럼정의서 (26.08.19), AL_D010.
"""
import json
import sys
import zipfile
import shutil
import tempfile
from pathlib import Path
import shapefile
from pyproj import CRS, Transformer
from shapely.geometry import shape, mapping, box
from shapely.ops import transform, unary_union

base = Path(sys.argv[1])
if base.suffix == '.zip':
    archive = zipfile.ZipFile(base)
    stem = next(n[:-4] for n in archive.namelist() if n.endswith('.shp'))
    crs = CRS.from_wkt(archive.read(stem + '.prj').decode())
    # pyshp seeks to zero for every DBF record. Decompress once into temporary
    # disk files rather than inflating a 1.2 GB ZIP member for every building.
    temporary = {}
    for suffix in ['shp', 'shx', 'dbf']:
        handle = tempfile.TemporaryFile()
        with archive.open(stem + '.' + suffix) as source:
            shutil.copyfileobj(source, handle, length=1024 * 1024)
        handle.seek(0)
        temporary[suffix] = handle
    reader = shapefile.Reader(**temporary, encoding='cp949')
else:
    crs = CRS.from_wkt(base.with_suffix('.prj').read_text())
    reader = shapefile.Reader(str(base), encoding='cp949')
assert crs.to_dict() == CRS.from_epsg(5186).to_dict(), f'Unexpected projection: {crs}'
# ESRI WKT datum spelling is not recognized by PROJ; verified projection and
# GRS80 parameters match the file's explicit EPSG:5186 authority.
crs = CRS.from_epsg(5186)
project = Transformer.from_crs(4326, crs, always_xy=True).transform
unproject = Transformer.from_crs(crs, 4326, always_xy=True).transform
coverage = json.loads(Path('src/mapCoverage.json').read_text())
boundary_path = Path('public/data/yeongdeungpo-boundary.geojson')
if coverage.get('administrativeCode') and boundary_path.exists():
    district = shape(json.loads(boundary_path.read_text())['features'][0]['geometry'])
    region = transform(project, district)
else:
    regions = [box(*(coverage['bounds'][0] + coverage['bounds'][1])), *[box(*b) for b in coverage.get('extraBounds', [])]]
    region = transform(project, unary_union(regions))
features = []
for item in reader.iterShapeRecords(bbox=region.bounds):
    geom = shape(item.shape.__geo_interface__)
    if not region.covers(geom.representative_point()):
        continue
    r = item.record.as_dict()
    # A16 is height; A20 is violation flag, NOT height.
    identity = f'{r["A23"]}-{r["A0"]}-{item.shape.oid}'
    ref = f'국토교통부 GIS건물통합정보 / {base.name} / A0={r["A0"]} / A1={r["A1"]} / A22={r["A22"]} / row={item.shape.oid}'
    p = dict(id=identity, address=f'{r["A4"]} {r["A5"]}', heightM=r['A16'],
             role='building', block=r['A25'], gisId=r['A1'], pnu=r['A2'],
             registerId=r['A19'], name=r['A24'], floors=r['A26'],
             footprintSource=dict(kind='official-gis', reference=ref),
             heightSource=dict(kind='official-gis', reference=ref+' / A16 높이(m)'),
             license='CC BY', sourceUrl='https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?dsId=18&svcCde=NA')
    if not geom.is_valid:
        p['geometryInvalid'] = True
    features.append(dict(type='Feature',properties=p,geometry=mapping(transform(unproject,geom))))
Path('local-data').mkdir(exist_ok=True)
Path('local-data/vworld-outlines.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=features),ensure_ascii=False))
valid = [f for f in features if not f['properties'].get('geometryInvalid') and 0 < (f['properties']['heightM'] or 0) <= 500]
Path('public/data/building-surveys.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=valid),ensure_ascii=False,separators=(',',':')))
flat = [dict(type='Feature', properties={k:f['properties'][k] for k in ['id','address','heightM','name','block','registerId']}, geometry=f['geometry']) for f in features if not f['properties'].get('geometryInvalid') and not (0 < (f['properties']['heightM'] or 0) <= 500)]
Path('public/data/building-outlines.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=flat),ensure_ascii=False,separators=(',',':')))
print(json.dumps(dict(outlines=len(features),positiveHeight=len(valid),missingHeight=len(features)-len(valid),crs=crs.to_epsg())))
