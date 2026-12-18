// Decode cached VWorld LoD4 (B_4) tiles into per-model triangles with sampled texture colours.
// Usage: node scripts/neighborhood/decode_tiles.mjs <name>
// Reads local-data/vworld-3d-models/<name>/tiles.txt, writes .../<name>/models.json (geodetic lon, lat, h).
// Recovered from the Fase 6 Singil run (formerly a temporary hood.mjs).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { Matrix4, Vector3, Quaternion } from "three";
const root = process.cwd(),
  cache = path.join(root, "local-data/vworld-3d-models");
function moduleFactory(name) {
  const filename = path.join(
    root,
    "node_modules/three/examples/jsm/libs",
    name,
  );
  const mod = { exports: {} };
  return (
    new Function(
      "module",
      "exports",
      "require",
      "__dirname",
      "__filename",
      fs.readFileSync(filename, "utf8"),
    )(
      mod,
      mod.exports,
      createRequire(import.meta.url),
      path.dirname(filename),
      filename,
    ) || mod.exports
  );
}
const draco = await moduleFactory("draco/draco_decoder.js")({});
const basis = await moduleFactory("basis/basis_transcoder.js")({
  wasmBinary: fs.readFileSync(
    path.join(
      root,
      "node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm",
    ),
  ),
});
basis.initializeBasis();

