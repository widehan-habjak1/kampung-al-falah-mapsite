import * as THREE from "three";
import native from "./stationLod4.json" with { type: "json" };
import surfaces from "./stationSurfaceStyles.json" with { type: "json" };
import { createFacadeMaterial } from "./facadeMaterial.js";
import { createFacadeTexture } from "./facadeTextures.js";

export const YEONGDEUNGPO_STATION = {
  id: "11560-18550-507350",
  retailId: "11560-22889-454581",
  annexId: "11560-20569-509287",
  overlappingId: "11560-22128-508292",
  center: [126.90752676614424, 37.51566897265528],
  modelHeightM: native.heightM,
  detailSource:
    "Bentuk dan koordinat mesh VWorld LoD4 dipertahankan. Material fasad digambar ulang dengan gaya diorama KAF berdasarkan permukaan LoD4 dan referensi foto; bukan tekstur fotografis atau survei fasad terbaru.",
  references: [native.tileUrl, ...surfaces.referencePages.map((r) => r.url)],
};
export const STATION_GIS_IDS = [
  YEONGDEUNGPO_STATION.id,
  YEONGDEUNGPO_STATION.retailId,
  YEONGDEUNGPO_STATION.annexId,
  YEONGDEUNGPO_STATION.overlappingId,
];
export const isStationBuilding = (id) => STATION_GIS_IDS.includes(id);

function surfaceMaterial(kind) {
  const glazing = kind === "glazing",
    banded = kind === "banded",
    wall = glazing || banded || kind === "stone";
  const profile = {
    key: glazing ? "office" : banded ? "school" : "civic",
    pattern: kind === "stone" ? "station-stone" : undefined,
    wall: surfaces.palette[kind],
    glass: glazing ? "#6398a8" : "#739eab",
    accent: "#c4cbbf",
  };
  const texture = wall ? createFacadeTexture(profile) : null;
  const material = createFacadeMaterial(
    {
      color: texture ? "#ffffff" : surfaces.palette[kind],
      map: texture,
      roughness: 0.88,
      metalness: 0,
      flatShading: true,
      side: THREE.DoubleSide,
    },
    wall ? 0.45 : 0.18,
  );
  material.name = `station-kaf-${kind}`;
  material.userData.stationSurface = kind;
  return material;
}

/** One native complex, with original triangle positions and bright KAF materials.
 * GIS records remain source data; their separate estimated shells are suppressed.
 * Photo pixels are not rendered and no tracks or platforms are added. */
