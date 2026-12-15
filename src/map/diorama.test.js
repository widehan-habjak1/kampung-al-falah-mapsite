import { test } from "node:test";
import assert from "node:assert/strict";
import { createDiorama, localProject } from "./diorama.js";
import { buildingAppearance } from "./buildingStyle.js";
const origin = [126.9147, 37.5131],
  bounds = [
    [126.913, 37.512],
    [126.916, 37.515],
  ];
function building(id, height = 8, customModel = false) {
  return {
    type: "Feature",
    properties: { id, renderHeightM: height, category: "home", customModel },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [126.9146, 37.513],
          [126.9148, 37.513],
          [126.9148, 37.5132],
          [126.9146, 37.5132],
          [126.9146, 37.513],
        ],
        [
          [126.91467, 37.51307],
          [126.91473, 37.51307],
          [126.91473, 37.51313],
          [126.91467, 37.51313],
          [126.91467, 37.51307],
        ],
      ],
    },
  };
}
test("miniature keeps GIS height and input geometry, including courtyard holes", async () => {
  const d = createDiorama(origin, bounds),
    data = [building("house"), building("custom", 10, true)],
    before = JSON.stringify(data);
  assert.equal(await d.rebuild(data), true);
  assert.equal(d.root.userData.buildingCount, 1);
  assert.equal(JSON.stringify(data), before);
  let maxY = -Infinity;
  d.buildings.traverse((o) => {
    if (!o.geometry) return;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      assert.ok(
        Number.isFinite(p.getX(i)) &&
          Number.isFinite(p.getY(i)) &&
          Number.isFinite(p.getZ(i)),
      );
      maxY = Math.max(maxY, p.getY(i));
    }
  });
  assert.ok(Math.abs(maxY - 8.025) < 0.01);
  d.dispose();
});
test("a superseded miniature build cannot replace newer data", async () => {
  const d = createDiorama(origin, bounds);
  const first = d.rebuild([building("old")]),
    second = d.rebuild([building("new"), building("new2", 12)]);
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.equal(d.root.userData.buildingCount, 2);
  d.dispose();
});
test("a matched native model height restores an unmeasured footprint at the source height", async () => {
  const d = createDiorama(origin, bounds),
    feature = building("native", null);
  const source = {
    heightM: 0,
    floors: 99,
    modelHeightM: 12.3,
    modelHeightSource: {
      kind: "vworld-3d-model",
      reference: "VWorld model fixture",
      matchIoU: 0.95,
    },
  };
  Object.assign(feature.properties, source, buildingAppearance(source));
  const before = JSON.stringify(feature);
  await d.rebuild([feature]);
  assert.equal(d.root.userData.buildingCount, 1);
  let top = -Infinity;
  d.buildings.traverse((o) => {
    const p = o.geometry?.getAttribute("position");
    if (p) for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
  });
  assert.ok(Math.abs(top - 12.325) < 0.01);
  assert.equal(JSON.stringify(feature), before);
  d.dispose();
});
test("floor-based completion creates a labeled volume without altering register height", async () => {
  const d = createDiorama(origin, bounds);
  const f = building("unknown", null);
  f.properties.floors = 31;
  f.properties.heightM = 0;
  Object.assign(f.properties, buildingAppearance(f.properties));
  await d.rebuild([f]);
  assert.equal(d.root.userData.buildingCount, 1);
  assert.equal(f.properties.heightEstimated, true);
  assert.equal(f.properties.heightM, 0);
  assert.equal(f.properties.renderHeightM, 96.1);
  d.dispose();
});
test("facades retain a daytime colour fill in shadow and lose it at night, including after rebuilding", async () => {
  const d = createDiorama(origin, bounds);
  await d.rebuild([building("bright-wall")]);
  const wall = d.buildings.getObjectByName("building-facades");
  assert.ok(wall.material.userData.daylightFill > 0);
  assert.ok(wall.material.emissiveIntensity > 0);
  assert.equal(wall.material.emissive.getHex(), wall.material.color.getHex());
  const night = { lamps: 1, daylight: 0, cloud: 0, wet: 0 };
  d.setEnvironment(night);
  assert.equal(wall.material.emissiveIntensity, 0);
  await d.rebuild([building("rebuilt-at-night")]);
  const rebuilt = d.buildings.getObjectByName("building-facades");
  assert.equal(rebuilt.material.emissiveIntensity, 0);
  d.setEnvironment({ ...night, daylight: 1, lamps: 0 });
  assert.ok(rebuilt.material.emissiveIntensity > 0);
  d.dispose();
});

