import fs from 'node:fs';
import {VectorTile} from '@mapbox/vector-tile';
import Pbf from 'pbf';
const meta=JSON.parse(fs.readFileSync('/tmp/kaf-tiles.json'));const z=14,n=2**z;
const tx=lon=>Math.floor((lon+180)/360*n),ty=lat=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n);
const out={buildings:[],facilities:[],parks:[],roads:[]};let count=0;
for(let x=tx(126.895);x<=tx(126.931);x++)for(let y=ty(37.522);y<=ty(37.495);y++){
const url=meta.tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y);const r=await fetch(url);if(!r.ok)throw Error('Tile '+r.status);const tile=new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
for(const [layer,key]of [['building','buildings'],['poi','facilities'],['landuse','parks'],['landcover','parks'],['transportation','roads']]){const l=tile.layers[layer];if(!l)continue;for(let i=0;i<l.length;i++){const f=l.feature(i).toGeoJSON(x,y,z);const c=f.geometry.type==='Point'?f.geometry.coordinates:f.geometry.type==='Polygon'?f.geometry.coordinates[0][0]:f.geometry.type==='MultiPolygon'?f.geometry.coordinates[0][0][0]:f.geometry.type==='LineString'?f.geometry.coordinates[0]:null;if(!c||c[0]<126.895||c[0]>126.931||c[1]<37.495||c[1]>37.522)continue;f.id=++count;out[key].push(f)}}}
out.buildings=out.buildings.flatMap(f=>f.geometry.type==='MultiPolygon'?f.geometry.coordinates.map(c=>({...f,id:++count,geometry:{type:'Polygon',coordinates:c}})):[f]).filter(f=>{const c=f.geometry.coordinates[0][0];return c[0]>=126.895&&c[0]<=126.931&&c[1]>=37.495&&c[1]<=37.522});out.facilities=out.facilities.filter(f=>['school','hospital','police','townhall','library','marketplace','community_centre','station','subway','park'].includes(f.properties.subclass));out.parks=out.parks.filter(f=>['park','grass','wood','forest','garden','recreation_ground'].includes(f.properties.class));fs.writeFileSync('public/data/map.json',JSON.stringify(out));console.log(Object.fromEntries(Object.entries(out).map(([k,v])=>[k,v.length])));
