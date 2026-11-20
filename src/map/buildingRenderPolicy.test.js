import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildingRenderDecision,
  footprintAreaM2,
  vworldBasemap,
} from "./buildingRenderPolicy.js";
const data = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../public/data/${name}`, import.meta.url)),
  );
const box = (metres) => ({
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [metres / 111319.49, 0],
      [metres / 111319.49, metres / 111319.49],
      [0, metres / 111319.49],
      [0, 0],
    ],
  ],
});
const feature = (metres, p = {}) => ({
  geometry: box(metres),
  properties: {
    attributeSource: "VWorld GIS건물통합정보",
    heightM: 0,
    floors: 2,
    ...p,
  },
});

test("unsupported footprints cannot become volumes even with a protected spot", () => {
  const f = feature(10, { attributeSource: "OpenStreetMap", heightM: 12 });
  assert.equal(
    buildingRenderDecision(f, { protectedBuilding: true }).visible,
    false,
  );
  assert.equal(
    buildingRenderDecision(feature(10, { attributeSource: "" })).visible,
    false,
  );
});
test("defer small structures; missing heights receive display estimates", () => {
  assert.equal(buildingRenderDecision(feature(3)).visible, false);
  assert.equal(
    buildingRenderDecision(feature(20, { floors: 0 })).reason,
    "estimated-display-height",
  );
  assert.equal(buildingRenderDecision(feature(20)).visible, true);
  assert.equal(
    buildingRenderDecision(feature(20, { floors: 0, heightM: 12 })).visible,
    true,
  );
  assert.equal(
    buildingRenderDecision(feature(3), { protectedBuilding: true }).visible,
    true,
  );
});
test("footprint area subtracts courtyards and sums detached components", () => {
  const g = {
    type: "MultiPolygon",
    coordinates: [
      [box(10).coordinates[0], box(8).coordinates[0]],
      box(5).coordinates,
    ],
  };
  assert.ok(Math.abs(footprintAreaM2(g) - 61) < 0.01);
});
test("real registry records remain untouched; park and road replacements have independent provenance", () => {
  const raw = data("building-outlines.geojson");
  const original = JSON.stringify(raw);
  const waiting = raw.features.filter(
    (f) => !buildingRenderDecision(f).visible,
  );
  assert.ok(waiting.length > 0);
  assert.ok(waiting.every((f) => footprintAreaM2(f.geometry) < 30));
  assert.equal(JSON.stringify(raw), original);
  const context = data("korean-context.json");
  assert.equal(context.metadata.noOsm, true);
  assert.equal(context.buildings, undefined);
  const roads = data("korean-roads.geojson");
  assert.equal(roads.metadata.complete, true);
  assert.ok(roads.metadata.sourceCount > 8000);
  assert.equal(roads.metadata.boundary, "yeongdeungpo-boundary.geojson");
  assert.ok(
    roads.features.every(
      (f) =>
        f.properties.source === "VWorld LT_L_SPRD" &&
        f.geometry.type === "LineString",
    ),
  );
  assert.equal(vworldBasemap(""), null);
  assert.ok(
    vworldBasemap("example").tiles[0].startsWith("https://api.vworld.kr/"),
  );
});
