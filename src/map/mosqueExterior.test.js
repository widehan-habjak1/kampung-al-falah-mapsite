import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { createMosqueExterior, mosqueExteriorFrame } from "./mosqueExterior.js";
const origin = [126.9147442, 37.5131264];
const feature = JSON.parse(
  fs.readFileSync(
    new URL("../../public/data/building-assumptions.geojson", import.meta.url),
  ),
).features.find((f) => f.properties.role === "mosque");
function dispose(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) m.dispose();
  });
}
test("mosque preserves all GIS corners and its recessed street wing without changing source data", () => {
  const before = JSON.stringify(feature),
    frame = mosqueExteriorFrame(feature, origin),
    root = createMosqueExterior(feature, origin);
  root.updateMatrixWorld(true);
  const body = root.getObjectByName("mosque-footprint-volume"),
    positions = body.geometry.attributes.position;
  const corners = frame.points.map(([x, z]) => new THREE.Vector2(x, z));
  for (const corner of corners) {
    let found = false;
    for (let i = 0; i < positions.count; i++)
      if (
        Math.hypot(positions.getX(i) - corner.x, positions.getZ(i) - corner.y) <
        0.00001
      )
        found = true;
    assert.ok(found, "each official GIS corner must survive extrusion");
  }
  const main = root.getObjectByName("mosque-main-street-facade"),
    service = root.getObjectByName("mosque-service-facade");
  assert.ok(
    main.position.z - service.position.z > 0.8,
    "service wing must retain its ~1 m setback",
  );
  assert.ok(main.children.some((o) => o.name === "mosque-window"));
  assert.ok(service.children.some((o) => o.name === "mosque-door"));
  let count = 0;
  root.traverse((o) => {
    if (o.name === "mosque-window") count++;
  });
  assert.ok(count >= 14);
  const bounds = new THREE.Box3().setFromObject(root);
  assert.ok(bounds.max.y <= feature.properties.heightM + 0.03);
  assert.equal(JSON.stringify(feature), before);
  assert.equal(root.userData.assumedHeightM, 5);
  dispose(root);
});
test("street sign and windows face southwest and stay outside the GIS wall", () => {
  const root = createMosqueExterior(feature, origin);
  root.updateMatrixWorld(true);
  const facade = root.getObjectByName("mosque-main-street-facade");
  const outward = new THREE.Vector3(0, 0, 1).transformDirection(
    facade.matrixWorld,
  );
  assert.ok(
    outward.x < -0.5 && outward.z > 0.5,
    "facade must face the southwest lane, not the rear",
  );
  const body = root.getObjectByName("mosque-footprint-volume");
  for (const obj of facade.children.filter((o) =>
    ["mosque-window", "mosque-al-falah-sign"].includes(o.name),
  )) {
    const center = obj.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster(
      center.clone().addScaledVector(outward, 2),
      outward.clone().negate(),
    );
    const hits = ray.intersectObject(body);
    assert.ok(
      hits.length && hits[0].distance > 2.015,
      `${obj.name} must sit in front of the outer wall`,
    );
  }
  dispose(root);
});

test("mosque GLB and selection use the same georeferenced LoD4 shell", async () => {
  const { localProject } = await import("./diorama.js");
  const { createSpotLight } = await import("./spotLight.js");
  const { MOSQUE_HEIGHT } = await import("./mosqueBlender.js");
  const file = fs.readFileSync(
    new URL("../../public/models/mosque/al-falah.glb", import.meta.url),
  );
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  const end = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString("utf8", 20, end));
  assert.equal(gltf.scenes.length, 1);
  const shell = gltf.nodes.filter((n) =>
    n.name.startsWith("PKAF_Mosque_41920581"),
  );
  assert.equal(shell.length, 1);
  const light = createSpotLight(localProject(origin));
  light.select({
    ...feature,
    properties: {
      ...feature.properties,
      mosqueLod4: true,
      renderHeightM: MOSQUE_HEIGHT,
    },
  });
  const geometry = light.root.getObjectByName("spot-luminous-shell").geometry;
  geometry.computeBoundingBox();
  assert.equal(geometry.index.count, (64 + 10) * 3);
  assert.equal(gltf.nodes.filter((n) => n.name.startsWith("Annex")).length, 1);
  assert.equal(Number(geometry.boundingBox.max.y.toFixed(2)), 9.24);
  function meshPoints(node) {
    const points = [];
    for (const { attributes } of gltf.meshes[node.mesh].primitives) {
      const acc = gltf.accessors[attributes.POSITION];
      const view = gltf.bufferViews[acc.bufferView];
      const offset = end + 8 + (view.byteOffset || 0) + (acc.byteOffset || 0);
      for (let i = 0; i < acc.count; i++) {
        const at = offset + i * (view.byteStride || 12);
        points.push(
          new THREE.Vector3(...[0, 4, 8].map((j) => file.readFloatLE(at + j))),
        );
      }
    }
    return points;
  }
  const points = meshPoints(shell[0]);
  const entrance = meshPoints(
    gltf.nodes.find((n) => n.name.startsWith("Annex")),
  );
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count - 8; i++) {
    const corner = new THREE.Vector3().fromBufferAttribute(pos, i);
    assert.ok(points.some((p) => p.distanceTo(corner) < 0.002));
  }
  // Last eight vertices describe the annex base and roof respectively.
  for (let i = pos.count - 8; i < pos.count - 4; i++) {
    const corner = new THREE.Vector3().fromBufferAttribute(pos, i);
    assert.ok(
      entrance.some((p) => p.distanceTo(corner) < 0.002),
      "annex alignment",
    );
  }
  light.clear();
});

