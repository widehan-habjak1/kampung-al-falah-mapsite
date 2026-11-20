import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// GIS fixes the perimeter and placement. The southwest street face and the
// architectural details interpret the user's VWorld/photo references, not a survey.
export function mosqueExteriorFrame(feature, origin) {
  const rad = Math.PI / 180,
    R = 6378137;
  const my = (v) => R * Math.log(Math.tan(Math.PI / 4 + (v * rad) / 2));
  const ring = feature.geometry.coordinates[0]
    .slice(0, -1)
    .map(
      ([lon, lat]) =>
        new THREE.Vector3(
          R * (lon - origin[0]) * rad * Math.cos(origin[1] * rad),
          0,
          -(my(lat) - my(origin[1])) * Math.cos(origin[1] * rad),
        ),
    );
  let direction = new THREE.Vector3(1, 0, 0),
    longest = 0;
  for (let i = 0; i < ring.length; i++) {
    const edge = ring[(i + 1) % ring.length].clone().sub(ring[i]);
    if (edge.length() > longest) {
      longest = edge.length();
      direction = edge.normalize();
    }
  }
  if (direction.x < 0) direction.negate();
  const normal = new THREE.Vector3(-direction.z, 0, direction.x);
  const projected = ring.map((p) => [p.dot(direction), p.dot(normal)]);
  const mid =
    (Math.min(...projected.map((p) => p[0])) +
      Math.max(...projected.map((p) => p[0]))) /
    2;
  const front = Math.max(...projected.map((p) => p[1]));
  return {
    direction,
    normal,
    position: direction
      .clone()
      .multiplyScalar(mid)
      .addScaledVector(normal, front),
    points: projected.map(([x, z]) => [x - mid, z - front]),
  };
}