test("windows cover distant buildings and do not stop at the former city-wide limit", async () => {
  const d = createDiorama(origin, bounds);
  const data = Array.from({ length: 300 }, (_, i) => {
    const feature = building(`far-${i}`, 21);
    feature.geometry.coordinates = feature.geometry.coordinates.map((ring) =>
      ring.map(([lon, lat]) => [
        lon + 0.04 + (i % 20) * 0.0003,
        lat + Math.floor(i / 20) * 0.0003,
      ]),
    );
    return feature;
  });
  await d.rebuild(data);
  let panes = 0,
    batches = 0;
  d.buildings.traverse((o) => {
    if (o.name !== "building-windows") return;
    panes += o.count;
    batches++;
    assert.equal(o.geometry.index.count, 6);
    assert.ok(Number.isFinite(o.boundingSphere.radius));
  });
  assert.ok(panes > 22000);
  assert.ok(batches > 1);
  assert.equal(d.root.userData.buildingCount, 300);
  d.dispose();
});

test("night windows keep a stable mixture of lit/unlit rooms and switch off in daylight", async () => {
  const d = createDiorama(origin, bounds);
  const feature = building("night-rooms", 18);
  feature.geometry.coordinates = feature.geometry.coordinates.map((ring) =>
    ring.map(([x, y]) => [x + 0.04, y]),
  );
  const rooms = () => {
    const result = [];
    d.buildings.traverse((o) => {
      if (o.name === "building-windows") result.push(o);
    });
    return result;
  };
  await d.rebuild([feature]);
  const pattern = rooms().map((o) => [o.material.userData.nightGlass, o.count]);
  assert.ok(pattern.some(([lit]) => lit));
  assert.ok(pattern.some(([lit]) => !lit));
  d.setEnvironment({ daylight: 0, lamps: 1, cloud: 0, wet: 0 });
  for (const o of rooms())
    assert.equal(
      o.material.emissiveIntensity > 1,
      o.material.userData.nightGlass,
    );
  await d.rebuild([feature]);
  assert.deepEqual(
    rooms().map((o) => [o.material.userData.nightGlass, o.count]),
    pattern,
  );
  d.setEnvironment({ daylight: 1, lamps: 0, cloud: 0, wet: 0 });
  for (const o of rooms()) assert.equal(o.material.emissiveIntensity, 0.16);
  d.dispose();
});