test("mosque entrance leaves the neighbouring shop and preserves fallback", async () => {
  const { remainingShopGeometry } = await import("./mosqueAnnex.js");
  const { default: annex } = await import("./mosqueAnnex.json", {
    with: { type: "json" },
  });
  const row = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  ).features.find((f) => f.properties.id === annex.sharedBuildingId);
  const original = structuredClone(row.geometry);
  const [ring] = remainingShopGeometry(row).coordinates;
  assert.deepEqual(row.geometry, original);
  assert.deepEqual(ring[0], ring.at(-1));
  assert.equal(ring.length, 5);
  const [, a, b] = annex.footprint;
  const distances = ring.map(
    ([x, y]) => (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0]),
  );
  assert.ok(Math.min(...distances) >= -1e-16 && Math.max(...distances) > 1e-9);
});

test("nested Blender entrance receives direct clicks only when visible and unobstructed", async () => {
  const { hitsMosque } = await import("./mosqueBlender.js");
  const parent = new THREE.Group(),
    model = new THREE.Group(),
    annex = new THREE.Group();
  const door = new THREE.Mesh(new THREE.BoxGeometry());
  parent.add(model);
  model.add(annex);
  annex.add(door);
  annex.position.x = 4;
  parent.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(4, 0, 6),
    new THREE.Vector3(0, 0, -1),
  );
  assert.equal(hitsMosque(ray, null), false);
  assert.equal(hitsMosque(ray, model), true);
  parent.visible = false;
  assert.equal(hitsMosque(ray, model), false);
  parent.visible = true;
  const shop = door.clone();
  shop.position.set(4, 0, 2);
  shop.updateMatrixWorld();
  assert.equal(hitsMosque(ray, model, [shop]), false);
  assert.equal(ray.far, Infinity);
  shop.visible = false;
  assert.equal(hitsMosque(ray, model, [shop]), true);
  ray.ray.origin.x = 7;
  assert.equal(hitsMosque(ray, model), false);
  dispose(parent);
});

test("Singil Lane replaces only its portion of the shared rows", async () => {
  const { laneFeature, westFeature, westRow } = await import("./singilLane.js");
  const { footprintAreaM2 } = await import("./buildingRenderPolicy.js");
  const { createSpotLight } = await import("./spotLight.js");
  const { localProject } = await import("./diorama.js");
  const records = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  ).features;
  const get = (id) => records.find((f) => f.properties.id === id);
  const row = get(westRow);
  const original = structuredClone(row);
  const rest = laneFeature(row);
  const fraction =
    footprintAreaM2(rest.geometry) / footprintAreaM2(row.geometry);
  assert.ok(fraction > 0.5 && fraction < 0.7);
  assert.deepEqual(original, row);
  assert.ok(!rest.properties.customModel);
  const east = laneFeature(get("11560-20869-509359"));
  assert.ok(east.properties.heightEstimated);
  assert.equal(east.properties.heightKind, "estimated-photo");
  assert.equal(east.properties.renderHeightM, 5.12);
  assert.equal(laneFeature(feature), feature);
  const light = createSpotLight(localProject(origin));
  for (const [view, count] of [
    [westFeature(row), 44],
    [laneFeature(get("11560-21976-507828")), 132],
  ]) {
    assert.equal(view.properties.customModel, true);
    assert.equal(view.properties.heightEstimated, false);
    light.select(view);
    const mesh = light.root.getObjectByName("spot-luminous-shell");
    assert.equal(mesh.geometry.index.count, count * 3);
    mesh.geometry.computeBoundingBox();
    assert.equal(
      +mesh.geometry.boundingBox.max.y.toFixed(2),
      view.properties.renderHeightM,
    );
    light.clear();
  }
});

