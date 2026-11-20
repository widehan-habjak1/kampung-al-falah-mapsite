import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import layout from "./yeouidoParkLayout.json" with { type: "json" };
import { containsBuilding } from "./buildingStyle.js";
import { createDiorama, localProject } from "./diorama.js";
import {
  withYeouidoPark,
  createYeouidoPark,
  YEOUIDO_SPOT,
} from "./yeouidoPark.js";
const origin = [126.9147442, 37.5131264],
  bounds = [
    [126.895, 37.495],
    [126.944, 37.54],
  ];
const parks = JSON.parse(
  fs.readFileSync(new URL("../../public/data/map.json", import.meta.url)),
).parks;
test("Yeouido replaces the clipped fragment once, preserves other parks and uses its Kakao location", () => {
  const before = JSON.stringify(parks),
    items = withYeouidoPark(withYeouidoPark(parks));
  assert.equal(JSON.stringify(parks), before);
  assert.equal(items.filter((p) => p.id === "kakao-yeouido-park").length, 1);
  assert.equal(
    items.some((p) => p.id === 4459),
    false,
  );
  assert.equal(
    items.some((p) => p.id === 1524),
    true,
  );
  assert.ok(containsBuilding(layout.boundary.geometry, YEOUIDO_SPOT.coords));
  assert.equal(
    containsBuilding(layout.boundary.geometry, [126.910898, 37.515286]),
    false,
  );
});
test("plazas, ponds and all named facilities stay inside the Kakao-aligned park boundary", () => {
  assert.equal(layout.source.provider, "Kakao Map / Kakao Skyview");
  for (const area of layout.areas)
    for (const p of area.coordinates)
      assert.ok(containsBuilding(layout.boundary.geometry, p), area.id);
  for (const [id, p] of Object.entries(layout.landmarks))
    assert.ok(containsBuilding(layout.boundary.geometry, p.coordinates), id);
  const plaza = layout.areas.find((a) => a.id === "culture-plaza").coordinates;
  const pond = layout.areas.find((a) => a.id === "jidang-pond").coordinates;
  assert.ok(plaza[0][0] < pond[0][0] && plaza[0][1] < pond[0][1]);
});
test("Yeouido trees are not starved by earlier parks and never cover its open areas or paths", () => {
  const project = localProject(origin),
    d = createDiorama(origin, bounds),
    model = createYeouidoPark(project);
  d.setNature(withYeouidoPark(parks));
  assert.ok(d.root.userData.treeCount > 2300);
  assert.ok(d.root.userData.yeouidoTreeCount > 500);
  const trunks = d.nature.children.find(
    (o) => o.isInstancedMesh && o.geometry.type === "CylinderGeometry",
  );
  const matrix = new THREE.Matrix4(),
    position = new THREE.Vector3();
  const localBoundary = {
    type: "Polygon",
    coordinates: [
      layout.boundary.geometry.coordinates[0].map((c) => {
        const v = project(c);
        return [v.x, v.y];
      }),
    ],
  };
  let count = 0;
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    const point = new THREE.Vector2(position.x, -position.z);
    if (containsBuilding(localBoundary, [point.x, point.y])) {
      assert.ok(model.allowsTree(point));
      count++;
    }
  }
  assert.ok(count > 500);
  for (const area of layout.areas) {
    const p = project(area.coordinates[0]);
    assert.equal(model.allowsTree(p), false, area.id);
  }
  model.root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  d.dispose();
});
