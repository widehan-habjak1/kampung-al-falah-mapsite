import * as THREE from "three";

// Prototypes come from blender/scripts/singil_streetscape.py. The compact layout
// [kindIndex, east, north, yaw] lives in the GLB scene extras so the asset stays
// self-contained. Coordinates share the singil-lane origin (mosque ENU frame).
const VARIES = new Set(["tree", "bush", "flowers"]);

// Fase 7 LOD: decorative layers are a few pixels wide below this zoom, so they are
// skipped entirely (no draw calls, no shadow pass). Buildings are never culled here
// because their GIS counterparts are suppressed while a Blender block is loaded.
export const DETAIL_MIN_ZOOM = 15.5;
export function applyDetailLevel(root, zoom) {
  const show = zoom >= DETAIL_MIN_ZOOM;
  if (!root || root.userData.detailShown === show) return show;
  root.userData.detailShown = show;
  for (const child of root.children) {
    if (child.userData.detail) child.visible = show;
    // Far away, block shadows are sub-pixel but still cost one shadow draw each.
    if (child.userData.blockSet)
      for (const mesh of child.children) if (mesh.isMesh) mesh.castShadow = show;
  }
  return show;
}

export function parseStreetscape(userData) {
  const kinds = userData?.streetKinds;
  const rows = JSON.parse(userData?.streetscape || "[]");
  if (!Array.isArray(kinds) || !kinds.length) return [];
  return rows
    .filter(
      (r) =>
        Array.isArray(r) &&
        kinds[r[0]] &&
        r.slice(1).every((v) => Number.isFinite(v)),
    )
    .map(([k, x, y, a]) => ({ kind: kinds[k], x, y, a }));
}

// Small deterministic size jitter so repeated vegetation does not look stamped.
function jitter(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return 0.88 + (s - Math.floor(s)) * 0.24;
}

export function instanceStreetscape(prototypes, placements) {
  const group = new THREE.Group();
  group.name = "singil-streetscape";
  const byKind = new Map();
  placements.forEach((p, i) => {
    if (!byKind.has(p.kind)) byKind.set(p.kind, []);
    byKind.get(p.kind).push({ ...p, i });
  });
  const dummy = new THREE.Object3D();
  const counts = {};
  for (const proto of prototypes) {
    const kind = proto.userData.streetKind;
    const list = byKind.get(kind);
    if (!list?.length) continue;
    counts[kind] = list.length;
    proto.updateMatrixWorld(true);
    const base = new THREE.Matrix4().copy(proto.matrixWorld).invert();
    const meshes = [];
    proto.traverse((m) => m.isMesh && meshes.push(m));
    for (const mesh of meshes) {
      const local = base.clone().multiply(mesh.matrixWorld);
      const inst = new THREE.InstancedMesh(
        mesh.geometry,
        mesh.material,
        list.length,
      );
      inst.name = `street-${kind}`;
      inst.userData.streetKind = kind;
      list.forEach((p, j) => {
        dummy.position.set(p.x, 0, -p.y);
        dummy.rotation.set(0, p.a, 0);
        dummy.scale.setScalar(VARIES.has(kind) ? jitter(p.i) : 1);
        dummy.updateMatrix();
        inst.setMatrixAt(j, dummy.matrix.clone().multiply(local));
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = kind === "tree" || kind === "pole" || kind === "fence";
      inst.receiveShadow = true;
      // Decorative layer: clicks pass through to buildings below.
      inst.raycast = () => {};
      group.add(inst);
    }
  }
  group.userData.counts = counts;
  group.userData.detail = true;
  return group;
}

export async function loadStreetscape() {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}models/mosque/singil-streetscape.glb`,
  );
  const placements = parseStreetscape(gltf.scene.userData);
  const prototypes = gltf.scene.children.filter((o) => o.userData.streetKind);
  const group = instanceStreetscape(prototypes, placements);
  // Prototype geometries/materials are shared with the instances; drop only nodes.
  gltf.scene.clear();
  return group;
}
