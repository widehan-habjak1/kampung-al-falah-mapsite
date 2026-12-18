import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { instanceStreetscape, parseStreetscape } from "./singilStreetscape.js";

const bytes = fs.readFileSync(
  new URL("../../public/models/mosque/singil-streetscape.glb", import.meta.url),
);
const gltf = JSON.parse(
  bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
);
const layout = JSON.parse(
  fs.readFileSync(
    new URL("../../blender/references/singil/streetscape.json", import.meta.url),
  ),
);

test("streetscape GLB carries one prototype per kind and the full layout", () => {
  const kinds = gltf.nodes.map((n) => n.extras.streetKind).sort();
  assert.deepEqual(kinds, [
    "bush", "fence", "flowers", "mirror", "pole", "sign", "tree",
  ]);
  for (const n of gltf.nodes) {
    assert.equal(n.extras.laneId, undefined, "decorations are never buildings");
    assert.ok(!n.translation || Math.hypot(...n.translation) < 1e-6);
  }
  const placements = parseStreetscape(gltf.scenes[0].extras);
  assert.equal(placements.length, layout.length);
  placements.forEach((p, i) => {
    assert.equal(p.kind, layout[i].kind);
    assert.ok(Math.abs(p.x - layout[i].x) < 1e-6);
    assert.ok(Math.hypot(p.x, p.y) < 200, "stays inside the 200 m study area");
  });
  // Under 200 kB: furniture must stay cheap next to the 7 MB block asset.
  assert.ok(bytes.length < 200_000);
});

test("parseStreetscape ignores malformed rows instead of throwing", () => {
  assert.deepEqual(parseStreetscape(undefined), []);
  assert.deepEqual(
    parseStreetscape({
      streetKinds: ["tree"],
      streetscape: JSON.stringify([[0, 1, 2, 0], [5, 1, 1, 1], [0, "x", 1, 0]]),
    }),
    [{ kind: "tree", x: 1, y: 2, a: 0 }],
  );
});

test("instancing keeps ENU placement, yaw and click pass-through", () => {
  const proto = new THREE.Group();
  proto.userData.streetKind = "sign";
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial(),
  );
  plate.position.set(1, 2, 0); // 1 m along the street, 2 m up
  proto.add(plate);
  const group = instanceStreetscape(
    [proto],
    [{ kind: "sign", x: 10, y: 20, a: Math.PI / 2 }, { kind: "tree", x: 0, y: 0, a: 0 }],
  );
  assert.deepEqual(group.userData.counts, { sign: 1 });
  const [inst] = group.children;
  const m = new THREE.Matrix4();
  inst.getMatrixAt(0, m);
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  // North-facing street: local +X becomes north, i.e. three.js -Z.
  assert.ok(p.distanceTo(new THREE.Vector3(10, 2, -21)) < 1e-6);
  const hits = new THREE.Raycaster(
    new THREE.Vector3(10, 50, -21),
    new THREE.Vector3(0, -1, 0),
  ).intersectObject(group, true);
  assert.equal(hits.length, 0);
});

test("detail layers hide below the LOD zoom while buildings stay", async () => {
  const { applyDetailLevel, DETAIL_MIN_ZOOM } = await import("./singilStreetscape.js");
  const street = new THREE.Group();
  const paving = new THREE.Group(), furniture = new THREE.Group(), blocks = new THREE.Group();
  paving.userData.detail = furniture.userData.detail = true;
  blocks.userData.blockSet = true;
  const block = new THREE.Mesh();
  block.castShadow = true;
  blocks.add(block);
  street.add(paving, furniture, blocks);
  assert.equal(applyDetailLevel(street, DETAIL_MIN_ZOOM - 1), false);
  assert.deepEqual([paving.visible, furniture.visible, blocks.visible], [false, false, true]);
  assert.equal(block.castShadow, false);
  assert.equal(applyDetailLevel(street, 17), true);
  assert.deepEqual([paving.visible, furniture.visible, blocks.visible], [true, true, true]);
  assert.equal(block.castShadow, true);
  assert.equal(applyDetailLevel(undefined, 17), true);
});
