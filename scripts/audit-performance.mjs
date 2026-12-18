// Fase 7A: repeatable static performance audit. Run after `npm run build`:
//   node scripts/audit-performance.mjs [--json]
// Reports GLB size, triangles, primitives (≈ draw calls before instancing), textures,
// the built JS/CSS chunks and the GIS data fetched at start-up. No network access.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.cwd();
const kb = (n) => Math.round(n / 1024);
const gz = (file) => zlib.gzipSync(fs.readFileSync(file)).length;

function glbStats(file) {
  const b = fs.readFileSync(file);
  const json = JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
  let triangles = 0, primitives = 0;
  const meshUse = new Map();
  for (const n of json.nodes || [])
    if (n.mesh !== undefined) meshUse.set(n.mesh, (meshUse.get(n.mesh) || 0) + 1);
  for (const [mesh, uses] of meshUse)
    for (const p of json.meshes[mesh].primitives) {
      primitives += uses;
      const count = p.indices !== undefined
        ? json.accessors[p.indices].count
        : json.accessors[p.attributes.POSITION].count;
      triangles += (uses * count) / 3;
    }
  return {
    file: path.relative(root, file),
    kB: kb(b.length),
    gzipKB: kb(gz(file)),
    nodes: (json.nodes || []).length,
    primitives,
    triangles: Math.round(triangles),
    materials: (json.materials || []).length,
    textures: (json.images || []).length,
  };
}

const models = fs
  .readdirSync(path.join(root, "public/models/mosque"))
  .filter((f) => f.endsWith(".glb"))
  .map((f) => glbStats(path.join(root, "public/models/mosque", f)));

const startupData = [
  "building-outlines.geojson",
  "building-surveys.geojson",
  "korean-routing-roads.geojson",
  "korean-roads.geojson",
  "facade-native-observations.json",
].map((f) => {
  const file = path.join(root, "public/data", f);
  return fs.existsSync(file)
    ? { file: `public/data/${f}`, kB: kb(fs.statSync(file).size), gzipKB: kb(gz(file)) }
    : { file: `public/data/${f}`, missing: true };
});

const dist = path.join(root, "dist/assets");
const bundle = fs.existsSync(dist)
  ? fs.readdirSync(dist)
      .filter((f) => /\.(js|css)$/.test(f))
      .map((f) => ({ file: f, kB: kb(fs.statSync(path.join(dist, f)).size), gzipKB: kb(gz(path.join(dist, f))) }))
      .sort((a, b) => b.kB - a.kB)
  : [];

const report = {
  models,
  totals: {
    modelKB: models.reduce((t, m) => t + m.kB, 0),
    modelGzipKB: models.reduce((t, m) => t + m.gzipKB, 0),
    triangles: models.reduce((t, m) => t + m.triangles, 0),
    primitives: models.reduce((t, m) => t + m.primitives, 0),
    startupDataGzipKB: startupData.reduce((t, d) => t + (d.gzipKB || 0), 0),
    bundleGzipKB: bundle.reduce((t, d) => t + d.gzipKB, 0),
  },
  startupData,
  bundle,
};

if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  console.table(models);
  console.table(startupData);
  console.table(bundle);
  console.log(report.totals);
}
