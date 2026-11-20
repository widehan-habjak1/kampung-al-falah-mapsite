import * as THREE from "three";
import layout from "./assemblyForecourtLayout.json" with { type: "json" };
export { layout as ASSEMBLY_FORECOURT };
export function assemblyForecourtInBounds(bounds) {
  const [x, y] = layout.center;
  return (
    x >= bounds[0][0] &&
    x <= bounds[1][0] &&
    y >= bounds[0][1] &&
    y <= bounds[1][1]
  );
}
/** Satellite interpreted grounds. No changes to native building geometry/heights. */
export function createAssemblyForecourt(project) {
  const root = new THREE.Group();
  root.name = "assembly-forecourt";
  root.userData.source = layout.source;
  const point = (p, h = 0) => {
    const q = project(p);
    return new THREE.Vector3(q.x, h, -q.y);
  };
  const mat = (color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  const grass = mat("#649b38"),
    stone = mat("#d5cbb8"),
    rim = mat("#e5ddca"),
    trunk = mat("#6f5940"),
    leaf = mat("#39713d");
  function surface(coords, material, h, name) {
    const pts = coords.map((p) => point(p)),
      shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = h;
    mesh.receiveShadow = true;
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }
  layout.lawns.forEach((p, i) =>
    surface(p, grass, 0.025, `assembly-lawn-${i}`),
  );
  // Merged strips meet the circular plaza; all elevations stay at ground level.
  for (const [i, path] of layout.paths.entries())
    for (let j = 1; j < path.points.length; j++) {
      const a = point(path.points[j - 1]),
        b = point(path.points[j]);
      const length = a.distanceTo(b),
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(path.widthM, 0.055, length),
          stone,
        );
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.position.y = 0.045;
      mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      mesh.receiveShadow = true;
      mesh.name = `assembly-walk-${i}-${j}`;
      root.add(mesh);
    }
  const center = point(layout.center);
  function circle(radius, height, material, name, y) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 64),
      material,
    );
    mesh.position.copy(center);
    mesh.position.y = y;
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  circle(layout.plazaRadiusM, 0.08, stone, "assembly-circular-plaza", 0.09);
  circle(
    layout.fountainRadiusM + 0.8,
    0.55,
    rim,
    "assembly-fountain-basin",
    0.36,
  );
  const water = new THREE.MeshStandardMaterial({
    color: "#498e9b",
    roughness: 0.22,
    metalness: 0.18,
    emissive: "#347d9a",
    emissiveIntensity: 0,
  });
  circle(layout.fountainRadiusM, 0.08, water, "assembly-fountain-water", 0.66);
  circle(2.8, 0.8, rim, "assembly-fountain-center", 1.02);
  // Abstract water jets, not a reconstruction of an unverified sculptural monument.
  const jetMaterial = new THREE.MeshStandardMaterial({
    color: "#abdce0",
    transparent: true,
    opacity: 0.64,
    roughness: 0.18,
    emissive: "#7cc9db",
    emissiveIntensity: 0,
  });
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6,
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.18, 1.8, 6),
        jetMaterial,
      );
    mesh.position.set(
      center.x + Math.cos(angle) * 7.5,
      1.55,
      center.z + Math.sin(angle) * 7.5,
    );
    mesh.name = "assembly-water-jet";
    root.add(mesh);
  }
  const treePoints = layout.treeRows.flat();
  const stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.32, 3, 6),
    trunk,
    treePoints.length,
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(2.8, 1),
    leaf,
    treePoints.length,
  );
  const matrix = new THREE.Matrix4();
  treePoints.forEach((p, i) => {
    const q = point(p);
    matrix.makeTranslation(q.x, 1.5, q.z);
    stems.setMatrixAt(i, matrix);
    matrix.makeTranslation(q.x, 4.7, q.z);
    crowns.setMatrixAt(i, matrix);
  });
  stems.castShadow = crowns.castShadow = true;
  root.add(stems, crowns);
  const glow = new THREE.MeshBasicMaterial({
    color: "#ffd895",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8,
      p = new THREE.Vector3(
        center.x + Math.cos(angle) * 23.7,
        0,
        center.z + Math.sin(angle) * 23.7,
      );
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.22, 0.85, 6),
      trunk,
    );
    body.position.copy(p);
    body.position.y = 0.48;
    root.add(body);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), glow);
    light.position.copy(p);
    light.position.y = 0.97;
    root.add(light);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 16), glow);
    pool.rotation.x = -Math.PI / 2;
    pool.position.copy(p);
    pool.position.y = 0.16;
    root.add(pool);
  }
  function setEnvironment(state) {
    const night = THREE.MathUtils.clamp(state.lamps || 0, 0, 1);
    glow.opacity = night * 0.55;
    water.emissiveIntensity = night * 0.38;
    jetMaterial.emissiveIntensity = night * 0.45;
    water.roughness = 0.22 - (state.wet || 0) * 0.08;
  }
  return { root, setEnvironment };
}
