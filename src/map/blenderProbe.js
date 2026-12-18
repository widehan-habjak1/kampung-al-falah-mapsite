import { Box3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import url from "../../blender/probe.glb?url";
import { localProject } from "./diorama.js";

export async function attachProbe(root, origin, signal, repaint) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const meshes = [];
  scene.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  function release() {
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  if (signal.aborted) return release();
  const bounds = new Box3().setFromObject(scene);
  const size = bounds.getSize(new Vector3());
  const gold = meshes.find((m) => m.material.name === "North Gold");
  if (!scene.getObjectByName("PKAF_Probe_North") ||
      size.distanceTo(new Vector3(2, 3, 4)) > 0.001 ||
      Math.abs(bounds.min.y) > 0.001 || !gold ||
      Math.abs(new Box3().setFromObject(gold).max.z + 2) > 0.001) {
    release();
    throw new Error("Invalid probe dimensions, pivot or north face");
  }
  // Deliberate clearance above the map for calibration only.
  const xy = localProject(origin)([126.91495, 37.5132]);
  scene.position.set(xy.x, 30, -xy.y);
  for (const mesh of meshes) {
    mesh.onAfterRender = (renderer, _scene, _camera, _geometry, material) => {
      if (material !== mesh.material) return;
      console.info("PKAF probe rendered", JSON.stringify({
        position: scene.position.toArray(), size: size.toArray(),
        north: "-Z", material: material.name,
      }));
      mesh.onAfterRender = () => {};
    };
  }
  root.add(scene);
  repaint();
}
