import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { inFacadePilot, facadeProfile } from "./facadeStyle.js";
import { buildingAppearance } from "./buildingStyle.js";
import { createDiorama } from "./diorama.js";
import { hasDedicatedExterior } from "./assumedModels.js";
const records = ["building-surveys", "building-outlines"].flatMap(
  (file) =>
    JSON.parse(
      fs.readFileSync(
        new URL(`../../public/data/${file}.geojson`, import.meta.url),
      ),
    ).features,
);

test("Rizal has no fabricated 10 m volume when official height is missing", async () => {
  const assumptions = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../public/data/building-assumptions.geojson",
        import.meta.url,
      ),
    ),
  ).features;
  const assumption = assumptions.find(
    (f) => f.properties.id === "11560-18329-519019",
  );
  const original = records.find(
    (f) => f.properties.id === assumption.properties.id,
  );
  const before = JSON.stringify(original);
  assert.equal(hasDedicatedExterior(assumption), false);
  assert.equal(
    hasDedicatedExterior(
      assumptions.find((f) => f.properties.role === "mosque"),
    ),
    true,
  );
  const appearance = buildingAppearance(original.properties, {
    category: "home",
    assumedHeight: assumption.properties.heightM,
  });
  const feature = {
    ...original,
    properties: {
      ...original.properties,
      ...appearance,
      customModel: hasDedicatedExterior(assumption),
    },
  };
  assert.equal(
    feature.properties.renderHeightM,
    original.properties.modelHeightM,
  );
  assert.equal(feature.properties.heightKind, "vworld-3d-model");
  assert.notEqual(
    feature.properties.renderHeightM,
    assumption.properties.heightM,
  );
  assert.equal(inFacadePilot(feature), true);
  assert.equal(facadeProfile(feature.properties).floors, 4);
  const d = createDiorama(
    [126.9147, 37.5131],
    [
      [126.913, 37.512],
      [126.916, 37.515],
    ],
  );
  await d.rebuild([feature]);
  assert.equal(d.root.userData.buildingCount, 1);
  assert.equal(d.root.userData.facadePilotCount, 1);
  assert.ok(d.buildings.getObjectByName("facade-plaster"));
  assert.equal(JSON.stringify(original), before);
  d.dispose();
});

test("facade coverage includes Yeouido while protecting custom models and out-of-map geometry", () => {
  const sample = records.find(
    (f) => inFacadePilot(f) && /신길동/.test(f.properties.address),
  );
  assert.ok(sample);
  assert.equal(
    inFacadePilot({
      ...sample,
      properties: { ...sample.properties, customModel: true },
    }),
    false,
  );
  assert.equal(
    inFacadePilot({
      ...sample,
      properties: {
        ...sample.properties,
        address: "서울특별시 영등포구 여의도동 60",
      },
    }),
    true,
  );
  const outside = structuredClone(sample);
  outside.geometry.coordinates = outside.geometry.coordinates.map((r) =>
    r.map(([x, y]) => [x + 0.1, y]),
  );
  assert.equal(inFacadePilot(outside), false);
  assert.equal(
    facadeProfile({ mainUseName: "", structureName: "", renderHeightM: 6 }).key,
    "neutral",
  );
});

test("a real kampung apartment keeps its GIS height and receives facade detail above seven floors", async () => {
  const source = records.find(
    (f) =>
      inFacadePilot(f) &&
      buildingAppearance(f.properties).category === "apartment" &&
      f.properties.floors >= 15 &&
      !facadeProfile(f.properties).match,
  );
  assert.ok(source);
  const f = structuredClone(source);
  Object.assign(f.properties, buildingAppearance(f.properties));
  const before = JSON.stringify(f),
    height = f.properties.renderHeightM;
  const d = createDiorama(
    [126.9147442, 37.5131264],
    [
      [126.895, 37.495],
      [126.944, 37.54],
    ],
  );
  await d.rebuild([f]);
  assert.equal(d.root.userData.facadePilotCount, 1);
  const pilot = d.buildings.getObjectByName("kampung-facade-pilot");
  let maxRepeat = 0,
    ledgeCount = 0,
    maxY = -Infinity;
  pilot.traverse((o) => {
    if (!o.geometry) return;
    const p = o.geometry.attributes.position,
      uv = o.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      assert.ok(
        Number.isFinite(p.getX(i)) &&
          Number.isFinite(p.getY(i)) &&
          Number.isFinite(p.getZ(i)),
      );
      maxY = Math.max(maxY, p.getY(i));
      if (o.name === "facade-apartment")
        maxRepeat = Math.max(maxRepeat, uv.getY(i));
    }
    if (o.name === "facade-floor-ledges") ledgeCount += p.count;
  });
  assert.ok(
    maxRepeat > 12,
    "upper floors must not revert to a blank wall after seven rows",
  );
  assert.ok(ledgeCount > 0);
  assert.ok(maxY <= height + 0.03);
  assert.equal(JSON.stringify(f), before);
  assert.equal(
    pilot.children.some(
      (o) => o.userData.evidence === facadeProfile(f.properties).evidence,
    ),
    true,
  );
  d.dispose();
});

