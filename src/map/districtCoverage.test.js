import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DISTRICT_BOUNDARY, inDistrict } from "./districtCoverage.js";
import { createRoadRouter } from "./roadRoutes.js";
const read = (name) =>
  JSON.parse(
    fs.readFileSync(new URL(`../../public/data/${name}`, import.meta.url)),
  );
const origin = [126.9147442, 37.5131264];
test("the official district includes the mosque and rejects an adjacent point inside its bounding rectangle", () => {
  assert.equal(DISTRICT_BOUNDARY.metadata.sigunguCode, "11560");
  assert.ok(
    DISTRICT_BOUNDARY.metadata.areaKm2 > 24 &&
      DISTRICT_BOUNDARY.metadata.areaKm2 < 25,
  );
  assert.equal(inDistrict(origin), true);
  const [west, south, east, north] = DISTRICT_BOUNDARY.metadata.bbox;
  const neighbour = [126.94, 37.5];
  assert.ok(
    neighbour[0] > west &&
      neighbour[0] < east &&
      neighbour[1] > south &&
      neighbour[1] < north,
  );
  assert.equal(inDistrict(neighbour), false);
  assert.equal(inDistrict(null), false);
});
test("the visible road network stays inside the district, while routing can reach external homes", () => {
  const visible = read("korean-roads.geojson"),
    routing = read("korean-routing-roads.geojson");
  assert.equal(visible.metadata.complete, true);
  assert.equal(routing.metadata.complete, true);
  assert.ok(routing.features.length > visible.features.length);
  const route = createRoadRouter(routing.features, origin);
  const candidates = routing.features
    .flatMap((f) => f.geometry.coordinates)
    .filter((p) => !inDistrict(p));
  let externalRoute;
  for (const coords of candidates) {
    const path = route(coords);
    if (path?.length > 1 && !inDistrict(path.at(-1))) {
      externalRoute = path;
      break;
    }
  }
  assert.ok(externalRoute);
  assert.equal(inDistrict(externalRoute[0]), true);
  const source = read("district-coverage-audit.json");
  assert.equal(source.counts.renderedRoadSegments, visible.features.length);
});
