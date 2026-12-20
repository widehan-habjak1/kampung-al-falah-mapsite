import { SINGIL_ID, createSingilModel } from "./singilModel.js";
import { TIMES_SQUARE_ID, createTimesSquareModel } from "./timesSquareModel.js";
import { createKbriModel, isKbriBuilding } from "./kbriModel.js";
import {
  createAssemblyForecourt,
  assemblyForecourtInBounds,
} from "./assemblyForecourt.js";
import {
  createAssemblyModel,
  isAssemblyBuilding,
  ASSEMBLY_REPLACED_IDS,
} from "./assemblyModel.js";
import {
  createStationEastBuilding,
  isStationEastBuilding,
  STATION_EAST_REPLACED_IDS,
  createStationEastRailway,
  stationEastRailwayInBounds,
} from "./stationEastModel.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createFacadeBuilder } from "./facadePilot.js";
import { createSpotLight } from "./spotLight.js";
import { createFacadeMaterial } from "./facadeMaterial.js";
import { inFacadePilot, facadeProfile } from "./facadeStyle.js";
import { containsBuilding } from "./buildingStyle.js";
import { buildGroundDetails } from "./groundDetails.js";
import {
  createStreetLights,
  layoutStreetLights,
  streetLightBlocker,
} from "./streetLights.js";
import { createStationModel, isStationBuilding } from "./stationModel.js";
import { createYeongdeungpoPark, YDP_PARK } from "./parkModel.js";
import { createYeouidoPark, YEOUIDO_PARK } from "./yeouidoPark.js";

const R = 6378137,
  rad = Math.PI / 180;
export const DIORAMA_ROOFS = {
  home: "#47bb24",
  apartment: "#67bed9",
  facility: "#f19b41",
  school: "#9464df",
  mosque: "#27b6ca",
  other: "#28b66c",
};
export function localProject(origin) {
  const scale = Math.cos(origin[1] * rad),
    my = (lat) => R * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
  return ([lon, lat]) =>
    new THREE.Vector2(
      R * (lon - origin[0]) * rad * scale,
      (my(lat) - my(origin[1])) * scale,
    );
}
const polygons = (f) =>
  f.geometry.type === "Polygon"
    ? [f.geometry.coordinates]
    : f.geometry.coordinates;
