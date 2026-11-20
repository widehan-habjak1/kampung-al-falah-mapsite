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
