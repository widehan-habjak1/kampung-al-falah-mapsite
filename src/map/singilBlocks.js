// Every neighbourhood GLB shares the mosque's projected origin and is parented to the lane.
// "singil" covers 200 m around the mosque, "daesin" 110 m around Daesin Market.
export const BLOCK_SETS = ["singil", "daesin"];
export const MASONRY_LIFT = 1.55;
export const BLOCK_MAX_HEIGHT_M = 17;
export const BLOCK_MAX_SPAN_M = 28;
/** Small masonry buildings only; larger ones fall back to the GIS miniature. */
export function keepBlenderBlock(heightM, spanM) {
  return heightM <= BLOCK_MAX_HEIGHT_M && spanM <= BLOCK_MAX_SPAN_M;
}
export async function loadSingilBlocks(name = "singil") {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { scene } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}models/mosque/${name}-blocks.glb`,
  );
  const buildings = new Map();
  const materials = new Set();
  for (const mesh of [...scene.children]) {
    const { laneId, heightM, shellTriangles } = mesh.userData;
    if (!mesh.isMesh) continue;
    mesh.receiveShadow = true;
    if (!laneId) continue;
    if (
      !(
        heightM > 0 &&
        shellTriangles > 0 &&
        3 * shellTriangles <= mesh.geometry.index?.count
      ) ||
      buildings.has(laneId)
    ) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      continue;
    }
    // One brick texture suits houses and shops; on towers and long blocks it
    // reads as blank brick walls. Those keep the windowed GIS facade instead.
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    if (!keepBlenderBlock(heightM, span)) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      continue;
    }
    buildings.set(laneId, mesh);
    mesh.castShadow = true;
    const m = mesh.material;
    if (materials.has(m)) continue;
    materials.add(m);
    if (m.map) m.map.anisotropy = 4;
    // The baked Blender masonry reads too dark next to the GIS diorama; lift
    // the albedo (Three colours are unclamped) instead of re-exporting.
    m.color.setScalar(MASONRY_LIFT);
    m.emissive.set("#ffd39c");
    m.addEventListener("dispose", function release() {
      m.removeEventListener("dispose", release);
      m.emissiveMap?.dispose();
    });
  }
  scene.name = `${name}-blocks`;
  scene.userData.blockSet = true;
  scene.userData.setDaylight = (daylight) => {
    for (const material of materials)
      material.emissiveIntensity = 0.82 * (1 - daylight);
  };
  scene.userData.setDaylight(1);
  return { scene, buildings };
}

export function blockView(view, mesh) {
  if (!mesh || view.properties.customModel) return view;
  const { heightM, modelId } = mesh.userData;
  return {
    ...view,
    properties: {
      ...view.properties,
      customModel: true,
      lanePart: "Singil",
      renderHeightM: heightM,
      heightKind: "vworld-3d-model",
      heightEstimated: false,
      heightEstimateBasis: null,
      singilModelId: modelId,
    },
  };
}

// Export order places the original LoD4 triangles before all decorative panels.
export function blockShell(mesh, offset) {
  const geometry = mesh.geometry.clone();
  geometry.setIndex(
    Array.from(
      geometry.index.array.subarray(0, 3 * mesh.userData.shellTriangles),
    ),
  );
  return geometry.translate(offset.x, offset.y, offset.z);
}

// Merge several block sets into one lookup; the first set wins on duplicate IDs.
export function mergeBlockSets(sets) {
  const loaded = sets.filter(Boolean);
  if (!loaded.length) return null;
  const buildings = new Map();
  for (const set of loaded)
    for (const [id, mesh] of set.buildings) if (!buildings.has(id)) buildings.set(id, mesh);
  return {
    scenes: loaded.map((set) => set.scene),
    buildings,
    setDaylight: (daylight) =>
      loaded.forEach((set) => set.scene.userData.setDaylight(daylight)),
  };
}
