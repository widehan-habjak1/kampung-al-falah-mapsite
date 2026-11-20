"""Read VWorld's official 3D documentation and SDK configuration, locally.
Never logs authentication keys or key-bearing URLs.
"""
import importlib.util
import json
from pathlib import Path
import subprocess
import urllib.parse
import argparse

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'local-data/vworld-3d-probe'

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--stage', choices=['initial','sdk','configuration','tiles','district'], default='initial'); args=parser.parse_args()
    spec = importlib.util.spec_from_file_location('config',Path(__file__).with_name('fetch-vworld-building-properties.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    key = module.read_env(ROOT / '.env.local').get('VITE_VWORLD_API_KEY')
    DEST.mkdir(exist_ok=True)
    targets = {
        'guide.html':'https://www.vworld.kr/dev/v4dv_opnws3dmap3guide_s001.do',
        'texture-example.html':'https://www.vworld.kr/dev/v4dv_opnmapexam_s002.do?ppsCtt=API012&exaIde=EXAID_00000000000143',
        'sdk-init.js':'https://map.vworld.kr/js/webglMapInit.js.do?' + urllib.parse.urlencode({'version':'3.0','apiKey':key}),
        'official-samples.json':'https://api.github.com/repos/V-world/V-world_API_sample/git/trees/master?recursive=1',
    }
    if args.stage == 'sdk':
        targets = {
            'reference-list.html':'https://www.vworld.kr/dev/v4dv_opnsearch_s001.do?ppsCtt=API012&searchTab=tab1',
            'WSViewerStartup.js':'https://map.vworld.kr/js/ws3dmap/WS3DRelease3/WSViewerStartup.js',
            'VWViewerStartup.js':'https://map.vworld.kr/js/ws3dmap/WS3DRelease3/VWViewerStartup.v30.min.js?ver=2026091801',
            'vw.ol3WebGL.js':'https://map.vworld.kr/js/ws3dmap/WS3DRelease3/vw.ol3WebGL.v30.js?ver=2026091801',
        }
    if args.stage == 'configuration':
        targets = {
            'vworld-map.json':'https://map.vworld.kr/js/ws3dmap/WS3DRelease3/json/vworld.json',
            'engine-auth.json':'https://map.vworld.kr/dtkmap/selectApiKeyJson.do?' + urllib.parse.urlencode({'apiKey':key, 'output':'json'}),
        }
    if args.stage == 'tiles':
        targets = {}
        def walk(value):
            if isinstance(value,dict):
                if value.get('id') in ['facility_build','facility_build_lod1']:
                    targets[value['id']+'-root.json'] = value['options']['url']
                for child in value.values():walk(child)
            elif isinstance(value,list):
                for child in value:walk(child)
        walk(json.loads((DEST/'vworld-map.json').read_text()))
    if args.stage == 'district':
        targets = {}
        for layer,suffix in [('facility_build','/Yeongdeungpo-gu/tileset.json'),('facility_build_lod1','/1156/tileset.json')]:
            def collect(node):
                content=node.get('content') or {};uri=content.get('uri','')
                if uri.endswith(suffix):targets[layer+'-yeongdeungpo.json']=urllib.parse.urljoin('https://cdn.vworld.kr/TDServer/services/map4/',uri)
                for child in node.get('children',[]):collect(child)
            collect(json.loads((DEST/(layer+'-root.json')).read_text())['root'])
    for name,url in targets.items():
        r = subprocess.run(['curl','--config','-'],input='url = '+json.dumps(url)+'\nsilent\nshow-error\nlocation\nmax-time = 40\nreferer = "http://127.0.0.1:5422/"\n',capture_output=True,text=True)
        if r.returncode: print(name+': HTTPS request failed'); continue
        (DEST/name).write_text(r.stdout)
        print(name+': '+str(len(r.stdout))+' characters saved locally')

if __name__ == '__main__':main()