test("image-reviewed apartment styling is isolated to its GIS id and does not recolor neighbouring blocks", async () => {
  const { facadePhotoMatch } = await import("./facadeStyle.js");
  const f = structuredClone(
    records.find((f) => f.properties.id === "11560-8007-44437"),
  );
  Object.assign(f.properties, buildingAppearance(f.properties));
  const reviewed = facadeProfile(f.properties),
    other = facadeProfile({ ...f.properties, id: "11560-7996-434201" });
  assert.equal(reviewed.evidence, "photo-observation");
  assert.notEqual(other.evidence, "photo-observation");
  assert.notEqual(reviewed.materialKey, other.materialKey);
  assert.equal(facadePhotoMatch("missing"), null);
  assert.ok(reviewed.match.reference.endsWith("samhwan-102-vworld.png"));
  const d = createDiorama(
    [126.9147442, 37.5131264],
    [
      [126.895, 37.495],
      [126.944, 37.54],
    ],
  );
  await d.rebuild([f]);
  const pilot = d.buildings.getObjectByName("kampung-facade-pilot");
  assert.ok(
    pilot.children.some((o) => o.userData.evidence === "photo-observation"),
  );
  // Blank end elevations and windowed long sides need separate materials.
  assert.ok(
    new Set(
      pilot.children
        .filter((o) => o.name === "facade-apartment")
        .map((o) => o.material),
    ).size >= 4,
  );
  d.dispose();
});

test("native texture colours require a unique polygon match and preserve source geometry/heights", async () => {
  const { facadeNativeMatch, facadeSourceCounts, setFacadeObservations } =
    await import("./facadeStyle.js");
  const observations = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/facade-native-observations.json", import.meta.url),
    ),
  );
  assert.equal(facadeNativeMatch(Object.keys(observations.buildings)[0]), null);
  setFacadeObservations(observations);
  const FACADE_SOURCE_COUNTS = facadeSourceCounts();
  assert.equal(
    Object.keys(observations.buildings).length,
    FACADE_SOURCE_COUNTS.matchedFootprints,
  );
  assert.ok(FACADE_SOURCE_COUNTS.matchedFootprints > 8000);
  const before = JSON.stringify(records);
  const materialKeys = new Set();
  let checked = 0;
  for (const f of records) {
    const raw = facadeNativeMatch(f.properties.id);
    if (!raw) continue;
    const mutuallyAligned =
      raw.iou >= 0.65 &&
      Math.min(raw.footprintCoverage, raw.modelCoverage) >= 0.8;
    assert.ok(raw.iou >= (raw.samePnu ? 0.8 : 0.9) || mutuallyAligned);
    assert.match(raw.wall.hex, /^#[0-9a-f]{6}$/i);
    assert.ok(raw.wall.sampleArea >= 5);
    assert.ok(
      observations.tiles[raw.tile].startsWith("https://cdn.vworld.kr/"),
    );
    const profile = facadeProfile({
      ...f.properties,
      ...buildingAppearance(f.properties),
    });
    if (!profile.match) {
      assert.equal(profile.evidence, "native-texture-colour");
      assert.equal(profile.nativeMatch.modelId, raw.modelId);
      materialKeys.add(profile.materialKey);
    }
    checked++;
  }
  assert.equal(checked, FACADE_SOURCE_COUNTS.matchedFootprints);
  assert.ok(
    materialKeys.size < 180,
    `Share materials rather than allocating ${materialKeys.size} building-specific styles`,
  );
  assert.equal(JSON.stringify(records), before);
  assert.equal(facadeNativeMatch("unmatched-building"), null);
});

test("all rendered coverage, including the separate resident extent, receives a facade profile", async () => {
  const { buildingRenderDecision } = await import("./buildingRenderPolicy.js");
  for (const f of records.filter((f) => buildingRenderDecision(f).visible)) {
    assert.equal(inFacadePilot(f), true, f.properties.id);
    const profile = facadeProfile({
      ...f.properties,
      ...buildingAppearance(f.properties),
    });
    assert.match(profile.wall, /^#[0-9a-f]{6}$/i);
    assert.match(profile.roof, /^#[0-9a-f]{6}$/i);
    assert.ok(profile.floors > 0 && profile.floors <= 150);
  }
});
