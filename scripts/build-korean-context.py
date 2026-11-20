"""Rebuild curated context from official building polygons and user map references.
No OSM input. Park boundary is image interpretation, never cadastral accuracy.
"""
import json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def build():
 layout=json.loads((ROOT/'src/map/parkLayout.json').read_text())
 controls=layout['source']['controls'][:4]  # Four official cultural-centre GIS corners only.
 # Least-squares affine fit in offsets for numerical stability, no optional packages.
 origin=controls[0]['coordinates'];A=[[c['pixel'][0],c['pixel'][1],1] for c in controls]
 def fit(axis):
  y=[c['coordinates'][axis]-origin[axis] for c in controls]
  m=[[sum(r[i]*r[j] for r in A) for j in range(3)]+[sum(r[i]*v for r,v in zip(A,y))] for i in range(3)]
  for i in range(3):
   best=max(range(i,3),key=lambda k:abs(m[k][i]));m[i],m[best]=m[best],m[i]
   v=m[i][i];m[i]=[x/v for x in m[i]]
   for k in range(3):
    if k!=i:
     v=m[k][i];m[k]=[a-v*b for a,b in zip(m[k],m[i])]
  return [r[3] for r in m]
 mx,my=fit(0),fit(1)
 def geo(p):return [round(origin[0]+sum(a*b for a,b in zip([*p,1],mx)),9),round(origin[1]+sum(a*b for a,b in zip([*p,1],my)),9)]
 # North-up user screenshot, 1500 x 1490, dated 2026-10-23 09:29:22.
 pixels=[[445,290],[1340,0],[1380,590],[1280,810],[1120,1120],[890,1370],[820,1400],[270,1080],[205,800],[190,630],[150,580],[150,500],[210,470],[245,535],[440,490],[445,290]]
 park=dict(type='Feature',id='reference-yeongdeungpo-park',properties=dict(name='영등포공원',source='User north-up map screenshot, affine GIS registration; interpreted boundary'),geometry=dict(type='Polygon',coordinates=[[geo(p) for p in pixels]]))
 fs=json.loads((ROOT/'public/data/building-surveys.geojson').read_text())['features']+json.loads((ROOT/'public/data/building-outlines.geojson').read_text())['features']
 index={f['properties']['id']:f for f in fs}
 places=[]
 for fid,en,ko,amenity in [
  ('11560-23151-109990','Seoul Usin Elementary School','서울우신초등학교','school'),
  ('11560-21999-507842','Janghun High School','장훈고등학교','school'),
  ('11560-22468-390062','Yeongdeungpo Womens High School','영등포여자고등학교','school'),
  ('11560-18494-507072','Seoul Yeongsin Elementary School','서울영신초등학교','school'),
  ('11560-18550-507350','Yeongdeungpo Station','영등포역','station')]:
  f=index[fid];p=f['properties'];g=f['geometry'];ring=g['coordinates'][0] if g['type']=='Polygon' else g['coordinates'][0][0]
  # Polygon bounding-box centre is an anchor, not a verified entrance.
  coords=[(min(v[i] for v in ring)+max(v[i] for v in ring))/2 for i in range(2)]
  places.append(dict(type='Feature',id='registry-place-'+fid,geometry=dict(type='Point',coordinates=coords),properties=dict(name=ko,**{'name:en':en},subclass=amenity,**{'addr:full':p['address']},surveyId=fid,source='VWorld registry polygon; marker is building anchor, not entrance')))
 center=[126.910773583,37.51563546]
 places.append(dict(type='Feature',id='reference-yeongdeungpo-park',geometry=dict(type='Point',coordinates=center),properties=dict(name='영등포공원',**{'name:en':'Yeongdeungpo Park'},subclass='park',source=park['properties']['source'])))
 target=ROOT/'public/data/korean-context.json'
 target.write_text(json.dumps(dict(parks=[park],facilities=places,metadata=dict(source='Official VWorld registry + user-supplied map image; Yeouido Kakao boundary added by runtime',noOsm=True,boundaryAccuracy='Manual image alignment, not a survey')),ensure_ascii=False,indent=2)+'\n')
 print('Curated context:',len(places),'places; image-based Yeongdeungpo boundary. No OSM input.')
if __name__=='__main__':build()