test("Blender lane export includes exactly three buildings and street details", () => {
  const glb = fs.readFileSync(
    new URL("../../public/models/mosque/singil-lane.glb", import.meta.url),
  );
  assert.equal(glb.toString("ascii", 0, 4), "glTF");
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  assert.deepEqual(json.nodes.map((n) => n.extras.part).sort(), [
    "East",
    "Lane",
    "South",
    "West",
  ]);
  assert.ok(json.images.every((i) => i.bufferView != null && !i.uri));
  assert.ok(!json.cameras);
});

import { blockShell, blockView } from "./singilBlocks.js";

test("Singil GLB matches unique LoD4 footprints and elevations within 200 m", () => {
  const { buildings } = JSON.parse(
    fs.readFileSync(
      new URL("../../blender/references/singil/blocks.json", import.meta.url),
    ),
  );
  const file = fs.readFileSync(
    new URL("../../public/models/mosque/singil-blocks.glb", import.meta.url),
  );
  const gltf = JSON.parse(
    file.toString("utf8", 20, 20 + file.readUInt32LE(12)),
  );
  const ids = new Set();
  const excluded = new Set(["41920581", "41920990", "41920213", "41920798"]);
  for (const node of gltf.nodes) {
    const meta = node.extras;
    if (!meta?.laneId) continue;
    const src = buildings[meta.laneId];
    assert.equal(meta.modelId, src.model);
    assert.ok(!excluded.has(meta.modelId) && !ids.has(meta.laneId));
    ids.add(meta.laneId);
    assert.ok(src.iou >= 0.62 && meta.radiusM <= 200);
    const primitive = gltf.meshes[node.mesh].primitives[0];
    const positions = gltf.accessors[primitive.attributes.POSITION];
    assert.ok(Math.abs(positions.max[1] - src.height) < 0.01, meta.laneId);
    assert.ok(
      meta.shellTriangles * 3 <= gltf.accessors[primitive.indices].count,
    );
  }
  assert.equal(ids.size, Object.keys(buildings).length);
  assert.equal(ids.size, 424);
  assert.ok(gltf.images.every((image) => image.bufferView != null));
});

test("Singil keeps GIS fallback, protects existing landmarks and isolates the selected shell", () => {
  const view = { properties: { id: "test" } };
  const mesh = {
    geometry: new THREE.BoxGeometry(),
    userData: { heightM: 7, shellTriangles: 2 },
  };
  assert.equal(blockView(view), view);
  const active = blockView(view, mesh);
  assert.equal(active.properties.renderHeightM, 7);
  assert.equal(blockView(active, mesh), active);
  const glow = blockShell(mesh, new THREE.Vector3(10, 0, 5));
  assert.equal(glow.index.count, 6);
  assert.equal(mesh.geometry.index.count, 36);
  assert.equal(
    glow.attributes.position.getX(0) -
      mesh.geometry.attributes.position.getX(0),
    10,
  );
  glow.dispose();
  mesh.geometry.dispose();
});

test("Singil paving stays within 200 m below the blue routes and has no selectable building IDs", () => {
  const bytes = fs.readFileSync(
    new URL("../../public/models/mosque/singil-paving.glb", import.meta.url),
  );
  const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const colors = gltf.materials.map(m => JSON.stringify(m.pbrMetallicRoughness.baseColorFactor));
  assert.equal(new Set(colors).size, 8);
  const layers = new Set();
  const base = 28 + bytes.readUInt32LE(12);
  for (const node of gltf.nodes) {
    assert.equal(node.extras.laneId, undefined);
    layers.add(node.extras.paving);
    const primitive = gltf.meshes[node.mesh].primitives[0];
    const position = gltf.accessors[primitive.attributes.POSITION];
    const view = gltf.bufferViews[position.bufferView];
    for (let i = 0; i < position.count; i++) {
      const offset = base + (view.byteOffset || 0) + (position.byteOffset || 0)
        + i * (view.byteStride || 12);
      const x = bytes.readFloatLE(offset);
      const height = bytes.readFloatLE(offset + 4);
      const z = bytes.readFloatLE(offset + 8);
      assert.ok(height > -0.1 && height < 0.1);
      assert.ok(Math.hypot(x, z) <= 200);
    }
  }
  for (const name of ["asphalt", "apron", "gutter", "curb", "iron"]) {
    assert.ok(layers.has(name));
  }
});
