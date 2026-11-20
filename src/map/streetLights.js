import * as THREE from "three";
import { containsBuilding } from "./buildingStyle.js";

const cellSize = 40;
const key = (x, y) => `${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`;

/** Public footprint collision index in local metres, including courtyard holes. */
export function streetLightBlocker(features, project) {
  const cells = new Map();
  for (const f of features) {
    if (!["Polygon", "MultiPolygon"].includes(f.geometry?.type)) continue;
    const rings =
      f.geometry.type === "Polygon"
        ? [f.geometry.coordinates]
        : f.geometry.coordinates;
    for (const polygon of rings) {
      const coordinates = polygon.map((r) =>
        r.map((p) => {
          const v = project(p);
          return [v.x, v.y];
        }),
      );
      const xs = coordinates[0].map((p) => p[0]),
        ys = coordinates[0].map((p) => p[1]);
      const item = { type: "Polygon", coordinates };
      for (
        let x = Math.floor(Math.min(...xs) / cellSize);
        x <= Math.floor(Math.max(...xs) / cellSize);
        x++
      )
        for (
          let y = Math.floor(Math.min(...ys) / cellSize);
          y <= Math.floor(Math.max(...ys) / cellSize);
          y++
        ) {
          const k = `${x},${y}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(item);
        }
    }
  }
  return (x, y) =>
    (cells.get(key(x, y)) || []).some((g) => containsBuilding(g, [x, y]));
}

/** Illustrative poles along mapped ground-level streets, not a pole inventory. */
export function layoutStreetLights(
  features,
  project,
  bounds,
  blocked = () => false,
) {
  const lo = project(bounds[0]),
    hi = project(bounds[1]);
  const result = [],
    cells = new Map();
  function add(lamp) {
    const { x, y } = lamp;
    if (x < lo.x || x > hi.x || y < lo.y || y > hi.y || blocked(x, y)) return;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        if (
          (cells.get(key(x + dx * cellSize, y + dy * cellSize)) || []).some(
            (p) => Math.hypot(p.x - x, p.y - y) < 9,
          )
        )
          return;
    const k = key(x, y);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(lamp);
    result.push(lamp);
  }
  for (const f of features) {
    const p = f.properties || {},
      kind = p.class || p.highway || "";
    if (
      !/^(primary|secondary|tertiary|residential|service|living_street|pedestrian)(?:_link)?$/.test(
        kind,
      )
    )
      continue;
    if (
      (p.brunnel && p.brunnel !== "ground") ||
      Number(p.layer) > 0 ||
      Number(p.layer) < 0 ||
      p.access === "private"
    )
      continue;
    const width =
      Number(p.width) ||
      (/primary/.test(kind) ? 15 : /secondary|tertiary/.test(kind) ? 10 : 5.5);
    const spacing = width > 8 ? 42 : 30;
    const paths =
      f.geometry?.type === "LineString"
        ? [f.geometry.coordinates]
        : f.geometry?.type === "MultiLineString"
          ? f.geometry.coordinates
          : [];
    for (const path of paths) {
      let next = spacing / 2,
        travelled = 0,
        ordinal = 0;
      for (let i = 1; i < path.length; i++) {
        const a = project(path[i - 1]),
          b = project(path[i]);
        const length = a.distanceTo(b);
        if (length < 0.01) continue;
        const nx = -(b.y - a.y) / length,
          ny = (b.x - a.x) / length;
        for (; next <= travelled + length; next += spacing, ordinal++) {
          const t = (next - travelled) / length;
          const sides = width > 8 ? [-1, 1] : [ordinal % 2 ? -1 : 1];
          for (const side of sides) {
            const x = a.x + (b.x - a.x) * t + nx * side * (width / 2 + 0.55);
            const y = a.y + (b.y - a.y) * t + ny * side * (width / 2 + 0.55);
            // Keep both the pole and its short arm clear of the building shell.
            if (!blocked(x - nx * side, y - ny * side))
              add({
                x,
                y,
                dx: -nx * side,
                dy: -ny * side,
                height: width > 8 ? 7 : 5.2,
              });
          }
        }
        travelled += length;
      }
    }
  }
  return result;
}

export function createStreetLights(lamps) {
  const root = new THREE.Group();
  root.name = "street-lights";
  const metal = new THREE.MeshStandardMaterial({
    color: "#53656b",
    roughness: 0.65,
    metalness: 0.35,
  });
  const bulb = new THREE.MeshStandardMaterial({
    color: "#e4dfbd",
    emissive: "#ffca75",
    emissiveIntensity: 0,
    roughness: 0.4,
  });
  const halo = new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    vertexShader:
      "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}",
    fragmentShader:
      "uniform float strength; varying vec2 vUv; void main(){float r=length(vUv-.5)*2.; float a=pow(max(0.,1.-r),2.)*strength; gl_FragColor=vec4(1.,.69,.28,a*.58);}",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pole = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.075, 0.12, 1, 6),
    metal,
    lamps.length,
  );
  const arm = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    metal,
    lamps.length,
  );
  const hood = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.15, 0.18, 0.55),
    metal,
    lamps.length,
  );
  const led = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.95, 0.07, 0.42),
    bulb,
    lamps.length,
  );
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    halo,
    lamps.length,
  );
  const dummy = new THREE.Object3D();
  function matrix(mesh, i, x, h, z, sx, sy, sz, rotation = 0) {
    dummy.position.set(x, h, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, rotation, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  lamps.forEach((p, i) => {
    const dx = p.dx,
      dz = -p.dy,
      z = -p.y,
      angle = Math.atan2(-dz, dx);
    matrix(pole, i, p.x, p.height / 2, z, 1, p.height, 1);
    matrix(
      arm,
      i,
      p.x + dx * 0.75,
      p.height,
      z + dz * 0.75,
      1.7,
      0.1,
      0.12,
      angle,
    );
    matrix(hood, i, p.x + dx * 1.5, p.height, z + dz * 1.5, 1, 1, 1, angle);
    matrix(
      led,
      i,
      p.x + dx * 1.5,
      p.height - 0.12,
      z + dz * 1.5,
      1,
      1,
      1,
      angle,
    );
    matrix(
      pools,
      i,
      p.x + dx * 2,
      0.04,
      z + dz * 2,
      p.height * 2.4,
      1,
      p.height * 2.4,
    );
  });
  for (const mesh of [pole, arm, hood, led, pools]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  pools.renderOrder = 5;
  pools.visible = false;
  root.userData.lampCount = lamps.length;
  return {
    root,
    setNight(strength) {
      bulb.emissiveIntensity = strength * 4;
      halo.uniforms.strength.value = strength * 1.25;
      pools.visible = strength > 0.001;
    },
  };
}
