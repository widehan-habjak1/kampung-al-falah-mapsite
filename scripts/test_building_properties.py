import copy
import importlib.util
import tempfile
import unittest
from pathlib import Path

def module(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result

fetch = module('fetch-vworld-building-properties')
merge = module('merge-vworld-building-properties')
PNU = '1156013200101860356'

def dataset(height=0):
    return {'features': [{'properties': {'id': 'fixture', 'gisId': 'test-gis', 'pnu': PNU, 'heightM': height}, 'geometry': {'type': 'Polygon', 'coordinates': [[[0,0],[1,0],[1,1],[0,0]]]}}]}

def row(**changes):
    return dict(gisIdntfcNo='test-gis', pnu=PNU, buldHg=12.4, buldBildngAr=75, **changes)

class PropertiesTests(unittest.TestCase):
    def test_env_whitespace_quotes(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / '.env'
            path.write_text(' export KEY = "test-value"\nDOMAIN = https://example.test # comment\n')
            self.assertEqual(fetch.read_env(path), {'KEY': 'test-value', 'DOMAIN': 'https://example.test'})

    def test_empty_success_code_and_rejection(self):
        self.assertEqual(fetch.parse_page({'buildingUses': {'resultCode': '', 'totalCount': '1', 'field': [{'buldHg': '0'}]}}), ([{'buldHg': '0'}], 1))
        with self.assertRaises(fetch.PropertiesError):
            fetch.parse_page({'buildingUses': {'resultCode': 'INCORRECT_KEY'}})
        with self.assertRaises(fetch.PropertiesError):
            fetch.parse_page({})

    def test_exact_identity_fills_without_geometry_changes(self):
        data = dataset()
        geometry = copy.deepcopy(data['features'][0]['geometry'])
        counts, _ = merge.merge_properties([data], [row()], 'test-date')
        self.assertEqual(counts['heightsFilled'], 1)
        self.assertEqual(data['features'][0]['properties']['heightM'], 12.4)
        self.assertEqual(data['features'][0]['properties']['buildingAreaM2'], 75)
        self.assertEqual(data['features'][0]['geometry'], geometry)

    def test_neighbor_or_other_parcel_never_matches(self):
        for field, value in [('gisIdntfcNo', 'neighbor'), ('pnu', '1156013200101860357')]:
            data = dataset()
            record = row(); record[field] = value
            counts, _ = merge.merge_properties([data], [record], 'test-date')
            self.assertEqual(counts['unmatched'], 1)
            self.assertEqual(data['features'][0]['properties']['heightM'], 0)

    def test_zero_does_not_erase_and_conflicts_do_not_fill(self):
        data = dataset(10)
        record = row(); record['buldHg'] = 0
        merge.merge_properties([data], [record], 'test-date')
        self.assertEqual(data['features'][0]['properties']['heightM'], 10)
        data = dataset()
        other = row(); other['buldHg'] = 15
        counts, _ = merge.merge_properties([data], [row(), other], 'test-date')
        self.assertEqual(counts['heightConflicts'], 1)
        self.assertEqual(data['features'][0]['properties']['heightM'], 0)

    def test_positive_official_disagreement_preserves_existing(self):
        data = dataset(10)
        counts, _ = merge.merge_properties([data], [row()], 'test-date')
        self.assertEqual(counts['existingHeightDisagreements'], 1)
        self.assertEqual(data['features'][0]['properties']['heightM'], 10)

if __name__ == '__main__':
    unittest.main()
