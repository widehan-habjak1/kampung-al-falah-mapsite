import native from "./mosqueLod4.json" with { type: "json" };
import { localProject } from "./diorama.js";

export const MOSQUE_HEIGHT = Number(native.heightM.toFixed(2));

export async function loadMosque(origin) {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { scene } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}models/mosque/al-falah.glb`,
  );
  const p = localProject(origin)(native.origin);
  scene.position.set(p.x, 0, -p.y);
  scene.name = "masjid-al-falah-exterior";
  const curtains = new Set();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    const m = mesh.material;
    if (m.name.startsWith("Linen")) {
      m.emissive.set("#ffd088");
      curtains.add(m);
    }
    if (m.map) m.map.anisotropy = 4;
    if (m.name.startsWith("AlFalahSign")) {
      m.emissiveMap = m.map;
      m.emissive.setScalar(0.35);
    }
  });
  scene.userData.setDaylight = (daylight) => {
    for (const m of curtains) m.emissiveIntensity = 0.62 * (1 - daylight);
  };
  scene.userData.setDaylight(1);
  return scene;
}

// The entrance occupies part of a shared GIS row. Pick the loaded meshes
// (including nested GLTF primitives) instead of the polygon under the cursor.
export function hitsMosque(ray, model, blockers = []) {
  if (!model?.visible || model.parent?.visible === false) return false;
  const [hit] = ray.intersectObject(model, true);
  if (!hit) return false;
  const limit = ray.far;
  try {
    ray.far = hit.distance;
    return !blockers.some(group =>
      group?.visible && ray.intersectObject(group, true).length > 0
    );
  } finally {
    ray.far = limit;
  }
}
