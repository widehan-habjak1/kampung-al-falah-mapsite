import copy
import importlib.util
import json
from pathlib import Path
import unittest

def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name+'.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module

fetch = load('fetch-molit-building-register')
merge = load('merge-molit-building-register')
PNU = '1156013200101860356'

def fixture(height=0):
    return {'features':[{'properties':{'id':'test','gisId':'gis-test','pnu':PNU,'heightM':height},'geometry':{'type':'Polygon','coordinates':[[[0,0],[1,0],[1,1],[0,0]]]}}]}

def row(height=12.3,pk='123'):
    return dict(mgmBldrgstPk=pk,sigunguCd='11560',bjdongCd='13200',platGbCd='0',bun='0186',ji='0356',heit=height,archArea=64)

def bridge(pk='123'):
    return dict(gisIdntfcNo='gis-test',pnu=PNU,buldIdntfcNo=pk)

class RegisterTests(unittest.TestCase):
    def test_gateway_timeout_and_auth_errors(self):
        for code in ['05','30']:
            with self.assertRaisesRegex(fetch.RegisterError,code):
                fetch.parse_response(json.dumps({'OpenAPI_ServiceResponse':{'cmmMsgHeader':{'returnReasonCode':code,'errMsg':'test'}}}))
        with self.assertRaises(fetch.RegisterError): fetch.parse_response('')

    def test_single_item_and_empty_page(self):
        payload = {'response':{'header':{'resultCode':'00'},'body':{'items':{'item':row()},'totalCount':1}}}
        self.assertEqual(fetch.parse_response(json.dumps(payload)),([row()],1))
        payload['response']['body'] = {'items':'','totalCount':0}
        self.assertEqual(fetch.parse_response(json.dumps(payload)),([],0))

    def test_exact_crosswalk_restores_height_preserves_polygon(self):
        data=fixture(); before=copy.deepcopy(data['features'][0]['geometry'])
        counts,_=merge.merge_register([data],[row()],[bridge()],'test-date')
        self.assertEqual(counts['heightsFilled'],1)
        self.assertEqual(data['features'][0]['properties']['heightM'],12.3)
        self.assertEqual(data['features'][0]['geometry'],before)

    def test_neighbor_pk_or_other_parcel_cannot_supply_height(self):
        for field,value in [('mgmBldrgstPk','456'),('ji','0357')]:
            record=row();record[field]=value;data=fixture()
            counts,_=merge.merge_register([data],[record],[bridge()],'test-date')
            self.assertEqual(counts['registryNotFound'],1)
            self.assertEqual(data['features'][0]['properties']['heightM'],0)

    def test_ambiguous_crosswalk_never_uses_parcel_consensus(self):
        data=fixture()
        counts,_=merge.merge_register([data],[row(),row(pk='456')],[bridge(),bridge('456')],'test-date')
        self.assertEqual(counts['ambiguousBridge'],1)
        self.assertEqual(data['features'][0]['properties']['heightM'],0)

    def test_zero_conflicting_and_disagreeing_heights(self):
        data=fixture(10)
        merge.merge_register([data],[row(0)],[bridge()],'test-date')
        self.assertEqual(data['features'][0]['properties']['heightM'],10)
        counts,_=merge.merge_register([data],[row()],[bridge()],'test-date')
        self.assertEqual(counts['existingHeightDisagreements'],1)
        self.assertEqual(data['features'][0]['properties']['heightM'],10)
        data=fixture()
        counts,_=merge.merge_register([data],[row(10),row(15)],[bridge()],'test-date')
        self.assertEqual(counts['conflictingRegistryHeights'],1)
        self.assertEqual(data['features'][0]['properties']['heightM'],0)

if __name__=='__main__': unittest.main()