test("station uses the native LoD4 mesh, UVs and geodetic placement without changing GIS", async () => {
  const fs = await import("node:fs");
  const THREE = await import("three");
  const { YEONGDEUNGPO_STATION } = await import("./stationModel.js");
  const native = JSON.parse(
    fs.readFileSync(new URL("./stationLod4.json", import.meta.url)),
  );
  const data = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  );
  const feature = structuredClone(
    data.features.find((f) => f.properties.id === YEONGDEUNGPO_STATION.id),
  );
  feature.properties.renderHeightM = 6.2;
  const before = JSON.stringify(feature),
    d = createDiorama(origin, bounds);
  await d.rebuild([feature]);
  const station = d.buildings.getObjectByName("yeongdeungpo-station");
  assert.equal(station.userData.modelId, "B001DS47644643_00");
  assert.equal(station.userData.facadeStyle, "kaf-lod4");
  assert.deepEqual(station.scale.toArray(), [1, 1, 1]);
  assert.equal(
    station.children.filter((o) => o.name === "station-native-lod4-mesh")
      .length,
    native.parts.length,
  );
  const project = localProject(origin);
  for (let i = 0; i < native.parts.length; i++) {
    const part = native.parts[i],
      mesh = station.children[i],
      pos = mesh.geometry.getAttribute("position"),
      uv = mesh.geometry.getAttribute("sourceUv");
    assert.equal(pos.count, part.indices.length);
    assert.equal(mesh.geometry.index.count, part.indices.length);
    assert.equal(new Set(mesh.geometry.index.array).size, part.indices.length);
    assert.ok(mesh.geometry.groups.length >= 5);
    for (const material of mesh.material)
      assert.equal(material.userData.nightGlass, undefined);
    for (let v = 0; v < pos.count; v++) {
      const sourceIndex = part.indices[v];
      const [lon, lat, h] = part.positions[sourceIndex],
        p = project([lon, lat]);
      assert.ok(Math.abs(pos.getX(v) - p.x) < 0.002);
      assert.ok(Math.abs(pos.getY(v) - h) < 0.0001);
      assert.ok(Math.abs(pos.getZ(v) + p.y) < 0.002);
      assert.ok(Math.abs(uv.getX(v) - part.uv[sourceIndex * 2]) < 1e-6);
      assert.ok(Math.abs(uv.getY(v) - part.uv[sourceIndex * 2 + 1]) < 1e-6);
    }
    const png = fs.readFileSync(
      new URL(`../../public${part.texture}`, import.meta.url),
    );
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), part.textureSize[0]);
    assert.equal(png.readUInt32BE(20), part.textureSize[1]);
  }
  const mesh = station.getObjectByName("station-native-lod4-mesh");
  assert.ok(mesh.material.some((m) => m.name === "station-kaf-wings"));
  assert.ok(mesh.geometry.attributes.uv.array.every(Number.isFinite));
  d.selectSpot(feature);
  const shell = d.selection.getObjectByName("spot-luminous-shell");
  assert.deepEqual(
    shell.geometry.attributes.position.array,
    mesh.geometry.attributes.position.array,
  );
  d.selectSpot(null);
  station.updateMatrixWorld(true);
  assert.ok(
    Math.abs(new THREE.Box3().setFromObject(station).max.y - native.heightM) <
      0.001,
  );
  assert.ok(native.heightM > 65 && native.heightM < 66);
  assert.equal(JSON.stringify(feature), before);
  d.dispose();
});

test("park details retain rounded trees while keeping plazas, courts and paths clear", async () => {
  const fs = await import("node:fs");
  const THREE = await import("three");
  const { localProject } = await import("./diorama.js");
  const { createYeongdeungpoPark, YDP_PARK } = await import("./parkModel.js");
  const data = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/korean-context.json", import.meta.url),
    ),
  );
  const feature = data.parks.find((f) => f.id === YDP_PARK.polygonId);
  const before = JSON.stringify(feature);
  const project = localProject(origin);
  const layout = createYeongdeungpoPark(project);
  const angle = THREE.MathUtils.degToRad(YDP_PARK.bearing),
    center = project(YDP_PARK.center);
  const globalPoint = ([x, z]) =>
    center
      .clone()
      .add(
        new THREE.Vector2(
          x * Math.cos(angle) + z * Math.sin(angle),
          x * Math.sin(angle) - z * Math.cos(angle),
        ),
      );
  for (const point of [
    YDP_PARK.plaza,
    YDP_PARK.fountain,
    YDP_PARK.southCourt,
    YDP_PARK.northCourt,
    YDP_PARK.playground,
  ])
    assert.equal(layout.allowsTree(globalPoint(point)), false);
  const d = createDiorama(origin, [
    [126.895, 37.495],
    [126.944, 37.54],
  ]);
  d.setNature([feature]);
  const park = d.nature.getObjectByName("yeongdeungpo-park-details");
  for (const name of [
    "park-walkways",
    "park-radial-plaza",
    "park-fountain-pavilion",
    "park-sports-courts",
    "park-playground",
    "park-benches-lamps",
  ])
    assert.ok(park.getObjectByName(name).children.length, name);
  const trunks = d.nature.children.find(
    (o) => o.isInstancedMesh && o.geometry.type === "CylinderGeometry",
  );
  assert.ok(trunks.count > 100);
  const matrix = new THREE.Matrix4(),
    position = new THREE.Vector3();
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    assert.equal(
      layout.allowsTree(new THREE.Vector2(position.x, -position.z)),
      true,
    );
  }
  assert.equal(JSON.stringify(feature), before);
  d.dispose();
  layout.root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
});

