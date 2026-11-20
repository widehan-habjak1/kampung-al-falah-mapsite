import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  footprintKey,
  uniqueBuildingFeatures,
  mapReferenceLinks,
} from "./locationAudit.js";
import { normalizeBuildingSurveys } from "./surveyModels.js";

test("footprints ignore ring start/direction but retain courtyard holes", () => {
  const ring = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
  ];
  const shape = { type: "Polygon", coordinates: [ring] };
  const reversed = {
    type: "Polygon",
    coordinates: [
      [
        [1, 1],
        [1, 0],
        [0, 0],
        [0, 1],
        [1, 1],
      ],
    ],
  };
  assert.equal(footprintKey(shape), footprintKey(reversed));
  assert.notEqual(
    footprintKey(shape),
    footprintKey({ ...shape, coordinates: [ring, ring] }),
  );
  const f = {
    geometry: shape,
    properties: { gisId: "a", registerId: "b", heightM: 8, floors: 2 },
  };
  assert.equal(
    uniqueBuildingFeatures([f, { ...f, geometry: reversed }]).length,
    1,
  );
  assert.equal(
    uniqueBuildingFeatures([
      f,
      { ...f, properties: { ...f.properties, registerId: "other" } },
    ]).length,
    2,
  );
  assert.equal(
    uniqueBuildingFeatures([
      f,
      { ...f, properties: { ...f.properties, heightM: 10 } },
    ]).length,
    2,
  );
});

test("source data retain all records; only the remaining exact registry duplicate are omitted from rendering", () => {
  const data = (name) =>
    JSON.parse(
      readFileSync(
        new URL(`../../public/data/${name}.geojson`, import.meta.url),
      ),
    );
  const surveys = normalizeBuildingSurveys(data("building-surveys"));
  const features = [
    ...surveys.map(({ geometry, ...properties }) => ({ geometry, properties })),
    ...data("building-outlines").features,
  ];
  const before = features.length;
  const rendered = uniqueBuildingFeatures(features);
  const kept = new Set(rendered.map((f) => f.properties.id));
  assert.equal(features.length, before);
  assert.equal(before - rendered.length, 1);
  assert.ok(!features.some((f) => f.properties.id === "11590-80022-524509"));
  assert.ok(!kept.has("11560-121905-514711"));
  assert.ok(!kept.has("11590-80022-524509"));
});

test("reference searches use Kakao first and encode the complete query", () => {
  const [kakao, naver] = mapReferenceLinks("서울 신길동 189-35 & 9");
  assert.equal(naver.provider, "Naver Map");
  assert.equal(
    decodeURIComponent(new URL(naver.url).pathname.split("/").at(-1)),
    "서울 신길동 189-35 & 9",
  );
  assert.equal(kakao.provider, "Kakao Map");
});
