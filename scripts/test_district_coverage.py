import json, unittest
from pathlib import Path
from shapely.geometry import shape
ROOT=Path(__file__).resolve().parents[1]
class DistrictCoverageTests(unittest.TestCase):
 def test_all_building_anchors_belong_to_official_district(self):
  boundary=json.loads((ROOT/'public/data/yeongdeungpo-boundary.geojson').read_text())
  district=shape(boundary['features'][0]['geometry'])
  total=0
  for name in ['building-surveys','building-outlines']:
   data=json.loads((ROOT/f'public/data/{name}.geojson').read_text())
   for f in data['features']:
    self.assertEqual(f['properties']['districtCode'],'11560')
    self.assertTrue(district.covers(shape(f['geometry']).representative_point()),f['properties']['id'])
    total+=1
  audit=json.loads((ROOT/'public/data/district-coverage-audit.json').read_text())
  self.assertEqual(total,audit['counts']['totalBuildings'])
  self.assertGreater(audit['counts']['addedShpBuildings'],6000)
 def test_rendered_roads_are_clipped_but_external_roads_are_routing_only(self):
  district=shape(json.loads((ROOT/'public/data/yeongdeungpo-boundary.geojson').read_text())['features'][0]['geometry'])
  streets=json.loads((ROOT/'public/data/korean-roads.geojson').read_text())
  for f in streets['features']:
   self.assertTrue(district.buffer(1e-10).covers(shape(f['geometry'])),f['id'])
  routing=json.loads((ROOT/'public/data/korean-routing-roads.geojson').read_text())
  self.assertTrue(any(not district.covers(shape(f['geometry'])) for f in routing['features']))
