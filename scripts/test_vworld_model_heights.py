import importlib.util
from pathlib import Path
import unittest
from pyproj import Transformer
from shapely.geometry import box, mapping
from shapely.strtree import STRtree

spec=importlib.util.spec_from_file_location('model_match',Path(__file__).with_name('match-vworld-3d-heights.py'))
model=importlib.util.module_from_spec(spec);spec.loader.exec_module(model)

class ModelHeightTests(unittest.TestCase):
    def test_ecef_model_height_is_relative_not_absolute_roof_altitude(self):
        to_ecef=Transformer.from_crs(4979,4978,always_xy=True)
        ring=[(126.91,37.51),(126.9101,37.51),(126.9101,37.5101),(126.91,37.5101)]
        points=[to_ecef.transform(lon,lat,h) for h in [42,57] for lon,lat in ring]
        geometry,span=model.model_geometry({'points':points,'faces':[[0,1,2],[0,2,3],[4,5,6],[4,6,7]]})
        self.assertAlmostEqual(span,15,places=4)
        self.assertGreater(geometry.area,90)

    def test_same_parcel_still_requires_geometry_agreement(self):
        shapes=[box(0,0,10,10),box(20,0,30,10)]
        features=[{'properties':{'pnu':'parcel'}} for _ in shapes]
        tree=STRtree(shapes)
        self.assertEqual(model.choose_candidate(box(40,0,50,10),'parcel',features,shapes,tree),[])
        match=model.choose_candidate(shapes[0],'parcel',features,shapes,tree)
        self.assertEqual(match,[(1.0,0,True)])

    def test_different_parcel_still_requires_mutual_geometry_coverage(self):
        shapes=[box(0,0,10,10)];features=[{'properties':{'pnu':'old'}}];tree=STRtree(shapes)
        self.assertEqual(model.choose_candidate(box(4,0,14,10),'new',features,shapes,tree),[])
        self.assertEqual(len(model.choose_candidate(box(1,0,11,10),'new',features,shapes,tree)),1)
        self.assertEqual(model.choose_candidate(shapes[0],'new',features,shapes,tree),[(1.0,0,False)])

    def test_ambiguous_overlapping_buildings_are_not_assigned(self):
        shapes=[box(0,0,10,10),box(.1,0,10.1,10)]
        features=[{'properties':{'pnu':'parcel'}} for _ in shapes]
        self.assertEqual(model.choose_candidate(shapes[0],'parcel',features,shapes,STRtree(shapes)),[])

if __name__=='__main__': unittest.main()
