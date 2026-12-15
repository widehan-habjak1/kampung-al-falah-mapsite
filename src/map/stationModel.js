import {
  wingSurface,
  wingUv,
  wingCoordinates,
  stationWingMaterial,
} from "./stationWings.js";
import {
  stationPlane,
  elevationUv,
  stationElevationMaterial,
  addStationTrim,
} from "./stationFacade.js";
import * as THREE from "three";
import native from "./stationLod4.json" with { type: "json" };
import surfaces from "./stationSurfaceStyles.json" with { type: "json" };
import { createFacadeMaterial } from "./facadeMaterial.js";

export const YEONGDEUNGPO_STATION = {
  id: "11560-18550-507350",
  retailId: "11560-22889-454581",
  annexId: "11560-20569-509287",
  overlappingId: "11560-22128-508292",
  center: [126.90752676614424, 37.51566897265528],
  modelHeightM: native.heightM,
  detailSource:
    "Bentuk dan koordinat mesh VWorld LoD4 dipertahankan. Material fasad digambar ulang dengan gaya diorama KAF berdasarkan permukaan LoD4 dan referensi foto; bukan tekstur fotografis atau survei fasad terbaru.",
  references: [
    native.tileUrl,
    "https://www.inews24.com/view/1859505",
    ...surfaces.referencePages.map((r) => r.url),
  ],
};
export const STATION_GIS_IDS = [
  YEONGDEUNGPO_STATION.id,
  YEONGDEUNGPO_STATION.retailId,
  YEONGDEUNGPO_STATION.annexId,
  YEONGDEUNGPO_STATION.overlappingId,
];
export const isStationBuilding = (id) => STATION_GIS_IDS.includes(id);

function surfaceMaterial(kind) {
  if (kind === "street" || kind === "rail")
    return stationElevationMaterial(kind);
  if (kind === "wings") return stationWingMaterial();
  const material = createFacadeMaterial(
    {
      color: surfaces.palette[kind],
      roughness: 0.88,
      flatShading: true,
      side: THREE.DoubleSide,
    },
    0.18,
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
  const kinds = [
      "trim",
      "garden",
      "canopy",
      "terrace",
      "street",
      "rail",
      "wings",
    ],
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
      angle = (28.1 * Math.PI) / 180;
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
      const observed = surfaces.styles[faceOffset++];
      const elevation = stationPlane(p, normal, center);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const side = normal.x * c - normal.z * s,
        facing = -normal.x * s - normal.z * c;
      const local = p.map((v) => {
        const x = v.x - center.x,
          z = v.z + center.y;
        return [x * c - z * s, -x * s - z * c, v.y];
      });
      const [u, d] = [0, 1].map(
        (j) => local.reduce((sum, v) => sum + v[j], 0) / 3,
      );
      const wing = elevation
        ? null
        : wingSurface(u, d, facing, side, faceOffset - 1, observed);
      const kind = elevation || (wing ? "wings" : observed);
      if (!kinds.includes(kind))
        throw Error("Missing station surface observation");
      if (wing)
        uv.push(
          ...wingCoordinates(
            wing,
            local.map(([u, d, h]) => wingUv(wing, u, d, h, side, facing)),
          ),
        );
      for (let j = 0; j < 3; j++) {
        const v = p[j],
          x = v.x - center.x,
          z = v.z + center.y;
        const index = positions.length / 3;
        positions.push(...v.toArray());
        normals.push(...normal.toArray());
        if (elevation) uv.push(...elevationUv(elevation, x, z, v.y));
        else if (!wing) uv.push(0, 0);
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
  addStationTrim(root, project(YEONGDEUNGPO_STATION.center));
  return root;
}

// Position-only copy for selection. A single extruded footprint would obscure
// the stepped concourse, vaulted roof and parking decks when selected.
export function stationSelectionGeometry(project) {
  const positions = [];
  for (const part of native.parts) {
    const points = part.positions.map(([lon, lat, h]) => {
      const p = project([lon, lat]);
      return [p.x, h, -p.y];
    });
    for (const i of part.indices) positions.push(...points[i]);
  }
  return new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
}
