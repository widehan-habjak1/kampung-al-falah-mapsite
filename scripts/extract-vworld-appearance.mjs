// Offline appearance observations from cached official VWorld LoD4 texture UVs.
// Outputs sampled colours, not redistributed imagery or an exact facade reconstruction.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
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
  fs.readFileSync(path.join(cache, "lod4-tile-index.json")),
);
const output = path.join(cache, "lod4-appearance-observations.jsonl");
const results = [];
let tileCount = 0,
  skipped = 0;
function palette(samples) {
  const bins = new Map();
  for (const [r, g, b, w] of samples) {
    const key = [r, g, b].map((v) => Math.min(7, Math.floor(v / 32))).join(",");
    let bin = bins.get(key);
    if (!bin) {
      bin = [0, 0, 0, 0];
      bins.set(key, bin);
    }
    bin[0] += r * w;
    bin[1] += g * w;
    bin[2] += b * w;
    bin[3] += w;
  }
  const sorted = [...bins.values()].sort((a, b) => b[3] - a[3]);
  if (!sorted.length) return null;
  const total = sorted.reduce((s, v) => s + v[3], 0),
    best = sorted[0];
  return {
    hex:
      "#" +
      best
        .slice(0, 3)
        .map((v) =>
          Math.round(v / best[3])
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
    support: Number((best[3] / total).toFixed(3)),
    sampleArea: Number(total.toFixed(2)),
  };
}
const limit = process.argv.includes("--sample") ? 1 : Infinity;
for (const item of index.models) {
  const hash = crypto.createHash("sha256").update(item.url).digest("hex");
  const filename = path.join(cache, hash + ".b3dm");
  if (!fs.existsSync(filename)) {
    skipped++;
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
      let level = 0;
      while (
        level + 1 < file.getLevels() &&
        Math.max(file.getWidth(), file.getHeight()) / 2 ** level > 512
      )
        level++;
      const info = file.getImageLevelInfo(level, 0, 0);
      const data = new Uint8Array(
        file.getImageTranscodedSizeInBytes(level, 0, 0, 13),
      );
      if (!file.transcodeImage(data, level, 0, 0, 13, 0, -1, -1)) return null;
      texture = { data, width: info.width, height: info.height };
      if (
        limit === 1 &&
        !fs.existsSync(path.join(cache, "sample-atlas.rgba"))
      ) {
        fs.writeFileSync(path.join(cache, "sample-atlas.rgba"), data);
        fs.writeFileSync(
          path.join(cache, "sample-atlas.json"),
          JSON.stringify({ width: info.width, height: info.height }),
        );
      }
    } finally {
      file.close();
      file.delete();
    }
    textures.set(source, texture);
    return texture;
  }
  const rtc = feature.RTC_CENTER || [0, 0, 0],
    up = new Vector3(...rtc).normalize();
  const perBatch = new Map();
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
        const points = ids.map((_, i) =>
          new Vector3(...positions.slice(i * 3, i * 3 + 3)).applyMatrix4(
            transform,
          ),
        );
        for (const face of faces) {
          const id = Math.round(ids[face[0]]);
          if (!face.every((i) => Math.round(ids[i]) === id)) continue;
          if (!perBatch.has(id))
            perBatch.set(id, {
              wall: [],
              roof: [],
              min: Infinity,
              max: -Infinity,
              roofCandidates: [],
            });
          const p = perBatch.get(id),
            v = face.map((i) => points[i]);
          for (const q of v) {
            const h = q.dot(up);
            p.min = Math.min(p.min, h);
            p.max = Math.max(p.max, h);
          }
          const normal = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
          const area = normal.length() / 2;
          if (area < 0.03) continue;
          const slope = Math.abs(normal.normalize().dot(up));
          const side = slope < 0.35 ? "wall" : slope > 0.75 ? "roof" : null;
          if (!side) continue;
          const samples = [];
          for (const weights of [
            [1 / 3, 1 / 3, 1 / 3],
            [0.6, 0.2, 0.2],
            [0.2, 0.6, 0.2],
            [0.2, 0.2, 0.6],
          ]) {
            let u = 0,
              vv = 0;
            for (let k = 0; k < 3; k++) {
              u += uvs[face[k] * 2] * weights[k];
              vv += uvs[face[k] * 2 + 1] * weights[k];
            }
            const x = Math.max(
                0,
                Math.min(texture.width - 1, Math.floor(u * texture.width)),
              ),
              y = Math.max(
                0,
                Math.min(texture.height - 1, Math.floor(vv * texture.height)),
              );
            const offset = (y * texture.width + x) * 4;
            if (texture.data[offset + 3] < 128) continue;
            const rgb = [...texture.data.subarray(offset, offset + 3)];
            const light = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
            if (light < 30 || light > 247) continue;
            samples.push([...rgb, area / 4]);
          }
          if (side === "roof")
            p.roofCandidates.push({
              height: v.reduce((s, q) => s + q.dot(up), 0) / 3,
              samples,
            });
          else p.wall.push(...samples);
        }
      }
    for (const child of node.children || []) visit(child, transform);
  }
  for (const node of gltf.scenes[gltf.scene || 0].nodes)
    visit(node, new Matrix4().makeRotationX(Math.PI / 2));
  for (const [id, p] of perBatch) {
    for (const q of p.roofCandidates)
      if (q.height > p.min + (p.max - p.min) * 0.65) p.roof.push(...q.samples);
    const wall = palette(p.wall),
      roof = palette(p.roof);
    if (!wall || wall.sampleArea < 5) continue;
    const prop = Object.fromEntries(
      Object.entries(batch).map(([k, v]) => [
        k,
        Array.isArray(v) ? v[id] : null,
      ]),
    );
    results.push({
      tileUrl: item.url,
      modelId: prop.MODEL_ID || prop.MODEL_NAME,
      wall,
      roof,
    });
  }
  tileCount++;
  if (tileCount % 100 === 0)
    console.log(`Sampled ${tileCount} tiles; ${results.length} models`);
  if (tileCount >= limit) break;
}
fs.writeFileSync(
  output + (limit === 1 ? ".sample" : ""),
  results.map((v) => JSON.stringify(v)).join("\n") + "\n",
);
console.log(JSON.stringify({ tileCount, models: results.length, skipped }));
