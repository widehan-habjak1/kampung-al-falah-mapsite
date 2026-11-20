import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createSpotLight } from "./spotLight.js";
const feature = (id) => ({
  properties: { id, renderHeightM: 12 },
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [8, 0],
        [8, 5],
        [0, 5],
        [0, 0],
      ],
    ],
  },
});
test("an unknown-height selection stays on the ground instead of inventing a 6 m shell", () => {
  const light = createSpotLight(([x, y]) => new THREE.Vector2(x, y));
  const f = feature("unknown");
  f.properties.renderHeightM = null;
  f.properties.heightM = 0;
  light.select(f);
  const shell = light.root.getObjectByName("spot-luminous-shell");
  shell.geometry.computeBoundingBox();
  assert.ok(shell.geometry.boundingBox.max.y < 0.2);
  light.clear();
});
test("selected model gets one light shell; switching, replaying and closing leave no stale effects", () => {
  const light = createSpotLight(([x, y]) => new THREE.Vector2(x, y));
  const a = feature("a"),
    before = JSON.stringify(a);
  light.select(a, { sparkle: true });
  const count = light.root.children.length;
  assert.equal(light.root.userData.selectedId, "a");
  assert.ok(light.root.getObjectByName("spot-luminous-shell"));
  assert.equal(light.root.getObjectByName("spot-model-sparkles").visible, true);
  light.select(a, { sparkle: true });
  assert.equal(light.root.children.length, count);
  light.select(feature("b"), { sparkle: true });
  assert.equal(light.root.userData.selectedId, "b");
  assert.equal(light.root.children.length, count);
  light.tick(performance.now() + 2000);
  assert.equal(
    light.root.getObjectByName("spot-model-sparkles").visible,
    false,
  );
  assert.equal(JSON.stringify(a), before);
  light.select(null);
  assert.equal(light.root.children.length, 0);
  assert.equal(light.root.userData.selectedId, undefined);
});
test("reduced motion keeps the building highlight and suppresses particles", () => {
  const light = createSpotLight(([x, y]) => new THREE.Vector2(x, y));
  light.select(feature("a"), { sparkle: true, reduced: true });
  assert.ok(light.root.getObjectByName("spot-luminous-shell"));
  assert.equal(
    light.root.getObjectByName("spot-model-sparkles").visible,
    false,
  );
  assert.equal(light.tick(performance.now()), false);
  light.clear();
});