/** Exact GIS shell with photo-interpreted, street-facing architectural details. */
export function createMosqueExterior(feature, origin, textures = {}) {
  const height = feature.properties.heightM;
  if (!(height > 0)) throw Error("Mosque height required");
  const root = new THREE.Group();
  root.name = "masjid-al-falah-exterior";
  const frame = mosqueExteriorFrame(feature, origin),
    points = frame.points;
  root.position.copy(frame.position);
  root.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      frame.direction,
      new THREE.Vector3(0, 1, 0),
      frame.normal,
    ),
  );
  const materials = new Map();
  function material(color, map) {
    const key = color + (map?.uuid || "");
    if (!materials.has(key))
      materials.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          map: map || null,
          roughness: 0.88,
        }),
      );
    return materials.get(key);
  }
  function part(name) {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    return g;
  }
  function box(parent, w, h, d, x, y, z, color, map) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      material(color, map),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function span(parent, a, b, y, w, h, color) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mesh = box(
      parent,
      length,
      h,
      w,
      (a[0] + b[0]) / 2,
      y,
      (a[1] + b[1]) / 2,
      color,
    );
    mesh.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    return mesh;
  }
  const shell = part("mosque-gis-shell"),
    roof = part("mosque-stepped-roof");
  const shape = new THREE.Shape(
    points.map(([x, z]) => new THREE.Vector2(x, -z)),
  );
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height - 0.32,
    bevelEnabled: false,
    steps: 1,
    UVGenerator: {
      generateTopUV(g, v, a, b, c) {
        return [a, b, c].map((i) => new THREE.Vector2(v[i * 3], v[i * 3 + 1]));
      },
      generateSideWallUV(g, v, a, b, c, d) {
        const length = Math.hypot(
          v[b * 3] - v[a * 3],
          v[b * 3 + 1] - v[a * 3 + 1],
        );
        return [
          [0, a],
          [length, b],
          [length, c],
          [0, d],
        ].map(([u, i]) => new THREE.Vector2(u / 1.04, v[i * 3 + 2] / 1.04));
      },
    },
  });
  geom.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(geom, [
    material("#abc0ad"),
    material(textures.brick ? "#ffffff" : "#944e3e", textures.brick),
  ]);
  body.name = "mosque-footprint-volume";
  body.castShadow = body.receiveShadow = true;
  shell.add(body);
  // A recessed flat roof and perimeter coping preserve the six GIS corners.
  const roofGeom = new THREE.ShapeGeometry(shape);
  roofGeom.rotateX(-Math.PI / 2);
  const roofDeck = new THREE.Mesh(roofGeom, material("#b7c8b7"));
  roofDeck.position.y = height - 0.3;
  roof.add(roofDeck);
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    span(roof, a, b, height - 0.16, 0.13, 0.32, "#787d76");
    span(roof, a, b, height - 0.005, 0.19, 0.045, "#bbbcb2");
    span(shell, a, b, 0.12, 0.12, 0.24, "#b5afa2");
  }
  const facades = part("mosque-facades");
  function facade(a, b, name) {
    const f = new THREE.Group();
    f.name = name;
    const dir = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
    const normal = new THREE.Vector3(-dir.z, 0, dir.x);
    f.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    f.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(dir, new THREE.Vector3(0, 1, 0), normal),
    );
    facades.add(f);
    return { group: f, width: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  }
  function window(f, x, y, w, h, bars = false) {
    const g = new THREE.Group();
    g.name = "mosque-window";
    g.position.set(x, y, 0.055);
    f.add(g);
    // Deep dark reveals, blue-green panes, visible curtains, metal mullions/sills.
    box(g, w + 0.13, h + 0.13, 0.085, 0, 0, 0, "#423e37");
    box(g, w, h, 0.045, 0, 0, 0.054, "#839e99");
    const panes = Math.max(2, Math.round(w / 0.58));
    for (let i = 0; i < panes; i++) {
      const px = -w / 2 + (w * (i + 0.5)) / panes;
      box(
        g,
        w / panes - 0.07,
        h - 0.06,
        0.018,
        px,
        0,
        0.085,
        i % 2 ? "#bdc3b2" : "#a8b4aa",
      );
      for (let j = 0; j < 3; j++)
        box(
          g,
          0.012,
          h - 0.08,
          0.012,
          px + (((j - 1) * w) / panes) * 0.22,
          0,
          0.1,
          "#d4d3c0",
        );
    }
    for (let i = 0; i <= panes; i++)
      box(
        g,
        0.038,
        h + 0.05,
        0.08,
        -w / 2 + (i * w) / panes,
        0,
        0.13,
        "#323c39",
      );
    for (const yy of [-h / 2, h / 2])
      box(g, w + 0.08, 0.042, 0.09, 0, yy, 0.13, "#414b44");
    box(g, w + 0.22, 0.065, 0.22, 0, -h / 2 - 0.09, 0.07, "#c4c1b1");
    if (bars) {
      for (let x = -w / 2 + 0.07; x < w / 2; x += 0.17)
        box(g, 0.019, h + 0.05, 0.025, x, 0, 0.2, "#54594f");
      box(g, w, 0.025, 0.03, 0, -0.08, 0.21, "#54594f");
    }
    return g;
  }
  function door(f, x, w, color) {
    const g = new THREE.Group();
    g.name = "mosque-door";
    g.position.set(x, 0, 0.06);
    f.add(g);
    box(g, w + 0.12, 2.05, 0.12, 0, 1.1, 0, "#4d514a");
    box(g, w, 1.97, 0.065, 0, 1.1, 0.09, color);
    box(g, 0.035, 0.17, 0.08, w * 0.31, 1.04, 0.15, "#e3dfce");
    box(g, w + 0.28, 0.12, 0.45, 0, 0.09, 0.12, "#b6b2a5");
    return g;
  }
  // The longest edge is the rear wall. The two southwest edges face the lane:
  // the shorter service wing is recessed ~1 m in the official polygon.
  const frontEdges = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (
      length > 3 &&
      Math.abs(b[1] - a[1]) / length < 0.15 &&
      (a[1] + b[1]) / 2 > -2
    )
      frontEdges.push([a, b]);
  }
  frontEdges.sort(
    (a, b) => Math.min(a[0][0], a[1][0]) - Math.min(b[0][0], b[1][0]),
  );
  for (let i = 0; i < frontEdges.length; i++) {
    let [a, b] = frontEdges[i];
    if (a[0] > b[0]) [a, b] = [b, a];
    const { group: f, width: w } = facade(
      a,
      b,
      i === 0 ? "mosque-main-street-facade" : "mosque-service-facade",
    );
    span(shell, a, b, height / 2, 0.12, 0.09, "#bb9680");
    if (i === 0) {
      door(f, -w * 0.41, 0.86, "#c8cecb");
      window(f, -w * 0.23, 1.32, 1.32, 1.35);
      window(f, w * 0.06, 1.32, 2.5, 1.35);
      window(f, w * 0.38, 1.32, 1.35, 1.5, true);
      for (const [x, ww] of [
        [-0.33, 2.2],
        [0, 2.65],
        [0.35, 1.8],
      ])
        window(f, w * x, 3.83, ww, 1.38);
      const signW = w * 0.83;
      const sign = box(
        f,
        signW,
        0.65,
        0.18,
        w * 0.06,
        2.67,
        0.2,
        "#ffffff",
        textures.sign,
      );
      sign.name = "mosque-al-falah-sign";
      if (textures.logo)
        box(
          f,
          0.48,
          0.48,
          0.018,
          w * 0.06 + signW * 0.43,
          2.67,
          0.303,
          "#ffffff",
          textures.logo,
        );
      box(f, 0.065, height - 0.25, 0.07, w * 0.49, height / 2, 0.18, "#d6d6ca");
      for (const yy of [1.95, 2.83, 4.3])
        box(f, 0.14, 0.05, 0.12, w * 0.49, yy, 0.18, "#aaada0");
    } else {
      door(f, w * 0.24, 1.03, "#c3ceca");
      window(f, -w * 0.22, 1.31, 1.13, 1.42, true);
      window(f, -w * 0.17, 3.82, 1.85, 1.32);
      box(f, w * 0.88, 0.55, 0.12, 0, 2.66, 0.12, "#ffffff", textures.service);
      // Small entrance canopy and a setback upper terrace, as seen in VWorld.
      const canopy = box(f, 1.4, 0.075, 0.62, w * 0.24, 2.25, 0.32, "#829992");
      canopy.rotation.x = 0.12;
      box(f, w * 0.94, 0.085, 0.21, 0, 3.04, 0.05, "#bbb9ac");
    }
  }
  // Back and end elevations remain detailed when orbiting around the mosque.
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (frontEdges.some((edge) => edge.includes(a) && edge.includes(b)))
      continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 2) continue;
    // Input ring is clockwise in local x/z, so reverse for outward +z normals.
    const { group: f } = facade(b, a, "mosque-rear-side-facade");
    const count = Math.max(1, Math.floor(length / 3.5));
    for (let j = 0; j < count; j++)
      for (const y of [1.33, 3.82])
        window(
          f,
          -length / 2 + (length * (j + 0.5)) / count,
          y,
          Math.min(1.6, (length / count) * 0.57),
          1.25,
          j === count - 1,
        );
  }
  const utility = part("mosque-roof-utility");
  const minX = Math.min(...points.map((p) => p[0])),
    maxX = Math.max(...points.map((p) => p[0]));
  // Low rooftop housings are photo interpretation; keep inside the assumed 5 m envelope.
  box(utility, 2.1, 0.26, 0.7, maxX - 3.0, height - 0.14, -2.35, "#e0e1d7");
  box(utility, 1.05, 0.21, 0.65, minX + 1.4, height - 0.15, -4.9, "#cbd0c3");
  // Hundreds of curtain folds and bars share a handful of draw calls. Keep the
  // named window anchors for inspection without making each fold a render pass.
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(),
    batches = new Map(),
    panes = [];
  root.traverse((o) => {
    if (o.name === "mosque-window") panes.push(o);
  });
  for (const pane of panes)
    for (const mesh of [...pane.children]) {
      if (!mesh.geometry) continue;
      const geometry = mesh.geometry
        .clone()
        .applyMatrix4(
          new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld),
        );
      if (!batches.has(mesh.material)) batches.set(mesh.material, []);
      batches.get(mesh.material).push(geometry);
      pane.remove(mesh);
      mesh.geometry.dispose();
    }
  const glazing = part("mosque-window-details");
  for (const [mat, geometries] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), mat);
    mesh.receiveShadow = true;
    glazing.add(mesh);
    geometries.forEach((g) => g.dispose());
  }
  root.userData = {
    assumedHeightM: height,
    footprintSource: feature.properties.footprintSource,
    geometrySource:
      "Unchanged VWorld GIS perimeter; recessed service wing retained",
    facadeSource:
      "User street photographs, VWorld screenshot and supplied 3D reference; interpreted details, not surveyed",
    frontDirection: "southwest street",
    floorPlanSource: "User Planner 5D screenshots, 2026-10-21",
  };
  return root;
}
