"""Restore public use, parcel and floor attributes from the same VWorld DBF.
Schema: 국가중점데이터 컬럼정의서(26.08.19), AL_D010 A8/A9/A16/A26.
Usage: python3 scripts/enrich-vworld.py /path/to/AL_D010_11_20261009
Never exports ownership or resident data. Keeps missing official heights as missing.
"""
import json, sys
from pathlib import Path
import struct
# Minimal read-only dBASE reader; avoids an extra runtime dependency.
stream=Path(sys.argv[1]).with_suffix('.dbf').open('rb')
header=stream.read(32);header_len,record_len=struct.unpack_from('<HH',header,8)
fields={};offset=1
while stream.tell()<header_len-1:
 desc=stream.read(32)
 if desc[0]==13:break
 name=desc[:11].split(b'\0')[0].decode('ascii');length=desc[16]
 fields[name]=(offset,length);offset+=length
def record(index):
 stream.seek(header_len+index*record_len);raw=stream.read(record_len)
 result={name:raw[start:start+length].decode('cp949').strip(' \x00') for name,(start,length) in fields.items()}
 for key in ['A26','A27']:
  result[key]=int(float(result[key])) if result[key] and set(result[key]) != {'*'} else None
 return result
for name in ['building-surveys','building-outlines']:
 path=Path('public/data')/(name+'.geojson');data=json.loads(path.read_text())
 for feature in data['features']:
  p=feature['properties'];row=int(p['id'].split('-')[-1]);r=record(row)
  assert str(r['A0'])==p['id'].split('-')[1],p['id']
  p.update(mainUseCode=r['A8'],mainUseName=r['A9'],floors=r['A26'],undergroundFloors=r['A27'],pnu=r['A2'])
  p['useSource']='국토교통부 GIS건물통합정보 AL_D010 / A8 건축물용도코드 / A9 건축물용도명'
 path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 print(name,len(data['features']))
