"""Align the user's 1500 x 1490 north-up park screenshot to public GIS controls.
Requires numpy. Pixel selections are image interpretation, not survey coordinates.
Writes editable WGS84 landmarks and paths; does not copy the user's image.
"""
import json,math
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
origin=[126.91089843287602,37.515286369386324]
controls=[
 ([1223,187],[126.91197824134278,37.5163486635607]),
 ([1308,171],[126.91217818815312,37.51638016961256]),
 ([1369,417],[126.91230238013404,37.51590101470875]),
 ([1281,434],[126.91209938147875,37.51586869565865]),
 ([823,1398],[126.91099405288696,37.513964025873975]),
]
sx=111319.49079327358*math.cos(math.radians(origin[1]));sy=111319.49079327358
A=np.array([[x,y,1] for (x,y),_ in controls]);Y=np.array([[(lon-origin[0])*sx,(lat-origin[1])*sy] for _,(lon,lat) in controls]);matrix=np.linalg.lstsq(A,Y,rcond=None)[0]
def geo(pixel):
 east,north=np.array([*pixel,1])@matrix
 return [round(origin[0]+east/sx,9),round(origin[1]+north/sy,9)]
pixels=dict(plaza=[707,543],fountain=[1135,890],pavilion=[804,973],playground=[768,1014],southCourt=[846,1213],northCourt=[1079,167],northGreenCourt=[1104,263],basketballCourt=[1244,64],sculpture=[737,782],triangle=[303,590],flowerGarden=[452,981],lawn=[1000,499])
paths=[
 dict(width=5,points=[[707,543],[721,660],[737,782],[752,880],[768,1014],[810,1100]]),
 dict(width=4,points=[[303,590],[430,612],[550,581],[707,543]]),
 dict(width=3.5,points=[[707,543],[716,409],[781,304],[875,256],[991,265],[1104,263]]),
 dict(width=3.3,points=[[737,782],[910,740],[1042,790],[1135,890],[1087,1018],[1005,1125],[934,1250],[858,1365],[760,1360],[628,1270],[505,1190],[376,1119],[320,998],[348,866],[350,740],[324,644],[303,590]]),
 dict(width=3.3,points=[[303,590],[415,493],[506,386],[610,310],[666,207],[821,190],[983,123]]),
 dict(width=3.3,points=[[991,265],[1207,340],[1183,440],[1232,592],[1145,730],[1135,890]]),
 dict(width=3,points=[[452,981],[571,1000],[768,1014]]),
]
data=dict(source=dict(image='Screenshot 2026-10-23 at 9.29.22 AM.png',imageSize=[1500,1490],method='Affine registration to four Yeongdeungpo Cultural Center GIS perimeter corners and southeast park corner; manually interpreted feature centres.',accuracy='Image-aligned interpretation, not a field survey. Control-fit residual is not ground-position accuracy.',controls=[dict(pixel=p,coordinates=c) for p,c in controls],controlResidualM=[round(float(x),3) for x in np.linalg.norm(A@matrix-Y,axis=1)]),landmarks={k:dict(pixel=p,coordinates=geo(p)) for k,p in pixels.items()},paths=[dict(width=p['width'],coordinates=list(map(geo,p['points']))) for p in paths],courts=dict(southCourt=dict(kind='futsal',width=42,depth=24,bearing=57),northCourt=dict(kind='badminton',width=33,depth=20,bearing=9),northGreenCourt=dict(kind='tennis',width=27,depth=18,bearing=9),basketballCourt=dict(kind='basketball',width=30,depth=20,bearing=9)),plazaRadiusM=24,pavilionBearing=-55)
(ROOT/'src/map/parkLayout.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print('Saved',len(pixels),'image-aligned landmarks and',len(paths),'paths')
