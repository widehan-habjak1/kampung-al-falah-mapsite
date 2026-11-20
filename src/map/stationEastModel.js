import * as THREE from "three";
import native from "./stationEastLod4.json" with { type: "json" };
import features from "./stationEastFeatures.json" with { type: "json" };
import rail from "./stationEastRailway.json" with { type: "json" };
import { createFacadeTexture } from "./facadeTextures.js";
import { createFacadeMaterial } from "./facadeMaterial.js";
export const stationEastFeatures = features;
export const STATION_EAST_REPLACED_IDS = [
  "11560-21140-509140",
  "11560-7670-497035",
];
export const isStationEastBuilding = (id) =>
  native.parts.some((p) => p.featureId === id);
export function createStationEastBuilding(feature, project) {
  const part = native.parts.find((p) => p.featureId === feature.properties.id);
  if (!part) throw Error("Unknown east-station native model");
  const root = new THREE.Group();
  root.name = `larpark-${part.label}`;
  root.userData = {
    modelId: part.modelId,
    buildingId: part.featureId,
    heightM: part.heightM,
    source: native.source,
    facadeStyle: "kaf-lod4",
  };
  const kinds = ["roof", "trim", "wall", "blank", "accent"];
  const colors = {
    roof: "#b9c2c1",
    trim: "#e9e8df",
    wall: "#eeeae0",
    blank: "#d2d7d5",
    accent: "#c88d6b",
  };
  const materials = kinds.map((kind) => {
    const glazed = kind === "wall" || kind === "accent";
    const texture = glazed
      ? createFacadeTexture({
          key: "apartment",
          wall: colors[kind],
          glass: "#75a3b4",
          accent: kind === "accent" ? "#c89071" : "#c7cecc",
        })
      : null;
    const material = createFacadeMaterial(
      {
        color: texture ? "#ffffff" : colors[kind],
        map: texture,
        roughness: 0.9,
        flatShading: true,
        side: THREE.DoubleSide,
      },
      glazed ? 0.45 : 0.28,
    );
    material.name = `larpark-${kind}`;
    return material;
  });
  const vertices = [],
    uv = [],
    normal = [],
    sourceUv = [],
    indices = kinds.map(() => []);
  const center = project(part.positions[0]),
    angle = (31 * Math.PI) / 180;
  for (let i = 0; i < part.indices.length; i += 3) {
    const face = part.indices.slice(i, i + 3),
      v = face.map((j) => {
        const [lon, lat, h] = part.positions[j],
          p = project([lon, lat]);
        return new THREE.Vector3(p.x, h, -p.y);
      });
    const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize();
    const nx = n.x * Math.cos(angle) - n.z * Math.sin(angle),
      nz = n.x * Math.sin(angle) + n.z * Math.cos(angle);
    const kind = part.surfaceStyles[i / 3],
      bucket = kinds.indexOf(kind);
    if (bucket < 0) throw Error("Missing facade interpretation");
    for (let j = 0; j < 3; j++) {
      const p = v[j],
        x = p.x - center.x,
        z = p.z + center.y;
      const along =
        Math.abs(nx) > Math.abs(nz)
          ? x * Math.sin(angle) + z * Math.cos(angle)
          : x * Math.cos(angle) - z * Math.sin(angle);
      indices[bucket].push(vertices.length / 3);
      vertices.push(...p.toArray());
      normal.push(...n.toArray());
      uv.push(along / 3.2, p.y / 3.3);
      sourceUv.push(...part.uv.slice(face[j] * 2, face[j] * 2 + 2));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("sourceUv", new THREE.Float32BufferAttribute(sourceUv, 2));
  const order = [];
  indices.forEach((ids, i) => {
    if (ids.length) {
      g.addGroup(order.length, ids.length, i);
      order.push(...ids);
    }
  });
  g.setIndex(order);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, materials);
  mesh.name = "larpark-native-lod4";
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  return root;
}

export function stationEastRailwayInBounds(bounds) {
  return rail.tracks.some((t) =>
    t.some(
      ([x, y]) =>
        x >= bounds[0][0] &&
        x <= bounds[1][0] &&
        y >= bounds[0][1] &&
        y <= bounds[1][1],
    ),
  );
}
export function createStationEastRailway(project) {
  const root = new THREE.Group();
  root.name = "station-east-railway";
  root.userData = {
    source: rail.source,
    interpretation: rail.method,
    trackCount: rail.tracks.length,
    rooftopTracks: false,
  };
  const bedMaterial = new THREE.MeshStandardMaterial({
    color: "#a8aaa0",
    roughness: 1,
  });
  const railMaterial = new THREE.MeshStandardMaterial({
    color: "#87959c",
    roughness: 0.55,
    metalness: 0.35,
  });
  const points = rail.tracks.map((t) =>
    t.map((p) => {
      const q = project(p);
      return new THREE.Vector3(q.x, 0.12, -q.y);
    }),
  );
  function ribbon(line, width, offset, y) {
    const v = [];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i],
        n = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
      const q = [
        a.clone().addScaledVector(n, offset - width / 2),
        a.clone().addScaledVector(n, offset + width / 2),
        b.clone().addScaledVector(n, offset - width / 2),
        b.clone().addScaledVector(n, offset + width / 2),
      ];
      for (const j of [0, 1, 2, 1, 3, 2]) v.push(q[j].x, y, q[j].z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  }
  const sleepers = [];
  for (const line of points) {
    const bed = new THREE.Mesh(ribbon(line, 3.2, 0, 0.035), bedMaterial);
    bed.receiveShadow = true;
    root.add(bed);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(
        ribbon(line, 0.07, (side * rail.gaugeM) / 2, rail.railHeightM),
        railMaterial,
      );
      m.name = "ground-rail";
      root.add(m);
    }
    const curve = new THREE.CurvePath();
    for (let i = 1; i < line.length; i++)
      curve.add(new THREE.LineCurve3(line[i - 1], line[i]));
    const count = Math.floor(curve.getLength() / 0.8);
    for (let i = 0; i < count; i++)
      sleepers.push({
        p: curve.getPoint(i / count),
        dir: curve.getTangent(i / count),
      });
  }
  const ties = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.35, 0.08, 0.2),
      new THREE.MeshStandardMaterial({ color: "#7d8077", roughness: 1 }),
      sleepers.length,
    ),
    dummy = new THREE.Object3D();
  for (let i = 0; i < sleepers.length; i++) {
    const { p, dir } = sleepers[i];
    dummy.position.copy(p).setY(0.07);
    dummy.quaternion.setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-dir.z, 0, dir.x).normalize(),
    );
    dummy.updateMatrix();
    ties.setMatrixAt(i, dummy.matrix);
  }
  ties.name = "rail-sleepers";
  ties.receiveShadow = true;
  root.add(ties);
  const poleMat = new THREE.MeshStandardMaterial({
    color: "#758b87",
    roughness: 0.9,
  });
  function beam(a, b, r = 0.1) {
    const d = b.clone().sub(a);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, d.length(), 5),
      poleMat,
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d.normalize(),
    );
    mesh.castShadow = true;
    root.add(mesh);
  }
  const paths = points.map((line) => {
    const c = new THREE.CurvePath();
    for (let i = 1; i < line.length; i++)
      c.add(new THREE.LineCurve3(line[i - 1], line[i]));
    return c;
  });
  for (const t of rail.gantryStations) {
    const a = paths[0].getPoint(t),
      b = paths.at(-1).getPoint(t),
      across = b.clone().sub(a).normalize();
    a.addScaledVector(across, -2);
    b.addScaledVector(across, 2);
    beam(a.clone().setY(0.05), a.clone().setY(6.4));
    beam(b.clone().setY(0.05), b.clone().setY(6.4));
    beam(a.clone().setY(6.4), b.clone().setY(6.4), 0.08);
  }
  return root;
}
