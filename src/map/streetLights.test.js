import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  layoutStreetLights,
  streetLightBlocker,
  createStreetLights,
} from "./streetLights.js";
const project = ([x, y]) => new THREE.Vector2(x, y);
const bounds = [
  [0, -25],
  [150, 25],
];
const road = (
  properties = {},
  coordinates = [
    [0, 0],
    [60, 0],
    [150, 0],
  ],
) => ({
  properties: { class: "residential", ...properties },
  geometry: { type: "LineString", coordinates },
});
test("poles follow roadside spacing across vertices and stay inside coverage", () => {
  const lamps = layoutStreetLights([road()], project, bounds);
  assert.deepEqual(
    lamps.map((p) => p.x),
    [15, 45, 75, 105, 135],
  );
  assert.ok(lamps.every((p) => Math.abs(p.y) === 3.3 && p.dy * p.y < 0));
  assert.ok(
    layoutStreetLights(
      [
        road({}, [
          [-300, 0],
          [300, 0],
        ]),
      ],
      project,
      bounds,
    ).every((p) => p.x >= 0 && p.x <= 150),
  );
});
test("junction duplicates, tunnels, bridges, private roads and railways get no extra poles", () => {
  const once = layoutStreetLights([road()], project, bounds);
  assert.equal(
    layoutStreetLights([road(), road()], project, bounds).length,
    once.length,
  );
  for (const props of [
    { brunnel: "tunnel" },
    { brunnel: "bridge" },
    { layer: 1 },
    { access: "private" },
    { class: "rail" },
  ])
    assert.equal(layoutStreetLights([road(props)], project, bounds).length, 0);
});
test("footprint index rejects poles inside buildings and respects courtyard holes", () => {
  const blocked = streetLightBlocker(
    [
      {
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [0, -20],
              [100, -20],
              [100, 20],
              [0, 20],
              [0, -20],
            ],
            [
              [40, -10],
              [60, -10],
              [60, 10],
              [40, 10],
              [40, -10],
            ],
          ],
        },
      },
    ],
    project,
  );
  assert.equal(blocked(15, 3), true);
  assert.equal(blocked(45, 3), false);
  assert.deepEqual(
    layoutStreetLights([road()], project, bounds, blocked).map((p) => p.x),
    [45, 105, 135],
  );
});
test("night changes shared emissive/glow state without allocating per-lamp lights", () => {
  const lamps = createStreetLights(
    layoutStreetLights([road()], project, bounds),
  );
  assert.equal(lamps.root.children.length, 5);
  assert.ok(lamps.root.children.every((o) => o.isInstancedMesh && !o.isLight));
  const bulb = lamps.root.children[3],
    pools = lamps.root.children[4];
  lamps.setNight(1);
  assert.equal(bulb.material.emissiveIntensity, 4);
  assert.equal(pools.visible, true);
  lamps.setNight(0);
  assert.equal(bulb.material.emissiveIntensity, 0);
  assert.equal(pools.visible, false);
  lamps.root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
});
