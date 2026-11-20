// Decode the official VWorld model geometry with Three.js's bundled Draco decoder.
// Offline only. Textures are not read; output is kept in ignored local-data.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { Matrix4, Vector3, Quaternion } from 'three';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const cache=path.join(root,'local-data/vworld-3d-models');
const decoderPath=path.join(root,'node_modules/three/examples/jsm/libs/draco/draco_decoder.js');
const decoderModule={exports:{}};
new Function('module','exports','require','__dirname','__filename',fs.readFileSync(decoderPath,'utf8'))(decoderModule,decoderModule.exports,createRequire(import.meta.url),path.dirname(decoderPath),decoderPath);
const draco=await decoderModule.exports({});
const layer='forecourt';
const sample=process.argv.includes('--sample');
const index=JSON.parse(fs.readFileSync(path.join(cache,layer+'-tile-index.json'),'utf8'));
const destination=path.join(cache,layer+'-decoded.jsonl.gz');
const stream=fs.createWriteStream(destination+'.tmp');
const gzip=zlib.createGzip();gzip.pipe(stream);
const yUpToZUp=new Matrix4().makeRotationX(Math.PI/2);
let total=0,tiles=0;
for(const item of index.models.filter(item => item.content.nodeGeometricError === 0)){
  const filename=crypto.createHash('sha256').update(item.url).digest('hex')+path.extname(new URL(item.url).pathname);
  const full=path.join(cache,filename);
  if(!fs.existsSync(full)){if(sample)continue;throw Error('Missing cached model: '+filename);}
  const raw=fs.readFileSync(full);
  if(raw.toString('ascii',0,4)!=='b3dm')throw Error('Unsupported tile format');
  const [ftj,ftb,btj,btb]=[12,16,20,24].map(p=>raw.readUInt32LE(p));
  const feature=JSON.parse(raw.toString('utf8',28,28+ftj).trim().replace(/\0+$/,''));
  const bs=28+ftj+ftb;
  const batch=JSON.parse(raw.toString('utf8',bs,bs+btj).trim().replace(/\0+$/,''));
  const glb=raw.subarray(bs+btj+btb);
  if(glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(4)!==2)throw Error('Unsupported GLB');
  const jl=glb.readUInt32LE(12);
  const gltf=JSON.parse(glb.toString('utf8',20,20+jl).trim().replace(/\0+$/,''));
  const binary=glb.subarray(28+jl);
  const accessorValues=(id)=>{
    const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView];
    const types={5120:['readInt8',1],5121:['readUInt8',1],5122:['readInt16LE',2],5123:['readUInt16LE',2],5125:['readUInt32LE',4],5126:['readFloatLE',4]};
    const [read,bytes]=types[a.componentType];const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const values=[];const start=(view.byteOffset||0)+(a.byteOffset||0),stride=view.byteStride||width*bytes;
    for(let i=0;i<a.count;i++)for(let j=0;j<width;j++)values.push(binary[read](start+i*stride+j*bytes));
    return values;
  };
  const rtc=feature.RTC_CENTER||[0,0,0];
  const perBatch=new Map();
  const visit=(nodeId,parent)=>{
    const node=gltf.nodes[nodeId];
    const transform=parent.clone();
    if(node.matrix)transform.multiply(new Matrix4().fromArray(node.matrix));
    else if(node.translation||node.rotation||node.scale)transform.multiply(new Matrix4().compose(new Vector3().fromArray(node.translation||[0,0,0]),new Quaternion().fromArray(node.rotation||[0,0,0,1]),new Vector3().fromArray(node.scale||[1,1,1])));
    if(node.mesh!==undefined){
      for(const primitive of gltf.meshes[node.mesh].primitives){
        const ext=primitive.extensions?.KHR_draco_mesh_compression;
        let positions,ids,triangles;
        if(ext){
          const view=gltf.bufferViews[ext.bufferView];
          const bytes=binary.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength);
          const decoder=new draco.Decoder(),buffer=new draco.DecoderBuffer(),mesh=new draco.Mesh();
          buffer.Init(new Int8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength),bytes.byteLength);
          const status=decoder.DecodeBufferToMesh(buffer,mesh);
          if(!status.ok())throw Error('Draco geometry decoding failed');
          const p=new draco.DracoFloat32Array(),b=new draco.DracoFloat32Array(),face=new draco.DracoInt32Array();
          decoder.GetAttributeFloatForAllPoints(mesh,decoder.GetAttributeByUniqueId(mesh,ext.attributes.POSITION),p);
          decoder.GetAttributeFloatForAllPoints(mesh,decoder.GetAttributeByUniqueId(mesh,ext.attributes._BATCHID),b);
          positions=Array.from({length:p.size()},(_,i)=>p.GetValue(i));ids=Array.from({length:b.size()},(_,i)=>b.GetValue(i));triangles=[];
          for(let i=0;i<mesh.num_faces();i++){decoder.GetFaceFromMesh(mesh,i,face);triangles.push([0,1,2].map(j=>face.GetValue(j)));}
          for(const value of [face,p,b,mesh,buffer,decoder])draco.destroy(value);
        }else{
          positions=accessorValues(primitive.attributes.POSITION);ids=accessorValues(primitive.attributes._BATCHID);
          const indices=accessorValues(primitive.indices);triangles=[];for(let i=0;i<indices.length;i+=3)triangles.push(indices.slice(i,i+3));
        }
        const pointRecords=[];
        for(let i=0;i<ids.length;i++){
          const id=Math.round(ids[i]);
          if(!perBatch.has(id))perBatch.set(id,{points:[],faces:[]});
          const entry=perBatch.get(id);
          const v=new Vector3(positions[i*3],positions[i*3+1],positions[i*3+2]).applyMatrix4(transform);
          pointRecords.push({id,index:entry.points.length});entry.points.push([v.x+rtc[0],v.y+rtc[1],v.z+rtc[2]]);
        }
        for(const triangle of triangles){
          const p=triangle.map(j=>pointRecords[j]);
          if(p.every(v=>v.id===p[0].id))perBatch.get(p[0].id).faces.push(p.map(v=>v.index));
          else throw Error('Triangle crosses model identities');
        }
      }
    }
    for(const child of node.children||[])visit(child,transform);
  };
  for(const node of gltf.scenes[gltf.scene||0].nodes)visit(node,yUpToZUp);
  for(const [id,geometry] of perBatch){
    const properties=Object.fromEntries(Object.entries(batch).map(([k,v])=>[k,Array.isArray(v)?v[id]:null]));
    const record={layer,tileUrl:item.url,geometricError:item.content.nodeGeometricError??null,properties,...geometry};
    if(!gzip.write(JSON.stringify(record)+'\n'))await once(gzip,'drain');total++;
    if(sample&&total<=2)console.log(JSON.stringify({...record,points:record.points.slice(0,3),faces:record.faces.slice(0,2)}));
  }
  tiles++;if(tiles%50===0)console.log(`${layer}: decoded ${tiles} tiles, ${total} model instances`);
  if(sample)break;
}
gzip.end();await new Promise((resolve,reject)=>{stream.on('finish',resolve);stream.on('error',reject);gzip.on('error',reject);});
fs.renameSync(destination+'.tmp',destination);
console.log(`${layer}: ${total} model instances decoded from ${tiles} tiles`);