export async function createStationModel(feature, project) {
  const root = new THREE.Group();
  root.name = "yeongdeungpo-station";
  root.userData = {
    buildingId: YEONGDEUNGPO_STATION.id,
    buildingIds: [...STATION_GIS_IDS],
    modelId: native.modelId,
    source: "VWorld LoD4 geometry / KAF procedural facade",
    tileUrl: native.tileUrl,
    heightM: native.heightM,
    baseEllipsoidM: native.baseEllipsoidM,
    detailSource: YEONGDEUNGPO_STATION.detailSource,
    rooftopTracks: false,
    facadeStyle: "kaf-lod4",
  };
  const kinds = Object.keys(surfaces.palette),
    materials = kinds.map(surfaceMaterial);
  let faceOffset = 0;
  for (const part of native.parts) {
    const positions = [],
      uv = [],
      sourceUv = [],
      normals = [];
    const kindFaces = kinds.map(() => []);
    // A fixed station axis keeps window rows continuous across adjacent triangles.
    const center = project(YEONGDEUNGPO_STATION.center),
      angle = (31 * Math.PI) / 180;
    const point = (index) => {
      const [lon, lat, h] = part.positions[index],
        p = project([lon, lat]);
      return new THREE.Vector3(p.x, h, -p.y);
    };
    for (let i = 0; i < part.indices.length; i += 3) {
      const indices = part.indices.slice(i, i + 3),
        p = indices.map(point);
      const normal = p[1]
        .clone()
        .sub(p[0])
        .cross(p[2].clone().sub(p[0]))
        .normalize();
      const kind = surfaces.styles[faceOffset++];
      if (!kinds.includes(kind))
        throw Error("Missing station surface observation");
      const localNormalX =
        normal.x * Math.cos(angle) - normal.z * Math.sin(angle);
      const localNormalZ =
        normal.x * Math.sin(angle) + normal.z * Math.cos(angle);
      for (let j = 0; j < 3; j++) {
        const v = p[j],
          x = v.x - center.x,
          z = v.z + center.y;
        const along =
          Math.abs(localNormalX) > Math.abs(localNormalZ)
            ? x * Math.sin(angle) + z * Math.cos(angle)
            : x * Math.cos(angle) - z * Math.sin(angle);
        const index = positions.length / 3;
        positions.push(...v.toArray());
        normals.push(...normal.toArray());
        uv.push(
          along / (kind === "glazing" ? 3.4 : 5.4),
          v.y / (kind === "glazing" ? 4.4 : 4.8),
        );
        sourceUv.push(...part.uv.slice(indices[j] * 2, indices[j] * 2 + 2));
        kindFaces[kinds.indexOf(kind)].push(index);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(normals, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute(
      "sourceUv",
      new THREE.Float32BufferAttribute(sourceUv, 2),
    );
    const ordered = [];
    kindFaces.forEach((indices, i) => {
      if (indices.length) {
        geometry.addGroup(ordered.length, indices.length, i);
        ordered.push(...indices);
      }
    });
    geometry.setIndex(ordered);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.name = "station-native-lod4-mesh";
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  addSignage(root, project);
  return root;
}

function addSignage(root, project) {
  // Typography sits on an existing LoD4 north-front panel; source surfaces are
  // never moved to fit a generic building. Advertising artwork is not copied.
  const part = native.parts[0];
  const a = part.positions[part.indices[46 * 3]],
    b = part.positions[part.indices[46 * 3 + 1]],
    c = part.positions[part.indices[46 * 3 + 2]];
  const points = [
    a,
    b,
    c,
    ...part.indices.slice(47 * 3, 48 * 3).map((i) => part.positions[i]),
  ];
  const vertices = points.map(([lon, lat, h]) => {
    const q = project([lon, lat]);
    return new THREE.Vector3(q.x, h, -q.y);
  });
  const normal = vertices[1]
    .clone()
    .sub(vertices[0])
    .cross(vertices[2].clone().sub(vertices[0]))
    .normalize();
  const tangent = new THREE.Vector3(normal.z, 0, -normal.x).normalize();
  const lo = Math.min(...vertices.map((p) => p.dot(tangent))),
    hi = Math.max(...vertices.map((p) => p.dot(tangent)));
  const center = vertices
    .reduce((s, p) => s.add(p), new THREE.Vector3())
    .divideScalar(vertices.length);
  const width = Math.min(hi - lo - 2, 27),
    height = 2.8;
  center.y = 57.5;
  center.addScaledVector(normal, 0.06);
  const frame = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    createFacadeMaterial({ color: "#ece8da", side: THREE.DoubleSide }, 0.45),
  );
  frame.name = "station-nameplate";
  frame.position.copy(center);
  frame.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  root.add(frame);
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#eee9db";
    ctx.fillRect(0, 0, 1536, 192);
    ctx.fillStyle = "#286381";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 76px sans-serif";
    ctx.fillText("영등포역 · YEONGDEUNGPO", 768, 70, 1450);
    ctx.font = "32px sans-serif";
    ctx.fillStyle = "#526b70";
    ctx.fillText("LOTTE DEPARTMENT STORE", 768, 147, 1300);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    frame.material.map = texture;
    frame.material.emissiveMap = texture;
    frame.material.color.set("#ffffff");
    frame.material.emissive.set("#ffffff");
    frame.material.needsUpdate = true;
  }
}
