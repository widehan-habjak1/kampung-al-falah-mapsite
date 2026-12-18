import test from "node:test";
import assert from "node:assert/strict";
import { buildingDiscs, clearViewBearing } from "./viewBearing.js";

const origin = [126.9, 37.5];
const box = (id, x, y, size, h) => {
  const kx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
  const lng = (m) => origin[0] + m / kx,
    lat = (m) => origin[1] + m / 110540;
  return {
    properties: { id, renderHeightM: h },
    geometry: {
      type: "Polygon",
      coordinates: [[
        [lng(x - size), lat(y - size)], [lng(x + size), lat(y - size)],
        [lng(x + size), lat(y + size)], [lng(x - size), lat(y + size)],
        [lng(x - size), lat(y - size)],
      ]],
    },
  };
};
const angle = (b) => ((b % 360) + 360) % 360;

test("the camera avoids looking through a tall neighbour", () => {
  // A 40 m tower 25 m south of a 10 m target; north side is open.
  const index = buildingDiscs([box("target", 0, 0, 6, 10), box("tower", 0, -25, 10, 40)], origin);
  for (const r of [0, 0.3, 0.6, 0.99]) {
    const b = angle(clearViewBearing(index, { center: origin, targetId: "target", targetHeight: 10, radius: 6 }, { random: () => r }));
    // Heading 0 puts the camera south, behind the tower.
    assert.ok(b >= 50 && b <= 310, `bearing ${b}`);
  }
});

test("the chosen heading never needs more than half a turn", () => {
  const index = buildingDiscs([box("target", 0, 0, 6, 10)], origin);
  for (const current of [-400, -90, 0, 170, 720]) {
    const b = clearViewBearing(index, { center: origin, targetId: "target" }, { current, random: () => 0.5 });
    assert.ok(Math.abs(b - current) <= 180);
  }
});

test("repeat clicks prefer a different heading when several are clear", () => {
  const index = buildingDiscs([box("target", 0, 0, 6, 10)], origin);
  const first = clearViewBearing(index, { center: origin, targetId: "target" }, { random: () => 0 });
  const second = clearViewBearing(index, { center: origin, targetId: "target" }, { random: () => 0, previous: first });
  assert.notEqual(angle(first), angle(second));
});