test("park image-aligned facilities preserve geographic positions and court bearings", async () => {
  const fs = await import("node:fs");
  const THREE = await import("three");
  const { localProject } = await import("./diorama.js");
  const { createYeongdeungpoPark, YDP_PARK } = await import("./parkModel.js");
  const data = JSON.parse(
    fs.readFileSync(new URL("./parkLayout.json", import.meta.url)),
  );
  const project = localProject(origin),
    park = createYeongdeungpoPark(project);
  park.root.updateMatrixWorld(true);
  const groups = {
    fountain: "park-fountain-pavilion",
    pavilion: "park-pavilion",
    ...Object.fromEntries(
      Object.keys(data.courts).map((k) => [k, "park-court-" + k]),
    ),
  };
  for (const [name, groupName] of Object.entries(groups)) {
    const position = new THREE.Vector3();
    park.root.getObjectByName(groupName).getWorldPosition(position);
    const expected = project(data.landmarks[name].coordinates);
    assert.ok(
      Math.hypot(position.x - expected.x, position.z + expected.y) < 0.03,
      name,
    );
  }
  assert.ok(
    data.landmarks.fountain.coordinates[0] >
      data.landmarks.plaza.coordinates[0],
  );
  assert.ok(
    data.landmarks.pavilion.coordinates[1] <
      data.landmarks.plaza.coordinates[1],
  );
  assert.ok(
    data.landmarks.southCourt.coordinates[1] <
      data.landmarks.playground.coordinates[1],
  );
  assert.ok(
    Math.hypot(...YDP_PARK.fountain.map((v, i) => v - YDP_PARK.pavilion[i])) >
      50,
  );
  assert.equal(data.courts.southCourt.kind, "futsal");
  for (const [key, spec] of Object.entries(data.courts)) {
    const group = park.root.getObjectByName("park-court-" + key);
    assert.ok(
      Math.abs(
        THREE.MathUtils.radToDeg(group.rotation.y + park.root.rotation.y) -
          spec.bearing,
      ) < 0.001,
    );
  }
  park.root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
});

test("external-home blue routes extend past environment bounds without adding outside buildings", () => {
  const d = createDiorama(origin, bounds);
  const destination = [126.925, 37.48];
  d.setRoutes([[origin, destination]]);
  const core = d.routes.getObjectByName("kaf-route-core");
  assert.ok(core);
  const positions = core.geometry.attributes.position;
  let maxZ = -Infinity;
  for (let i = 0; i < positions.count; i++)
    maxZ = Math.max(maxZ, positions.getZ(i));
  assert.ok(maxZ > 3000, "route must not stop at the small environment bounds");
  assert.equal(d.buildings.children.length, 0);
  d.dispose();
});

test("four overlapping station GIS records share one LoD4 model without duplicate facade extrusions", async () => {
  const fs = await import("node:fs");
  const { YEONGDEUNGPO_STATION } = await import("./stationModel.js");
  const records = ["building-surveys", "building-outlines"].flatMap(
    (name) =>
      JSON.parse(
        fs.readFileSync(
          new URL(`../../public/data/${name}.geojson`, import.meta.url),
        ),
      ).features,
  );
  const ids = [
    YEONGDEUNGPO_STATION.id,
    YEONGDEUNGPO_STATION.retailId,
    YEONGDEUNGPO_STATION.annexId,
    YEONGDEUNGPO_STATION.overlappingId,
  ];
  const features = ids.map((id) =>
    structuredClone(records.find((f) => f.properties.id === id)),
  );
  for (const f of features)
    Object.assign(f.properties, buildingAppearance(f.properties));
  const before = JSON.stringify(features),
    d = createDiorama(origin, bounds);
  await d.rebuild(features);
  assert.equal(d.root.userData.buildingCount, 4);
  assert.equal(d.root.userData.facadePilotCount, 0);
  const models = [];
  d.buildings.traverse((o) => {
    if (o.name === "yeongdeungpo-station") models.push(o);
  });
  assert.equal(models.length, 1);
  assert.deepEqual(models[0].userData.buildingIds, ids);
  assert.equal(d.buildings.getObjectByName("building-facades"), undefined);
  assert.equal(
    d.buildings.getObjectByName("yeongdeungpo-station-retail"),
    undefined,
  );
  assert.equal(features[1].properties.heightM, 60.1);
  assert.equal(JSON.stringify(features), before);
  d.dispose();
});

