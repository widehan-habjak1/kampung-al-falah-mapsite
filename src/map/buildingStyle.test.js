import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  buildingAppearance,
  BUILDING_COLORS,
  containsBuilding,
} from "./buildingStyle.js";
test("building uses and resident overrides have fixed theme colours", () => {
  assert.equal(
    buildingAppearance({ mainUseCode: "01000" }).categoryColor,
    BUILDING_COLORS.home,
  );
  assert.equal(
    buildingAppearance({ mainUseCode: "02000", name: "삼성래미안아파트" })
      .categoryColor,
    "#67bed9",
  );
  assert.equal(
    buildingAppearance(
      { mainUseCode: "02000", name: "삼성래미안아파트" },
      { category: "home" },
    ).categoryColor,
    "#67bed9",
  );
  assert.equal(
    buildingAppearance({ mainUseCode: "02000", name: "태성빌라" })
      .categoryColor,
    BUILDING_COLORS.home,
  );
  assert.equal(
    buildingAppearance({ mainUseCode: "10000" }).categoryColor,
    BUILDING_COLORS.school,
  );
  assert.equal(
    buildingAppearance({ mainUseCode: "03000" }).categoryColor,
    BUILDING_COLORS.facility,
  );
  assert.equal(
    buildingAppearance({ mainUseCode: "03000" }, { category: "home" })
      .categoryColor,
    BUILDING_COLORS.home,
  );
});
test("official heights remain exact; missing heights get explicit display estimates", () => {
  assert.equal(
    buildingAppearance({ heightM: 7.85, floors: 3 }).renderHeightM,
    7.85,
  );
  const raw = { heightM: 0, floors: 4 };
  const style = buildingAppearance(raw);
  assert.equal(style.renderHeightM, 12.4);
  assert.equal(style.heightEstimated, true);
  assert.equal(raw.heightM, 0);
  assert.equal(style.heightKind, "estimated-floors");
  assert.equal(
    buildingAppearance({ heightM: 0 }).heightKind,
    "estimated-typology",
  );
  assert.equal(
    buildingAppearance({ heightM: 0 }, { assumedHeight: 10 }).heightKind,
    "estimated-typology",
  );
});
test("every official footprint gets a volume without overwriting measured heights", () => {
  let count = 0,
    estimated = 0,
    measured = 0;
  for (const name of ["building-surveys", "building-outlines"]) {
    const data = JSON.parse(
      fs.readFileSync(
        new URL(`../../public/data/${name}.geojson`, import.meta.url),
      ),
    );
    for (const feature of data.features) {
      const style = buildingAppearance(feature.properties);
      count++;
      assert.ok(
        style.renderHeightM > 0 && style.renderHeightM <= 500,
        feature.properties.id,
      );
      estimated += Number(style.heightEstimated);
      measured += Number(!style.heightEstimated);
      if (style.heightEstimated) assert.ok(!(feature.properties.heightM > 0));
    }
  }
  const report = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-enrichment.json", import.meta.url),
    ),
  );
  assert.equal(count, report.counts.totalBuildings);
  assert.equal(
    measured,
    report.counts.officialPositiveHeight +
      (report.counts.nativeModelHeightOnly || 0),
  );
  assert.equal(measured + estimated, count);
  assert.equal(
    estimated,
    count -
      report.counts.officialPositiveHeight -
      report.counts.nativeModelHeightOnly,
  );
  assert.ok(count > 19701);
});
test("native VWorld height fills a missing register height, with separate provenance", () => {
  const model = {
    modelHeightM: 13.25,
    modelHeightSource: {
      kind: "vworld-3d-model",
      reference: "VWorld LoD1 BLDH_HT",
      matchIoU: 0.95,
    },
  };
  assert.equal(
    buildingAppearance({ heightM: 0, ...model }).renderHeightM,
    13.25,
  );
  assert.equal(
    buildingAppearance({ heightM: 0, ...model }).heightKind,
    "vworld-3d-model",
  );
  assert.equal(buildingAppearance({ heightM: 9, ...model }).renderHeightM, 9);
  assert.equal(
    buildingAppearance({ heightM: 0, modelHeightM: 13.25 }).heightKind,
    "estimated-typology",
  );
  assert.equal(
    buildingAppearance({ ...model, modelHeightM: 700 }).heightKind,
    "estimated-typology",
  );
  assert.equal(
    buildingAppearance({
      ...model,
      modelHeightSource: { ...model.modelHeightSource, matchIoU: 0.6 },
    }).heightKind,
    "estimated-typology",
  );
  const aligned = {
    ...model,
    modelHeightSource: {
      ...model.modelHeightSource,
      matchIoU: 0.68,
      samePnu: false,
      footprintCoverage: 0.81,
      modelCoverage: 0.81,
    },
  };
  assert.equal(buildingAppearance(aligned).renderHeightM, 13.25);
  assert.equal(
    buildingAppearance({
      ...aligned,
      modelHeightSource: { ...aligned.modelHeightSource, modelCoverage: 0.6 },
    }).heightKind,
    "estimated-typology",
  );
});
test("a POI in a courtyard does not reclassify the surrounding building", () => {
  const geometry = {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
        [0, 0],
      ],
      [
        [1, 1],
        [3, 1],
        [3, 3],
        [1, 3],
        [1, 1],
      ],
    ],
  };
  assert.equal(containsBuilding(geometry, [0.5, 0.5]), true);
  assert.equal(containsBuilding(geometry, [2, 2]), false);
});

