import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBuildingSurveys, createSurveyMesh } from "./surveyModels.js";
const origin = [126.91, 37.51];
function fixture(heightM = 6) {
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          id: "test-building",
          address: "서울특별시 영등포구 예시로 1",
          heightM,
          footprintSource: {
            kind: "field-survey",
            reference: "Synthetic test fixture — not a real survey",
          },
          heightSource: {
            kind: "field-survey",
            reference: "Synthetic test fixture — not a real survey",
          },
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [126.91, 37.51],
              [126.9101, 37.51],
              [126.9101, 37.5101],
              [126.91, 37.5101],
              [126.91, 37.51],
            ],
          ],
        },
      },
    ],
  };
}
test("extrusion uses supplied height, not an assumed floor multiplier", () => {
  const [record] = normalizeBuildingSurveys(fixture(6.75));
  const mesh = createSurveyMesh(record, origin);
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  assert.ok(Math.abs(b.max.y - b.min.y - 6.75) < 1e-5);
  assert.ok(Math.abs(b.min.x) < 0.001);
  assert.ok(b.max.x > 8 && b.max.x < 10);
  assert.ok(b.min.z < -11 && b.min.z > -12);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
test("missing or zero height and undocumented geometry cannot become measured models", () => {
  assert.throws(() => normalizeBuildingSurveys(fixture(0)), /positive height/);
  const f = fixture();
  delete f.features[0].properties.footprintSource;
  assert.throws(() => normalizeBuildingSurveys(f), /evidence/);
  const open = fixture();
  open.features[0].geometry.coordinates[0].pop();
  assert.throws(() => normalizeBuildingSurveys(open), /Closed Polygon/);
});
test("source CRS is not silently interpreted as longitude and latitude", () => {
  const f = fixture();
  f.crs = { type: "name", properties: { name: "EPSG:5186" } };
  assert.throws(() => normalizeBuildingSurveys(f), /4326/);
});

test("official attributes and their sources survive normalization for building cards", () => {
  const data = fixture(12);
  Object.assign(data.features[0].properties, {
    buildingAreaM2: 120.5,
    grossFloorAreaM2: 482,
    siteAreaM2: 200,
    floors: 4,
    undergroundFloors: 1,
    structureName: "철근콘크리트구조",
    apiId: "LT_C_BLDGINFO.example",
    apiFetchedAt: "2026-10-23T00:00:00Z",
    registerSource: "국토교통부 건축HUB / getBrTitleInfo / heit",
    registerCheckedAt: "2026-10-24T00:00:00Z",
    registerHeightStatus: "positive",
    buildingRegisterPk: "synthetic-pk",
  });
  const [record] = normalizeBuildingSurveys(data);
  assert.equal(record.buildingAreaM2, 120.5);
  assert.equal(record.grossFloorAreaM2, 482);
  assert.equal(record.siteAreaM2, 200);
  assert.equal(record.undergroundFloors, 1);
  assert.equal(record.apiId, "LT_C_BLDGINFO.example");
  assert.equal(record.heightM, 12);
  assert.equal(record.buildingRegisterPk, "synthetic-pk");
  assert.equal(record.registerHeightStatus, "positive");
  assert.equal(record.registerCheckedAt, "2026-10-24T00:00:00Z");
});
