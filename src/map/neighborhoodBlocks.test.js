import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { mergeBlockSets, keepBlenderBlock } from "./singilBlocks.js";

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const glbJson = (p) => {
  const b = fs.readFileSync(new URL(p, import.meta.url));
  return JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
};
const singil = read("../../blender/references/singil/blocks.json");
const daesin = read("../../blender/references/daesin/blocks.json");
const origin = read("./mosqueLod4.json").origin;

test("Daesin blocks never duplicate Singil blocks or landmark footprints", () => {
  const ids = Object.keys(daesin.buildings);
  assert.ok(ids.length >= 80);
  for (const id of ids) assert.ok(!(id in singil.buildings), id);
  const landmarks = read("../../public/data/building-assumptions.geojson")
    .features.map((f) => f.properties.id);
  for (const id of landmarks) assert.ok(!(id in daesin.buildings));
});

test("Daesin GLB matches its blocks.json one mesh per LoD4 footprint", () => {
  const gltf = glbJson("../../public/models/mosque/daesin-blocks.glb");
  const nodes = gltf.nodes.filter((n) => n.extras?.laneId);
  assert.equal(nodes.length, Object.keys(daesin.buildings).length);
  for (const n of nodes) {
    const m = daesin.buildings[n.extras.laneId];
    assert.equal(n.extras.modelId, m.model);
    assert.equal(n.extras.heightM, m.height);
    assert.ok(n.extras.shellTriangles === m.faces.length);
  }
});

test("Daesin Market spot is anchored to its matched LoD4 footprint", () => {
  // data.js imports JSON without attributes (Vite only), so read the entry as text.
  const src = fs.readFileSync(new URL("../data.js", import.meta.url), "utf8");
  const entry = src.slice(src.indexOf('id: "daesin-market"'));
  const spot = {
    surveyId: entry.match(/surveyId: "([^"]+)"/)[1],
    coords: JSON.parse(entry.match(/coords: (\[[^\]]+\])/)[1]),
  };
  const block = daesin.buildings[spot.surveyId];
  assert.ok(block, "market footprint has a Blender block");
  assert.equal(block.model, "53190001");
  assert.ok(block.iou >= 0.9);
  // Within 110 m of the market: ENU distance from the market pin.
  const k = 6378137 * Math.cos((origin[1] * Math.PI) / 180);
  const rad = (d) => (d * Math.PI) / 180;
  const px = k * rad(spot.coords[0] - origin[0]);
  const py = k * Math.log(
    Math.tan(Math.PI / 4 + rad(spot.coords[1]) / 2) /
      Math.tan(Math.PI / 4 + rad(origin[1]) / 2),
  );
  for (const m of Object.values(daesin.buildings)) {
    // Footprint centroids are within 110 m; any vertex within 110 m + 50 m extent.
    for (const [[[x, y]]] of m.faces) assert.ok(Math.hypot(x - px, y - py) < 160);
  }
});

test("mergeBlockSets tolerates a failed set and keeps the first mesh per ID", () => {
  const a = new THREE.Mesh(), b = new THREE.Mesh(), c = new THREE.Mesh();
  const lit = [];
  const set = (pairs) => {
    const scene = new THREE.Group();
    scene.userData.setDaylight = (d) => lit.push(d);
    return { scene, buildings: new Map(pairs) };
  };
  const merged = mergeBlockSets([set([["x", a]]), undefined, set([["x", b], ["y", c]])]);
  assert.equal(merged.scenes.length, 2);
  assert.equal(merged.buildings.get("x"), a);
  assert.equal(merged.buildings.get("y"), c);
  merged.setDaylight(0.3);
  assert.deepEqual(lit, [0.3, 0.3]);
  assert.equal(mergeBlockSets([undefined, undefined]), null);
});

test("Blender masonry is kept for houses and shops, not towers or long blocks", () => {
  assert.equal(keepBlenderBlock(9, 12), true);
  assert.equal(keepBlenderBlock(16, 25), true);
  assert.equal(keepBlenderBlock(45, 20), false); // tower: windowed GIS facade
  assert.equal(keepBlenderBlock(14, 60), false); // long school/annex block
});