test("native apartment height takes precedence over floor-based completion", () => {
  const data = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  );
  const tower = data.features.find(
    (f) => f.properties.id === "vworld-api-15360452",
  );
  assert.ok(tower);
  assert.equal(tower.properties.name, "영등포아트자이아파트");
  assert.equal(tower.properties.floors, 31);
  assert.equal(tower.properties.heightM, 0);
  const style = buildingAppearance(tower.properties);
  assert.equal(style.category, "apartment");
  assert.equal(style.renderHeightM, tower.properties.modelHeightM);
  assert.notEqual(style.renderHeightM, 31 * 3.1);
  assert.equal(style.heightEstimated, false);
  assert.equal(style.heightKind, "vworld-3d-model");
  const fallback = buildingAppearance({
    ...tower.properties,
    modelHeightM: null,
    modelHeightSource: null,
  });
  assert.equal(fallback.renderHeightM, 96.1);
  assert.equal(fallback.heightEstimated, true);
});

test("expanded coverage includes Yeouido and the official 63 building volume", () => {
  const features = ["building-surveys", "building-outlines"].flatMap(
    (name) =>
      JSON.parse(
        fs.readFileSync(
          new URL(`../../public/data/${name}.geojson`, import.meta.url),
        ),
      ).features,
  );
  const yeouido = features.filter((f) =>
    (f.properties.address || "").includes("여의도동"),
  );
  assert.ok(yeouido.length >= 800);
  const tower = yeouido.find((f) => f.properties.name === "63한화생명빌딩");
  assert.ok(tower);
  const appearance = buildingAppearance(tower.properties);
  assert.equal(appearance.renderHeightM, 249.58);
  assert.equal(appearance.heightEstimated, false);
  const coverage = JSON.parse(
    fs.readFileSync(new URL("../mapCoverage.json", import.meta.url)),
  );
  const ring =
    tower.geometry.type === "Polygon"
      ? tower.geometry.coordinates[0]
      : tower.geometry.coordinates[0][0];
  for (const [lon, lat] of ring) {
    assert.ok(lon >= coverage.bounds[0][0] && lon <= coverage.bounds[1][0]);
    assert.ok(lat >= coverage.bounds[0][1] && lat <= coverage.bounds[1][1]);
  }
});

test("school yard POIs resolve only named nearby campus buildings", async () => {
  const { matchSchoolBuilding } = await import("./buildingStyle.js");
  const data = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-surveys.geojson", import.meta.url),
    ),
  );
  const outlines = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  );
  const features = [...data.features, ...outlines.features];
  const p = {
    amenity: "school",
    ko: "장훈고등학교",
    coords: [126.915, 37.513],
  };
  const result = matchSchoolBuilding(features, p);
  assert.ok(result?.properties.name.includes("장훈"));
  assert.equal(
    matchSchoolBuilding(features, { ...p, ko: "존재하지않는학교" }),
    null,
  );
  assert.equal(
    matchSchoolBuilding(features, { ...p, coords: [126.95, 37.54] }),
    null,
  );
  assert.equal(matchSchoolBuilding(features, { ...p, amenity: "park" }), null);
});

test("the screenshot's flat 20-floor building now has an explicitly estimated volume", () => {
  const features = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  ).features;
  const feature = features.find(
    (f) => f.properties.id === "vworld-api-17244215",
  );
  assert.ok(feature);
  const before = JSON.stringify(feature);
  const style = buildingAppearance(feature.properties);
  assert.equal(style.renderHeightM, 62);
  assert.equal(style.heightKind, "estimated-floors");
  assert.equal(style.heightEstimated, true);
  assert.equal(style.heightEstimateBasis, "20 × 3.1 m");
  assert.equal(JSON.stringify(feature), before);
  for (const floors of [0, -1, 200, Infinity, "invalid", 1.5]) {
    const fallback = buildingAppearance({ heightM: 0, floors });
    assert.equal(fallback.heightKind, "estimated-typology");
    assert.ok(fallback.renderHeightM > 0 && fallback.renderHeightM <= 500);
  }
});