test("station-east towers use native footprints and heights, with no estimate or duplicate old shells", async () => {
  const fs = await import("node:fs");
  const THREE = await import("three");
  const { stationEastFeatures, STATION_EAST_REPLACED_IDS } =
    await import("./stationEastModel.js");
  const native = JSON.parse(
    fs.readFileSync(new URL("./stationEastLod4.json", import.meta.url)),
  );
  const features = structuredClone(stationEastFeatures);
  for (const f of features) {
    Object.assign(
      f.properties,
      buildingAppearance(f.properties, { category: "apartment" }),
    );
    assert.equal(f.properties.heightEstimated, false);
    assert.equal(f.properties.heightKind, "vworld-3d-model");
  }
  const records = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-outlines.geojson", import.meta.url),
    ),
  ).features;
  const replaced = STATION_EAST_REPLACED_IDS.map((id) =>
    structuredClone(records.find((f) => f.properties.id === id)),
  );
  for (const f of replaced)
    Object.assign(f.properties, buildingAppearance(f.properties));
  const d = createDiorama(origin, [
      [126.9085, 37.5145],
      [126.9125, 37.5175],
    ]),
    before = JSON.stringify(features);
  await d.rebuild([...features, ...replaced]);
  assert.equal(d.root.userData.buildingCount, 2);
  assert.equal(d.buildings.getObjectByName("building-facades"), undefined);
  const project = localProject(origin);
  for (const part of native.parts) {
    const model = d.buildings.getObjectByName(`larpark-${part.label}`),
      mesh = model.getObjectByName("larpark-native-lod4"),
      p = mesh.geometry.getAttribute("position");
    assert.equal(p.count, part.indices.length);
    assert.deepEqual(model.scale.toArray(), [1, 1, 1]);
    for (let i = 0; i < p.count; i++) {
      const [lon, lat, h] = part.positions[part.indices[i]],
        q = project([lon, lat]);
      assert.ok(Math.abs(p.getX(i) - q.x) < 0.002);
      assert.ok(Math.abs(p.getY(i) - h) < 0.0001);
      assert.ok(Math.abs(p.getZ(i) + q.y) < 0.002);
    }
    model.updateMatrixWorld(true);
    assert.ok(
      Math.abs(new THREE.Box3().setFromObject(model).max.y - part.heightM) <
        0.001,
    );
  }
  d.setEnvironment({ daylight: 0, lamps: 1, wet: 0, cloud: 0 });
  d.buildings.traverse((o) => {
    for (const m of [o.material].flat())
      if (m) assert.equal(m.emissiveIntensity, 0);
  });
  assert.equal(JSON.stringify(features), before);
  d.dispose();
});

test("the east railway follows the public satellite trace at ground level, outside native tower footprints", async () => {
  const {
    createStationEastRailway,
    stationEastFeatures,
    stationEastRailwayInBounds,
  } = await import("./stationEastModel.js");
  const { containsBuilding } = await import("./buildingStyle.js");
  const fs = await import("node:fs");
  const traces = JSON.parse(
    fs.readFileSync(new URL("./stationEastRailway.json", import.meta.url)),
  );
  assert.equal(stationEastRailwayInBounds(bounds), false);
  assert.equal(
    stationEastRailwayInBounds([
      [126.9085, 37.5145],
      [126.9125, 37.5175],
    ]),
    true,
  );
  for (const line of traces.tracks)
    for (const p of line)
      for (const f of stationEastFeatures)
        assert.equal(containsBuilding(f.geometry, p), false);
  const rail = createStationEastRailway(localProject(origin));
  assert.equal(rail.userData.trackCount, 8);
  let rails = 0;
  rail.traverse((o) => {
    if (o.name !== "ground-rail") return;
    rails++;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++)
      assert.ok(Math.abs(p.getY(i) - 0.12) < 1e-6);
  });
  assert.equal(rails, 16);
  assert.ok(rail.getObjectByName("rail-sleepers").count > 1000);
  rail.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
});