const name=process.argv[2];if(!name)throw Error('usage: decode_tiles.mjs <name>');
const assets=path.join(cache,name);
const all={};for(const tile of fs.readFileSync(path.join(assets,'tiles.txt'),'utf8').trim().split('\n')){const filename=assets+'/'+tile;
  const raw = fs.readFileSync(filename);
  const [ftj, ftb, btj, btb] = [12, 16, 20, 24].map((i) => raw.readUInt32LE(i));
  const feature = JSON.parse(
    raw
      .toString("utf8", 28, 28 + ftj)
      .trim()
      .replace(/\0+$/, ""),
  );
  const batchStart = 28 + ftj + ftb;
  const batch = JSON.parse(
    raw
      .toString("utf8", batchStart, batchStart + btj)
      .trim()
      .replace(/\0+$/, ""),
  );
  const glb = raw.subarray(batchStart + btj + btb);
  const jl = glb.readUInt32LE(12);
  const gltf = JSON.parse(
    glb
      .toString("utf8", 20, 20 + jl)
      .trim()
      .replace(/\0+$/, ""),
  );
  const binary = glb.subarray(28 + jl);
  const textures = new Map();
  function textureFor(primitive) {
    const material = gltf.materials?.[primitive.material];
    const tex =
      gltf.textures?.[material?.pbrMetallicRoughness?.baseColorTexture?.index];
    const source = tex?.extensions?.KHR_texture_basisu?.source;
    if (source === undefined) return null;
    if (textures.has(source)) return textures.get(source);
    const image = gltf.images[source],
      v = gltf.bufferViews[image.bufferView];
    const bytes = binary.subarray(
      v.byteOffset || 0,
      (v.byteOffset || 0) + v.byteLength,
    );
    const file = new basis.KTX2File(new Uint8Array(bytes));
    let texture = null;
    try {
      if (!file.isValid() || !file.startTranscoding()) return null;
      const level = 0;
      const info = file.getImageLevelInfo(level, 0, 0);
      const data = new Uint8Array(
        file.getImageTranscodedSizeInBytes(level, 0, 0, 13),
      );
      if (!file.transcodeImage(data, level, 0, 0, 13, 0, -1, -1)) return null;
      texture = { data, width: info.width, height: info.height };
    } finally {
      file.close();
      file.delete();
    }
    textures.set(source, texture);
    return texture;
  }
  const rtc = feature.RTC_CENTER || [0, 0, 0];
  const accessorValues = (id) => {
    const a = gltf.accessors[id],
      v = gltf.bufferViews[a.bufferView];
    const [read, n] = {
      5121: ["readUInt8", 1],
      5123: ["readUInt16LE", 2],
      5125: ["readUInt32LE", 4],
      5126: ["readFloatLE", 4],
    }[a.componentType];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type],
      start = (v.byteOffset || 0) + (a.byteOffset || 0),
      stride = v.byteStride || width * n;
    return Array.from({ length: a.count * width }, (_, i) =>
      binary[read](start + Math.floor(i / width) * stride + (i % width) * n),
    );
  };
  function visit(id, parent) {
    const node = gltf.nodes[id];
    const transform = parent.clone();
    if (node.matrix) transform.multiply(new Matrix4().fromArray(node.matrix));
    else if (node.translation || node.rotation || node.scale)
      transform.multiply(
        new Matrix4().compose(
          new Vector3().fromArray(node.translation || [0, 0, 0]),
          new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]),
          new Vector3().fromArray(node.scale || [1, 1, 1]),
        ),
      );
    if (node.mesh !== undefined)
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const texture = textureFor(primitive);
        if (!texture) continue;
        const ext = primitive.extensions?.KHR_draco_mesh_compression;
        let positions,
          uvs,
          ids,
          faces = [];
        if (ext) {
          const view = gltf.bufferViews[ext.bufferView],
            bytes = binary.subarray(
              view.byteOffset || 0,
              (view.byteOffset || 0) + view.byteLength,
            );
          const decoder = new draco.Decoder(),
            buffer = new draco.DecoderBuffer(),
            mesh = new draco.Mesh();
          buffer.Init(
            new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
            bytes.byteLength,
          );
          const status = decoder.DecodeBufferToMesh(buffer, mesh);
          if (!status.ok()) throw Error("Draco decode failed");
          const floats = (key) => {
            if (ext.attributes[key] === undefined) return null;
            const a = new draco.DracoFloat32Array();
            decoder.GetAttributeFloatForAllPoints(
              mesh,
              decoder.GetAttributeByUniqueId(mesh, ext.attributes[key]),
              a,
            );
            const values = Array.from({ length: a.size() }, (_, i) =>
              a.GetValue(i),
            );
            draco.destroy(a);
            return values;
          };
          positions = floats("POSITION");
          uvs = floats("TEXCOORD_0");
          ids = floats("_BATCHID");
          const f = new draco.DracoInt32Array();
          for (let i = 0; i < mesh.num_faces(); i++) {
            decoder.GetFaceFromMesh(mesh, i, f);
            faces.push([0, 1, 2].map((j) => f.GetValue(j)));
          }
          for (const v of [f, mesh, buffer, decoder]) draco.destroy(v);
        } else {
          positions = accessorValues(primitive.attributes.POSITION);
          uvs = accessorValues(primitive.attributes.TEXCOORD_0);
          ids = accessorValues(primitive.attributes._BATCHID);
          const ix = accessorValues(primitive.indices);
          for (let i = 0; i < ix.length; i += 3) faces.push(ix.slice(i, i + 3));
        }
        if (!uvs) continue;
        const points = ids.map((_, i) => {
          const v = new Vector3(
            ...positions.slice(i * 3, i * 3 + 3),
          ).applyMatrix4(transform);
          return [v.x + rtc[0], v.y + rtc[1], v.z + rtc[2]];
        });

        for(const f of faces){
          const id=batch.MODEL_NAME[Math.round(ids[f[0]])];
          if(!f.every(i=>batch.MODEL_NAME[Math.round(ids[i])]===id))continue;
          const verts=f.map(i=>geodetic(points[i]));
          const rgb=[0,0,0];
          for (const a of f){
            const xy=[texture.width,texture.height].map((size,j)=>Math.max(0,Math.min(size-1,Math.floor(size*f.reduce((t,i)=>t+uvs[i*2+j]*(i===a?.6:.2),0)))));
            for(let c=0;c<3;c++)rgb[c]+=texture.data[4*(xy[1]*texture.width+xy[0])+c]/3;
          }
          (all[id]??={tile,faces:[]}).faces.push([verts,rgb.map(Math.round)]);
        }
      }
    for (const child of node.children || []) visit(child, transform);
  }
  for (const node of gltf.scenes[gltf.scene || 0].nodes)
    visit(node, new Matrix4().makeRotationX(Math.PI / 2));
}
function geodetic([x, y, z]) {
  const a = 6378137,
    e2 = 6.6943799901413165e-3,
    p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - e2)),
    h = 0;
  for (let i = 0; i < 10; i++) {
    const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    h = p / Math.cos(lat) - n;
    lat = Math.atan2(z, p * (1 - (e2 * n) / (n + h)));
  }
  return [(Math.atan2(y, x) * 180) / Math.PI, (lat * 180) / Math.PI, h];
}

fs.writeFileSync(path.join(assets,'models.json'),JSON.stringify(all));console.log(Object.keys(all).length);
