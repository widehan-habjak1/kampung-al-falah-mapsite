// Export the National Assembly main building from its official VWorld LoD4 tile.
// Retains original mesh, UVs, texture pixels and geodetic placement; no roof details added.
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
const index = JSON.parse(
  fs.readFileSync(path.join(cache, "assembly-tile-index.json")),
);
const targetUrl =
  "https://cdn.vworld.kr/TDServer/services/map4/TG9ENA/Seoul/Yeongdeungpo-gu/B_4_92_72.b3dm";
const targetId = "B001DS48234822_00";
const outputParts = [];
const assets = path.join(root, "public/data/assembly-lod4");
fs.mkdirSync(assets, { recursive: true });
for (const item of index.models.filter((item) => item.url === targetUrl)) {
  const hash = crypto.createHash("sha256").update(item.url).digest("hex");
  const filename = path.join(cache, hash + ".b3dm");
  if (!fs.existsSync(filename)) {
    continue;
  }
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
        const selected = faces.filter((face) =>
          face.every((i) => batch.MODEL_NAME[Math.round(ids[i])] === targetId),
        );
        if (!selected.length) continue;
        const used = [...new Set(selected.flat())],
          remap = new Map(used.map((i, j) => [i, j]));
        // Preserve source UV orientation; PNG rows use the KTX2 row order, flipY=false at runtime.
        const partIndex = outputParts.length;
        const textureName = `atlas-${partIndex}.png`;
        fs.writeFileSync(
          path.join(assets, textureName),
          encodePng(texture.width, texture.height, texture.data),
        );
        outputParts.push({
          tdId: batch.TD_ID?.[batch.MODEL_NAME.indexOf(targetId)] ?? null,
          positions: used.map((i) => points[i]),
          uv: used.flatMap((i) => uvs.slice(i * 2, i * 2 + 2)),
          indices: selected.flatMap((f) => f.map((i) => remap.get(i))),
          texture: `/data/assembly-lod4/${textureName}`,
          textureSize: [texture.width, texture.height],
        });
      }
    for (const child of node.children || []) visit(child, transform);
  }
  for (const node of gltf.scenes[gltf.scene || 0].nodes)
    visit(node, new Matrix4().makeRotationX(Math.PI / 2));
}
if (!outputParts.length) throw Error("Station native model not found");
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
for (const part of outputParts) part.positions = part.positions.map(geodetic);
const heights = outputParts.flatMap((p) => p.positions.map((v) => v[2]));
const base = Math.min(...heights),
  top = Math.max(...heights);
for (const part of outputParts)
  part.positions = part.positions.map((p) => [
    Number(p[0].toFixed(10)),
    Number(p[1].toFixed(10)),
    Number((p[2] - base).toFixed(4)),
  ]);
const record = {
  source: "VWorld native LoD4 mesh and embedded KTX2 facade texture",
  tileUrl: targetUrl,
  modelId: targetId,
  tdId: outputParts[0].tdId,
  baseEllipsoidM: base,
  heightM: top - base,
  verticalPlacement:
    "Common model minimum translated to map ground; no vertical scaling",
  parts: outputParts,
};
fs.writeFileSync(
  path.join(root, "src/map/assemblyLod4.json"),
  JSON.stringify(record) + "\n",
);
console.log(
  JSON.stringify({
    modelId: targetId,
    heightM: record.heightM,
    parts: outputParts.map((p) => ({
      vertices: p.positions.length,
      triangles: p.indices.length / 3,
      texture: p.textureSize,
    })),
  }),
);

function encodePng(width, height, rgba) {
  const crc = (data) => {
    let c = 0xffffffff;
    for (const b of data) {
      c ^= b;
      for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const name = Buffer.from(type),
      body = Buffer.concat([name, data]),
      length = Buffer.alloc(4),
      sum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++)
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(
      rows,
      y * (width * 4 + 1) + 1,
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