function shapeFor(rings, project) {
  const shape = new THREE.Shape(rings[0].slice(0, -1).map(project));
  shape.holes = rings
    .slice(1)
    .map((ring) => new THREE.Path(ring.slice(0, -1).map(project)));
  return shape;
}
function clear(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        m?.map?.dispose();
        m?.dispose();
      }
    });
  }
}
function mesh(group, geometry, color) {
  const item = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }),
  );
  item.castShadow = true;
  item.receiveShadow = true;
  group.add(item);
  return item;
}
// Illustrative ground finish per cadastral land category (지목).
const GROUND_FINISH = {
  대: { color: "#ebe4d2" }, // building lots: yards and alleys
  학: { color: "#dcc59a", line: true }, // school grounds: sand field
  차: { color: "#a6a8a6" }, // parking
  주: { color: "#c9c6bd" }, // fuel stations
  공: { color: "#a9c77a" }, // parks
  체: { color: "#c9b48b", line: true }, // sports
  종: { color: "#e6dcc6" }, // religious sites
  철: { color: "#bdb4a4" }, // railway
  구: { color: "#a8c6cc" }, // ditches
  천: { color: "#8fbcd0" }, // streams
  수: { color: "#8fbcd0" }, // water
  전: { color: "#c6d39c" }, // fields
  답: { color: "#c6d39c" },
  임: { color: "#9fbd7f" }, // woodland
  유: { color: "#b7cf8c" }, // amusement / leisure
  묘: { color: "#b9c79a" },
  default: { color: "#e2dac6" },
};
function merge(group, list, color) {
  if (!list.length) return;
  const geometry = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return mesh(group, geometry, color);
}
function clipRing(ring, bounds) {
  let points = ring.slice(0, -1);
  for (const [axis, limit, greater] of [
    [0, bounds[0][0], true],
    [0, bounds[1][0], false],
    [1, bounds[0][1], true],
    [1, bounds[1][1], false],
  ]) {
    const inside = (p) => (greater ? p[axis] >= limit : p[axis] <= limit);
    const next = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length],
        aa = inside(a),
        bb = inside(b);
      if (aa) next.push(a);
      if (aa !== bb) {
        const t = (limit - a[axis]) / (b[axis] - a[axis]);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    points = next;
  }
  return points.length >= 3 ? [...points, points[0]] : null;
}
function clipSegment(a, b, bounds) {
  let lo = 0,
    hi = 1;
  for (let axis = 0; axis < 2; axis++) {
    const d = b[axis] - a[axis];
    if (Math.abs(d) < 1e-12) {
      if (a[axis] < bounds[0][axis] || a[axis] > bounds[1][axis]) return null;
    } else {
      const t1 = (bounds[0][axis] - a[axis]) / d,
        t2 = (bounds[1][axis] - a[axis]) / d;
      lo = Math.max(lo, Math.min(t1, t2));
      hi = Math.min(hi, Math.max(t1, t2));
      if (lo > hi) return null;
    }
  }
  return [lo, hi].map((t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ]);
}
function strips(paths, width, height, project, bounds) {
  const p = [];
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const clipped = clipSegment(path[i - 1], path[i], bounds);
      if (!clipped) continue;
      const a = project(clipped[0]),
        b = project(clipped[1]),
        d = b.clone().sub(a);
      if (d.length() < 0.01) continue;
      const n = new THREE.Vector2(-d.y, d.x)
        .normalize()
        .multiplyScalar(width / 2);
      const v = [
        a.clone().add(n),
        a.clone().sub(n),
        b.clone().add(n),
        b.clone().sub(n),
      ];
      for (const j of [0, 1, 2, 2, 1, 3]) p.push(v[j].x, height, -v[j].y);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** Stylised presentation geometry. Raw GIS outlines and heights are never modified. */
export function createDiorama(origin, bounds, { administrativeBoundary } = {}) {
  const project = localProject(origin),
    root = new THREE.Group();
  const spotLight = createSpotLight(project);
  root.add(spotLight.root);
  const buildings = new THREE.Group(),
    nature = new THREE.Group(),
    roads = new THREE.Group(),
    routes = new THREE.Group(),
    ground = new THREE.Group();
  ground.name = "parcel-ground";
  root.add(ground, roads, buildings, nature, routes);
  if (stationEastRailwayInBounds(bounds))
    root.add(createStationEastRailway(project));
  const assemblyForecourt = assemblyForecourtInBounds(bounds)
    ? createAssemblyForecourt(project)
    : null;
  if (assemblyForecourt) root.add(assemblyForecourt.root);
  // A transparent receiver lets real moving shadows fall on the MapLibre map.
  // It adds no visible platform and keeps the continuous geographic ground.
  const southwest = project(bounds[0]),
    northeast = project(bounds[1]);
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(
      northeast.x - southwest.x,
      northeast.y - southwest.y,
    ).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({
      color: "#132334",
      opacity: 0.4,
      depthWrite: false,
    }),
  );
  groundShadow.name = "sun-shadow-receiver";
  groundShadow.position.set(
    (southwest.x + northeast.x) / 2,
    -0.045,
    -(southwest.y + northeast.y) / 2,
  );
  groundShadow.receiveShadow = true;
  root.add(groundShadow);
  const lighting = new THREE.Group();
  root.add(lighting);
  let roadFeatures = [],
    blocked = () => false,
    streetLights,
    environment = { lamps: 0, wet: 0, daylight: 1, cloud: 0 };
  const facadeMaterials = new Set();
  const localBoundary = administrativeBoundary
    ? {
        type: administrativeBoundary.type,
        coordinates: (administrativeBoundary.type === "Polygon"
          ? [administrativeBoundary.coordinates]
          : administrativeBoundary.coordinates
        ).map((polygon) =>
          polygon.map((ring) =>
            ring.map((point) => {
              const p = project(point);
              return [p.x, p.y];
            }),
          ),
        ),
      }
    : null;
  if (localBoundary?.type === "Polygon")
    localBoundary.coordinates = localBoundary.coordinates[0];
  const blockedLamp = (x, y) =>
    blocked(x, y) ||
    (localBoundary && !containsBuilding(localBoundary, [x, y]));
  function rebuildLights() {
    clear(lighting);
    streetLights = createStreetLights(
      layoutStreetLights(roadFeatures, project, bounds, blockedLamp),
    );
    lighting.add(streetLights.root);
    streetLights.setNight(environment.lamps);
    root.userData.streetLightCount = streetLights.root.userData.lampCount;
  }
  function setEnvironment(state) {
    environment = state;
    groundShadow.material.opacity =
      0.04 + 0.42 * state.daylight * (1 - state.cloud * 0.65);
    streetLights?.setNight(state.lamps);
    assemblyForecourt?.setEnvironment(state);
    for (const material of facadeMaterials) {
      material.emissiveIntensity =
        material.userData.daylightFill * state.daylight;
      if (material.userData.nightWindowStrength)
        material.userData.nightWindowStrength.value = state.lamps * 1.35;
      if (material.userData.nightGlass) {
        material.color
          .set(material.userData.dayGlassColor || "#3899b7")
          .lerp(new THREE.Color("#ffd69a"), state.lamps);
        material.emissive.copy(material.color);
        material.emissiveIntensity += state.lamps * 1.35;
      }
    }
    roads.traverse((o) => {
      if (o.material) o.material.roughness = 0.95 - state.wet * 0.5;
    });
  }
  // Ground is the continuous MapLibre basemap; no bounded diorama platform.
  let generation = 0,
    disposed = false;
  async function rebuild(features) {
    const token = ++generation,
      wallGeometries = [],
      roofGeometries = new Map(),
      windows = [],
      facadeBuilder = createFacadeBuilder(project);
    let facadeCount = 0,
      stationAdded = false;
    const pending = new THREE.Group();
    const disposePending = () => {
      for (const g of wallGeometries) g.dispose();
      for (const list of roofGeometries.values())
        for (const g of list) g.dispose();
      clear(pending);
    };
    const distance = new Map(
      features.map((f) => [f, project(polygons(f)[0][0][0]).lengthSq()]),
    );
    features = [...features].sort((a, b) => distance.get(a) - distance.get(b));
    let count = 0,
      sliceStart = performance.now();
    for (let i = 0; i < features.length; i++) {
      if (disposed || token !== generation) {
        disposePending();
        return false;
      }
      const feature = features[i],
        p = feature.properties;
      // Display height policy resolves official/native/estimated heights upstream.
      if (!(Number(p.renderHeightM) > 0)) continue;
      if (
        p.customModel ||
        // The station porch replaces this shallow GIS strip at the south entry.
        (p.id === "11560-7482-497560" &&
          features.some(
            (f) =>
              isStationBuilding(f.properties.id) &&
              f.properties.renderHeightM > 0,
          )) ||
        STATION_EAST_REPLACED_IDS.includes(p.id) ||
        ASSEMBLY_REPLACED_IDS.includes(p.id)
      )
        continue;
      if (isAssemblyBuilding(p.id)) {
        pending.add(createAssemblyModel(feature, project));
        count++;
        continue;
      }
      if (isStationEastBuilding(p.id)) {
        pending.add(createStationEastBuilding(feature, project));
        count++;
        continue;
      }
      if (isStationBuilding(p.id)) {
        if (!stationAdded) {
          pending.add(await createStationModel(feature, project));
          stationAdded = true;
        }
        count++;
        continue;
      }
      if (p.id === SINGIL_ID) {
        pending.add(createSingilModel(project));
        count++;
        continue;
      }
      if (p.id === TIMES_SQUARE_ID) {
        pending.add(createTimesSquareModel(project));
        count++;
        continue;
      }
      if (isKbriBuilding(p.id)) {
        pending.add(createKbriModel(project));
        count++;
        continue;
      }
      const profile = inFacadePilot(feature) ? facadeProfile(p) : null;
      if (profile) facadeCount++;
      for (const rings of polygons(feature)) {
        const shape = shapeFor(rings, project),
          height = p.renderHeightM;
        // Tiny bevels soften the miniature silhouette while keeping the original dimensions.
        const bevel = Math.min(0.22, height * 0.035);
        const body = new THREE.ExtrudeGeometry(shape, {
          depth: height - 2 * bevel,
          steps: 1,
          bevelEnabled: true,
          bevelSize: bevel,
          bevelThickness: bevel,
          bevelSegments: 1,
          curveSegments: 1,
        });
        body.rotateX(-Math.PI / 2);
        body.translate(0, bevel, 0);
        wallGeometries.push(body);
        const roof = new THREE.ShapeGeometry(shape, 1);
        roof.rotateX(-Math.PI / 2);
        roof.translate(0, height + 0.025, 0);
        const color =
          profile?.roof || DIORAMA_ROOFS[p.category] || DIORAMA_ROOFS.other;
        if (!roofGeometries.has(color)) roofGeometries.set(color, []);
        roofGeometries.get(color).push(roof);
        if (profile) {
          facadeBuilder.add(rings, height, bevel, profile);
          continue;
        }
        // Buildings outside the pilot retain the original illustrative windows.
        const ring = rings[0].slice(0, -1).map(project),
          centroid = ring
            .reduce((a, b) => a.add(b), new THREE.Vector2())
            .multiplyScalar(1 / ring.length);
        {
          for (let edge = 0; edge < ring.length; edge++) {
            const a = ring[edge],
              b = ring[(edge + 1) % ring.length],
              length = a.distanceTo(b);
            if (length < 2.4) continue;
            const dir = b.clone().sub(a).normalize(),
              normal = new THREE.Vector2(-dir.y, dir.x);
            const mid = a.clone().add(b).multiplyScalar(0.5);
            if (normal.dot(mid.clone().sub(centroid)) < 0) normal.negate();
            const floors = Math.min(7, Math.max(1, Math.floor(height / 3))),
              cols = Math.min(6, Math.floor(length / 2.4));
            for (let f = 0; f < floors; f++)
              for (let w = 0; w < cols; w++) {
                const point = a
                  .clone()
                  .lerp(b, (w + 1) / (cols + 1))
                  .addScaledVector(normal, bevel + 0.12);
                windows.push({
                  point,
                  y: ((f + 0.52) * height) / floors,
                  angle: Math.atan2(dir.y, dir.x),
                });
              }
          }
        }
      }
      count++;
      // Yield by time, not count, so the page stays responsive while building.
      if (i === 0 || performance.now() - sliceStart > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        sliceStart = performance.now();
      }
    }
    if (disposed || token !== generation) {
      disposePending();
      return false;
    }
    if (wallGeometries.length) {
      const geometry = mergeGeometries(wallGeometries, false);
      for (const item of wallGeometries) item.dispose();
      const walls = new THREE.Mesh(
        geometry,
        createFacadeMaterial({ color: "#fff5dc", roughness: 0.9 }, 0.55),
      );
      walls.name = "building-facades";
      walls.castShadow = true;
      walls.receiveShadow = true;
      pending.add(walls);
    }
    for (const [color, list] of roofGeometries) merge(pending, list, color);
    // Small spatial batches allow frustum culling. Flat panes use two triangles
    // instead of twelve per box, keeping city-wide windows affordable.
    const windowTiles = new Map();
    for (const window of windows) {
      const hash =
        Math.sin(
          window.point.x * 12.9898 + window.point.y * 78.233 + window.y * 5.3,
        ) * 43758.5453;
      window.lit = hash - Math.floor(hash) > 0.45;
      const key = `${Math.floor(window.point.x / 200)},${Math.floor(window.point.y / 200)},${window.lit}`;
      if (!windowTiles.has(key)) windowTiles.set(key, []);
      windowTiles.get(key).push(window);
    }
    for (const panes of windowTiles.values()) {
      const glass = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.85, 1.05),
        createFacadeMaterial(
          {
            color: "#3899b7",
            roughness: 0.7,
            side: THREE.DoubleSide,
          },
          0.16,
        ),
        panes.length,
      );
      glass.name = "building-windows";
      glass.material.userData.nightGlass = panes[0].lit;
      const dummy = new THREE.Object3D();
      panes.forEach(({ point, y, angle }, i) => {
        dummy.position.set(point.x, y, -point.y);
        dummy.rotation.set(0, angle, 0);
        dummy.updateMatrix();
        glass.setMatrixAt(i, dummy.matrix);
      });
      glass.instanceMatrix.needsUpdate = true;
      glass.computeBoundingSphere();
      pending.add(glass);
    }
    pending.add(facadeBuilder.build());
    clear(buildings);
    buildings.add(pending);
    facadeMaterials.clear();
    buildings.traverse((o) => {
      for (const material of [o.material].flat())
        if (material?.userData.daylightFill !== undefined)
          facadeMaterials.add(material);
    });
    setEnvironment(environment);
    root.userData.facadePilotCount = facadeCount;
    root.userData.buildingCount = count;
    blocked = streetLightBlocker(features, project);
    rebuildLights();
    builtFeatures = features;
    updateGroundDetails();
    return true;
  }
  function setRoads(features) {
    roadFeatures = features;
    clear(roads);
    const byWidth = new Map();
    for (const f of features) {
      const kind = f.properties?.class || f.properties?.highway || "";
      const width =
        Number(f.properties?.width) ||
        (/primary|trunk/.test(kind)
          ? 15
          : /secondary|tertiary/.test(kind)
            ? 10
            : /footway|path|steps/.test(kind)
              ? 2.2
              : 5.5);
      const paths =
        f.geometry.type === "LineString"
          ? [f.geometry.coordinates]
          : f.geometry.type === "MultiLineString"
            ? f.geometry.coordinates
            : [];
      if (!byWidth.has(width)) byWidth.set(width, []);
      byWidth.get(width).push(...paths);
    }
    for (const [width, paths] of byWidth) {
      const shoulder = mesh(
        roads,
        strips(paths, width + 1.4, -0.2, project, bounds),
        "#b2b99c",
      );
      shoulder.castShadow = false;
      const road = mesh(
        roads,
        strips(paths, width, -0.1, project, bounds),
        width > 8 ? "#f0e8d5" : "#e9dec5",
      );
      road.castShadow = false;
    }
    rebuildLights();
    setEnvironment(environment);
  }
  /** Cadastral parcels (지목) as ground finishes, so the flat basemap and its
   * printed labels are covered by the miniature. Finishes are illustrative. */
  let groundFeatures = [],
    builtFeatures = [],
    groundDetails = null;
  function updateGroundDetails() {
    if (groundDetails) {
      clear(groundDetails);
      root.remove(groundDetails);
      groundDetails = null;
    }
    if (!groundFeatures.length || !builtFeatures.length) return;
    groundDetails = buildGroundDetails(groundFeatures, builtFeatures, project);
    root.add(groundDetails);
    root.userData.groundTracks = groundDetails.userData.tracks;
    root.userData.parkingStalls = groundDetails.userData.stalls;
  }
  function setGround(features) {
    groundFeatures = features;
    updateGroundDetails();
    clear(ground);
    const shapes = new Map(),
      seams = [],
      lines = [];
    for (const f of features) {
      if (f.properties?.field) continue; // drawn by ground details only
      const finish = GROUND_FINISH[f.properties?.jimok] || GROUND_FINISH.default;
      for (const rings of polygons(f)) {
        const outer = clipRing(rings[0], bounds);
        if (!outer || outer.length < 4) continue;
        if (!shapes.has(finish.color)) shapes.set(finish.color, []);
        try {
          shapes
            .get(finish.color)
            .push(new THREE.ShapeGeometry(shapeFor([outer], project), 1));
        } catch {
          continue;
        }
        const target = finish.line ? lines : seams;
        for (let i = 0; i < outer.length - 1; i++) {
          const a = project(outer[i]),
            b = project(outer[i + 1]);
          target.push(a.x, -0.36, -a.y, b.x, -0.36, -b.y);
        }
      }
    }
    for (const [color, list] of shapes) {
      for (const g of list) g.rotateX(-Math.PI / 2).translate(0, -0.4, 0);
      const item = merge(ground, list, color);
      if (item) item.castShadow = false;
    }
    for (const [points, color, opacity] of [
      [seams, "#b9ae95", 0.55],
      [lines, "#ffffff", 0.9],
    ]) {
      if (!points.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      ground.add(
        new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
        ),
      );
    }
    root.userData.groundParcels = features.length;
  }
  function setRoutes(paths) {
    clear(routes);
    if (!paths.length) return;
    // Route-only connections may leave the district (e.g. Sillim). Keep the
    // environment bounds unchanged; expand clipping for route geometry only.
    const routeBounds = bounds.map((point) => [...point]);
    for (const path of paths)
      for (const point of path) {
        if (!point.every(Number.isFinite)) continue;
        for (let axis = 0; axis < 2; axis++) {
          routeBounds[0][axis] = Math.min(routeBounds[0][axis], point[axis]);
          routeBounds[1][axis] = Math.max(routeBounds[1][axis], point[axis]);
        }
      }
    // Unlit layers keep the green route visible in sunlight and shadow. Depth
    // testing still lets buildings occlude it; no line is drawn through a wall.
    for (const [index, [width, color, opacity]] of [
      // KAF green, matching the --rumah / --brand tokens.
      [8, "#1e9e55", 0.08],
      [5, "#1e9e55", 0.16],
      [2.8, "#3faf5a", 0.38],
      [1.4, "#23934a", 0.95],
      [0.45, "#e3f8e6", 1],
    ].entries()) {
      const line = new THREE.Mesh(
        strips(paths, width, 0.1 + index * 0.003, project, routeBounds),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          toneMapped: false,
          side: THREE.DoubleSide,
        }),
      );
      line.name = index === 4 ? "kaf-route-core" : "kaf-route-glow";
      line.renderOrder = 12 + index;
      routes.add(line);
    }
  }
  function setNature(features) {
    clear(nature);
    const treePoints = [],
      parkShapes = [],
      waterShapes = [];
    let parkDetail = null,
      yeouidoDetail = null;
    root.userData.yeouidoTreeCount = 0;
    let seed = 7127;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (const f of features) {
      let parkTreeCount = 0;
      for (const rings of polygons(f)) {
        const outer = clipRing(rings[0], bounds);
        if (!outer) continue;
        if (f.id === YDP_PARK.polygonId && !parkDetail) {
          parkDetail = createYeongdeungpoPark(project);
          nature.add(parkDetail.root);
        }
        if (f.id === YEOUIDO_PARK.id && !yeouidoDetail) {
          yeouidoDetail = createYeouidoPark(project);
          nature.add(yeouidoDetail.root);
        }
        const clipped = [
          outer,
          ...rings
            .slice(1)
            .map((r) => clipRing(r, bounds))
            .filter(Boolean),
        ];
        if (f.properties?.kind === "water") {
          // River surface (e.g. 샛강): no trees, drawn just above the park lawn.
          waterShapes.push(new THREE.ShapeGeometry(shapeFor(clipped, project), 1));
          continue;
        }
        parkShapes.push(new THREE.ShapeGeometry(shapeFor(clipped, project), 1));
        const xs = rings[0].map((p) => p[0]),
          ys = rings[0].map((p) => p[1]);
        const spacing = f.properties?.treeSpacing ?? 13;
        const dx = spacing / (111320 * Math.cos(origin[1] * rad)),
          dy = spacing / 111320;
        for (
          let x = Math.min(...xs) + dx / 2;
          x < Math.max(...xs) && parkTreeCount < 2000;
          x += dx
        )
          for (
            let y = Math.min(...ys) + dy / 2;
            y < Math.max(...ys) && parkTreeCount < 2000;
            y += dy
          ) {
            const point = [
              x + (random() - 0.5) * dx * 0.65,
              y + (random() - 0.5) * dy * 0.65,
            ];
            if (
              point[0] < bounds[0][0] ||
              point[0] > bounds[1][0] ||
              point[1] < bounds[0][1] ||
              point[1] > bounds[1][1]
            )
              continue;
            if (
              containsBuilding(f.geometry, point) &&
              (f.id !== YEOUIDO_PARK.id ||
                yeouidoDetail?.allowsTree(project(point))) &&
              (f.id !== YDP_PARK.polygonId ||
                parkDetail?.allowsTree(project(point)))
            ) {
              treePoints.push({
                point: project(point),
                size: 0.8 + random() * 0.6,
                color: random(),
              });
              parkTreeCount++;
              if (f.id === YEOUIDO_PARK.id) root.userData.yeouidoTreeCount++;
            }
          }
      }
    }
    for (const g of parkShapes) {
      g.rotateX(-Math.PI / 2);
      g.translate(0, -0.3, 0);
    }
    const grass = merge(nature, parkShapes, "#739c32");
    if (grass) grass.castShadow = false;
    for (const g of waterShapes) {
      g.rotateX(-Math.PI / 2);
      g.translate(0, -0.2, 0);
    }
    const water = merge(nature, waterShapes, "#4f9fc4");
    if (water) water.castShadow = false;
    if (!treePoints.length) return;
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.35, 0.5, 3.6, 6),
      new THREE.MeshStandardMaterial({ color: "#745034", roughness: 1 }),
      treePoints.length,
    );
    const crowns = new THREE.InstancedMesh(
      new THREE.SphereGeometry(2.3, 8, 6),
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }),
      treePoints.length * 3,
    );
    const dummy = new THREE.Object3D(),
      month = new Date().getMonth() + 1;
    const foliage =
      month >= 9 && month <= 11
        ? ["#6c8c28", "#b18b28", "#3f722c"]
        : ["#3c7b2a", "#72a329", "#285e31"];
    treePoints.forEach(({ point, size, color }, i) => {
      dummy.position.set(point.x, 1.6 * size, -point.y);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      for (let j = 0; j < 3; j++) {
        dummy.position.set(
          point.x + (j - 1) * 1.3 * size,
          (j === 1 ? 5.3 : 4.2) * size,
          -point.y + (j === 1 ? 0 : 0.5),
        );
        dummy.scale.set(size, size * 1.15, size);
        dummy.updateMatrix();
        crowns.setMatrixAt(i * 3 + j, dummy.matrix);
        crowns.setColorAt(
          i * 3 + j,
          new THREE.Color(foliage[Math.floor(color * foliage.length)]),
        );
      }
    });
    trunks.castShadow = true;
    crowns.castShadow = true;
    nature.add(trunks, crowns);
    root.userData.treeCount = treePoints.length;
  }
  return {
    root,
    buildings,
    nature,
    routes,
    rebuild,
    setRoads,
    setNature,
    setGround,
    setRoutes,
    setEnvironment,
    selectSpot: spotLight.select,
    animateSpot: spotLight.tick,
    selection: spotLight.root,
    dispose() {
      disposed = true;
      generation++;
      spotLight.clear();
      clear(root);
    },
  };
}