test("National Assembly spot resolves to the native dome building at its verified address", async () => {
  const fs = await import("node:fs"),
    THREE = await import("three");
  const {
    ASSEMBLY_SPOT,
    ASSEMBLY_HEIGHT_M,
    assemblyFeatures,
    ASSEMBLY_REPLACED_IDS,
  } = await import("./assemblyModel.js");
  const { containsBuilding } = await import("./buildingStyle.js");
  const native = JSON.parse(
    fs.readFileSync(new URL("./assemblyLod4.json", import.meta.url)),
  );
  assert.equal(ASSEMBLY_SPOT.ko, "국회의사당");
  assert.equal(ASSEMBLY_SPOT.address, "서울특별시 영등포구 의사당대로 1");
  assert.equal(ASSEMBLY_SPOT.surveyId, assemblyFeatures[0].properties.id);
  assert.equal(
    containsBuilding(assemblyFeatures[0].geometry, ASSEMBLY_SPOT.coords),
    true,
  );
  assert.ok(ASSEMBLY_HEIGHT_M > 66 && ASSEMBLY_HEIGHT_M < 67);
  const features = structuredClone(assemblyFeatures);
  for (const f of features)
    Object.assign(f.properties, buildingAppearance(f.properties));
  assert.equal(features[0].properties.heightEstimated, false);
  assert.equal(features[0].properties.heightKind, "vworld-3d-model");
  const records = JSON.parse(
    fs.readFileSync(
      new URL("../../public/data/building-surveys.geojson", import.meta.url),
    ),
  ).features;
  const original = records.find(
      (f) => f.properties.id === ASSEMBLY_REPLACED_IDS[0],
    ),
    before = JSON.stringify(original);
  assert.equal(original.properties.heightM, 28);
  const old = structuredClone(original);
  Object.assign(old.properties, buildingAppearance(old.properties));
  const d = createDiorama(ASSEMBLY_SPOT.coords, [
    [126.912, 37.5305],
    [126.916, 37.5335],
  ]);
  await d.rebuild([...features, old]);
  assert.equal(d.root.userData.buildingCount, 1);
  assert.equal(d.buildings.getObjectByName("building-facades"), undefined);
  const model = d.buildings.getObjectByName("national-assembly"),
    mesh = model.getObjectByName("assembly-native-lod4"),
    part = native.parts[0],
    positions = mesh.geometry.getAttribute("position"),
    project = localProject(ASSEMBLY_SPOT.coords);
  assert.equal(model.userData.modelId, "B001DS48234822_00");
  assert.equal(positions.count, part.indices.length);
  assert.deepEqual(model.scale.toArray(), [1, 1, 1]);
  assert.ok(
    mesh.material.some(
      (m) => m.name === "assembly-dome" && m.color.getHexString() === "67a992",
    ),
  );
  for (let i = 0; i < positions.count; i++) {
    const [lon, lat, h] = part.positions[part.indices[i]],
      p = project([lon, lat]);
    assert.ok(Math.abs(positions.getX(i) - p.x) < 0.002);
    assert.ok(Math.abs(positions.getY(i) - h) < 0.0001);
    assert.ok(Math.abs(positions.getZ(i) + p.y) < 0.002);
  }
  model.updateMatrixWorld(true);
  assert.ok(
    Math.abs(new THREE.Box3().setFromObject(model).max.y - ASSEMBLY_HEIGHT_M) <
      0.001,
  );
  assert.equal(JSON.stringify(original), before);
  d.dispose();
});

test("Assembly dome material stays on the dome rather than spreading across the flat roof", async () => {
  const { createAssemblyModel, ASSEMBLY_SPOT, assemblyFeatures } =
    await import("./assemblyModel.js");
  const model = createAssemblyModel(
    assemblyFeatures[0],
    localProject(ASSEMBLY_SPOT.coords),
  );
  const mesh = model.getObjectByName("assembly-native-lod4"),
    g = mesh.geometry,
    p = g.getAttribute("position");
  const domeIndex = mesh.material.findIndex((m) => m.name === "assembly-dome"),
    roofIndex = mesh.material.findIndex((m) => m.name === "assembly-roof");
  assert.ok(g.groups.some((q) => q.materialIndex === roofIndex && q.count > 0));
  for (const group of g.groups.filter((q) => q.materialIndex === domeIndex))
    for (let i = group.start; i < group.start + group.count; i++) {
      const j = g.index.getX(i);
      assert.ok(Math.hypot(p.getX(j), p.getZ(j)) < 37);
      assert.ok(p.getY(j) > 33);
    }
  model.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) m?.dispose();
  });
});

