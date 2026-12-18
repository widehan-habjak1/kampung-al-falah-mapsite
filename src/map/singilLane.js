import annex from "./mosqueAnnex.json" with { type: "json" };
import native from "./mosqueLod4.json" with { type: "json" };
import { localProject } from "./diorama.js";
import { clipShopRow } from "./mosqueAnnex.js";

export const westRow = "11560-20990-508675";
const westEdge = [
  [126.9146280731, 37.5132370232],
  [126.9146651477, 37.5132652079],
];
const parts = {
  West: {
    id: "vworld-41920990",
    height: 6.74,
    ring: [
      westEdge[0],
      [126.9146763648, 37.5131965161],
      [126.914713089, 37.513224137],
      westEdge[1],
    ],
  },
  East: {
    id: annex.sharedBuildingId,
    height: annex.heightM,
    ring: [
      annex.footprint[1],
      [126.9148523979, 37.5130355867],
      [126.9148979563, 37.5130699684],
      annex.footprint[2],
    ],
  },
  South: { id: "11560-21976-507828", height: 11.78 },
};
const byId = new Map(
  Object.entries(parts).map(([name, p]) => [p.id, { name, ...p }]),
);

// One GIS polygon covers several independent volumes west of the mosque.
export function laneFeature(feature) {
  const id = feature.properties.id;
  if (id === westRow)
    return {
      ...feature,
      geometry: clipShopRow(feature.geometry, westEdge[1], westEdge[0]),
    };
  const part = byId.get(id);
  if (!part) return feature;
  const estimated = part.name === "East";
  return {
    ...feature,
    geometry: part.ring
      ? { type: "Polygon", coordinates: [[...part.ring, part.ring[0]]] }
      : feature.geometry,
    properties: {
      ...feature.properties,
      customModel: true,
      renderHeightM: part.height,
      heightKind: estimated ? "estimated-photo" : "vworld-3d-model",
      heightEstimated: estimated,
      heightEstimateBasis: estimated ? "Kakao Roadview · 2026-08" : null,
      lanePart: part.name,
    },
  };
}

export function westFeature(source) {
  return laneFeature({
    type: "Feature",
    properties: { id: parts.West.id, address: source.properties.address },
  });
}

// A decorative road layer must never intercept a click on a building.
export async function loadPaving() {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { scene } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}models/mosque/singil-paving.glb`,
  );
  scene.name = "singil-paving";
  scene.userData.detail = true;
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
  });
  return scene;
}

export async function loadLane(origin) {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { scene } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}models/mosque/singil-lane.glb`,
  );
  const p = localProject(origin)(native.origin);
  scene.position.set(p.x, 0, -p.y);
  scene.name = "singil-lane";
  const windows = new Set();
  for (const group of scene.children) {
    const part = parts[group.userData.part];
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (part) mesh.userData.laneId = part.id;
      mesh.castShadow = !!part;
      mesh.receiveShadow = true;
      const m = mesh.material;
      if (m.map) m.map.anisotropy = 4;
      // Same lift as the neighbourhood blocks so the lane does not look burnt.
      if (m.map && m.name.startsWith("Masonry") && !m.userData.lifted) {
        m.color.setScalar(1.55);
        m.userData.lifted = true;
      }
      if (m.name.startsWith("Clay") && !m.userData.lifted) {
        m.color.lerp(new m.color.constructor("#c46a4a"), 0.6);
        m.userData.lifted = true;
      }
      if (m.name.startsWith("Lit")) {
        m.emissive.set("#ffd49c");
        m.emissiveIntensity = 0;
        windows.add(m);
      }
    });
  }
  scene.userData.setDaylight = (daylight) => {
    for (const m of windows) m.emissiveIntensity = 0.56 * (1 - daylight);
  };
  return scene;
}