test("Assembly grounds persist across map data refreshes and respond to night lighting", async () => {
  const { ASSEMBLY_FORECOURT: layout } = await import("./assemblyForecourt.js");
  const d = createDiorama(layout.center, [
    [126.911, 37.528],
    [126.92, 37.534],
  ]);
  const grounds = d.root.getObjectByName("assembly-forecourt");
  assert.ok(grounds);
  const water = grounds.getObjectByName("assembly-fountain-water");
  const p = localProject(layout.center)(layout.center);
  assert.ok(
    Math.abs(water.position.x - p.x) < 0.001 &&
      Math.abs(water.position.z + p.y) < 0.001,
  );
  d.setEnvironment({ lamps: 1, daylight: 0, cloud: 0, wet: 0 });
  assert.ok(water.material.emissiveIntensity > 0);
  d.setEnvironment({ lamps: 0, daylight: 1, cloud: 0, wet: 0 });
  assert.equal(water.material.emissiveIntensity, 0);
  await d.rebuild([]);
  d.setNature([]);
  assert.equal(d.root.getObjectByName("assembly-forecourt"), grounds);
  assert.equal(
    d.root.children.filter((o) => o.name === "assembly-forecourt").length,
    1,
  );
  assert.equal(grounds.userData.source.captureDateVerified, false);
  d.dispose();
  const elsewhere = createDiorama(origin, bounds);
  assert.equal(elsewhere.root.getObjectByName("assembly-forecourt"), undefined);
  elsewhere.dispose();
});

test("Times Square uses the full LoD4 silhouette for the model and selection", async () => {
  const { TIMES_SQUARE_ID, TIMES_SQUARE_HEIGHT } =
    await import("./timesSquareModel.js");
  const d = createDiorama(origin, bounds);
  const mall = building(TIMES_SQUARE_ID, TIMES_SQUARE_HEIGHT);
  await d.rebuild([mall]);
  const mesh = d.buildings.getObjectByName("times-square-lod4");
  assert.equal(mesh.geometry.index.count, 4217 * 3);
  mesh.geometry.computeBoundingBox();
  assert.equal(Number(mesh.geometry.boundingBox.max.y.toFixed(2)), 99.4);
  const finishes = mesh.geometry.groups.map(
    (g) => mesh.material[g.materialIndex].name,
  );
  for (const name of [
    "lobby",
    "tower",
    "courtyard",
    "plaza",
    "east",
    "west",
    "service",
    "cinema",
  ])
    assert.ok(finishes.includes("times-square-" + name), name);
  assert.ok(mesh.geometry.attributes.uv.array.every(Number.isFinite));
  d.selectSpot(mall);
  const glow = d.selection.getObjectByName("spot-luminous-shell");
  assert.deepEqual(
    glow.geometry.attributes.position.array,
    mesh.geometry.attributes.position.array,
  );
  d.selectSpot(null);
  assert.equal(d.selection.children.length, 0);
  d.dispose();
});

test("Singil keeps the LoD4 height and silhouette when selected", async () => {
  const { SINGIL_ID, SINGIL_HEIGHT } = await import("./singilModel.js");
  const d = createDiorama(origin, bounds);
  const station = building(SINGIL_ID, SINGIL_HEIGHT);
  await d.rebuild([station]);
  const mesh = d.buildings.getObjectByName("singil-native-lod4");
  assert.equal(mesh.geometry.index.count, 409 * 3);
  mesh.geometry.computeBoundingBox();
  assert.equal(Number(mesh.geometry.boundingBox.max.y.toFixed(2)), 22.61);
  assert.ok(mesh.geometry.attributes.uv.array.every(Number.isFinite));
  d.selectSpot(station);
  const glow = d.selection.getObjectByName("spot-luminous-shell");
  assert.deepEqual(
    glow.geometry.attributes.position.array,
    mesh.geometry.attributes.position.array,
  );
  d.dispose();
});
