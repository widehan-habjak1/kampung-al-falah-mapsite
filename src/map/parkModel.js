import * as THREE from "three";
import layout from "./parkLayout.json" with { type: "json" };
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const YDP_PARK = {
  polygonId: "reference-yeongdeungpo-park",
  center: [126.91089843287602, 37.515286369386324],
  bearing: 31,
};

export function parkLocalCoordinates([lon, lat]) {
  const R = 6378137,
    rad = Math.PI / 180,
    cos = Math.cos(YDP_PARK.center[1] * rad);
  const merc = (v) => R * Math.log(Math.tan(Math.PI / 4 + (v * rad) / 2));
  const east = R * (lon - YDP_PARK.center[0]) * rad * cos;
  const north = (merc(lat) - merc(YDP_PARK.center[1])) * cos;
  const a = YDP_PARK.bearing * rad;
  return [
    east * Math.cos(a) + north * Math.sin(a),
    east * Math.sin(a) - north * Math.cos(a),
  ];
}
for (const [name, landmark] of Object.entries(layout.landmarks))
  YDP_PARK[name] = parkLocalCoordinates(landmark.coordinates);
const relativeAngle = (bearing) =>
  THREE.MathUtils.degToRad(bearing - YDP_PARK.bearing);

/** Image-aligned landscape layout from the user's map reference, not a survey.
 * Existing park polygon, grass material and rounded-tree style stay in diorama.js.
 */
export function createYeongdeungpoPark(project) {
  const root = new THREE.Group();
  root.name = "yeongdeungpo-park-details";
  const center = project(YDP_PARK.center),
    angle = THREE.MathUtils.degToRad(YDP_PARK.bearing);
  root.position.set(center.x, 0, -center.y);
  root.rotation.y = angle;
  root.userData.source =
    "Posisi fasilitas disejajarkan dari foto peta dengan acuan GIS; bukan survei fasilitas";
  const parts = new Map();
  let part;
  function section(name, position = null, bearing = YDP_PARK.bearing) {
    part = new THREE.Group();
    part.name = name;
    if (position) part.position.set(position[0], 0, position[1]);
    part.rotation.y = relativeAngle(bearing);
    root.add(part);
    parts.set(part, new Map());
  }
  function add(g, color, x = 0, y = 0, z = 0, rotation = null, scale = null) {
    if (scale) g.scale(...scale);
    if (rotation)
      g.applyMatrix4(
        new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)),
      );
    g.translate(x, y, z);
    if (g.index) {
      const flat = g.toNonIndexed();
      g.dispose();
      g = flat;
    }
    // All batches share the same attributes, including the flat path strips.
    if (!g.getAttribute("uv"))
      g.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(
          new Float32Array(g.getAttribute("position").count * 2),
          2,
        ),
      );
    const colors = parts.get(part);
    if (!colors.has(color)) colors.set(color, []);
    colors.get(color).push(g);
  }
  const box = (w, h, d, x, y, z, c, r) =>
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z, r);
  const disk = (radius, h, x, y, z, c, scale) =>
    add(
      new THREE.CylinderGeometry(radius, radius, h, 48),
      c,
      x,
      y,
      z,
      null,
      scale,
    );
  const C = {
    path: "#e6ddc6",
    tile: "#d9cdb4",
    stone: "#c9c3ac",
    wood: "#a58c69",
    metal: "#657c77",
    green: "#48812e",
    water: "#309eb5",
    white: "#f3ebd7",
    clay: "#b98248",
    teal: "#297f93",
  };
  const curves = [];
  function path(points, width = 3.3, closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0.04, z)),
      closed,
      "centripetal",
    );
    const samples = curve.getPoints(140);
    curves.push({ samples, width });
    const vertices = [];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1],
        b = samples[i],
        dir = b.clone().sub(a);
      if (dir.lengthSq() < 1e-8) continue;
      const n = new THREE.Vector3(-dir.z, 0, dir.x)
        .normalize()
        .multiplyScalar(width / 2);
      const v = [
        a.clone().add(n),
        a.clone().sub(n),
        b.clone().add(n),
        b.clone().sub(n),
      ];
      for (const j of [0, 1, 2, 2, 1, 3]) vertices.push(v[j].x, v[j].y, v[j].z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    add(g, C.path);
  }
  section("park-walkways");
  for (const route of layout.paths)
    path(route.coordinates.map(parkLocalCoordinates), route.width);
  section("park-radial-plaza");
  const [px, pz] = YDP_PARK.plaza;
  disk(layout.plazaRadiusM, 0.15, px, 0.14, pz, C.path);
  add(
    new THREE.RingGeometry(21.5, layout.plazaRadiusM, 64),
    C.tile,
    px,
    0.23,
    pz,
    [-Math.PI / 2, 0, 0],
  );
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    box(
      0.13,
      0.04,
      19,
      px + Math.sin(a) * 13,
      0.25,
      pz + Math.cos(a) * 13,
      C.tile,
      [0, a, 0],
    );
  }
  disk(3.2, 0.6, px, 0.4, pz, C.stone);
  disk(2.6, 0.12, px, 0.76, pz, C.green);
  for (const [dx, dz] of [
    [0, 0],
    [-1.2, 0.8],
    [1.2, 0.8],
  ]) {
    add(
      new THREE.CylinderGeometry(0.22, 0.35, 1.7, 8),
      C.metal,
      px + dx,
      1.3,
      pz + dz,
    );
    add(new THREE.SphereGeometry(0.45, 10, 6), C.white, px + dx, 2.2, pz + dz);
  }
  section("park-fountain-pavilion", YDP_PARK.fountain, 57);
  disk(13, 0.18, 0, 0.12, 0, C.path, [1, 1, 0.67]);
  disk(11.8, 0.18, 0, 0.3, 0, C.stone, [1, 1, 0.67]);
  disk(11, 0.08, 0, 0.43, 0, C.water, [1, 1, 0.67]);
  for (const x of [-6, -3, 0, 3, 6]) {
    disk(0.35, 0.1, x, 0.53, 0, C.stone);
    add(new THREE.CylinderGeometry(0.06, 0.14, 1.6, 8), "#c6e6df", x, 1.3, 0);
  }
  section("park-pavilion", YDP_PARK.pavilion, layout.pavilionBearing);
  for (const x of [-7, 7])
    for (const z of [-2, 2]) box(0.23, 3.5, 0.23, x, 1.8, z, C.metal);
  box(19, 0.35, 6.5, 0, 3.8, 0, C.teal, [-0.25, 0, 0]);
  for (let i = -4; i <= 4; i++)
    box(1.9, 0.1, 5.6, i * 2, 4.05, 0, "#759faf", [-0.25, 0, 0]);
  section("park-sculpture-terrace", YDP_PARK.sculpture);
  disk(7, 0.12, 0, 0.13, 0, C.path, [0.7, 1, 1.2]);
  add(
    new THREE.SphereGeometry(1.8, 16, 10),
    "#ad9270",
    0,
    1.35,
    0,
    null,
    [1, 0.7, 1],
  );
  disk(1.1, 0.15, 0, 2.55, 0, C.metal);
  for (const z of [-9, -5, 5, 9]) box(7, 0.06, 1.1, 0, 0.12, z, C.tile);
  section("park-triangular-plaza", YDP_PARK.triangle);
  const triangle = new THREE.Shape([
    new THREE.Vector2(-10, -12),
    new THREE.Vector2(14, 0),
    new THREE.Vector2(-8, 13),
  ]);
  const tg = new THREE.ShapeGeometry(triangle);
  tg.rotateX(-Math.PI / 2);
  add(tg, C.path, 0, 0.08, 0);
  section("park-flower-garden", YDP_PARK.flowerGarden);
  for (const x of [-7, 0, 7]) {
    box(4, 0.3, 12, x, 0.18, 0, C.stone);
    box(3.3, 0.1, 11.3, x, 0.4, 0, C.green);
    for (const z of [-4, -1, 2, 4])
      add(new THREE.SphereGeometry(0.45, 8, 5), "#c3ae96", x, 0.8, z);
  }
  const courtsGroup = new THREE.Group();
  courtsGroup.name = "park-sports-courts";
  root.add(courtsGroup);
  for (const [key, spec] of Object.entries(layout.courts)) {
    section("park-court-" + key, YDP_PARK[key], spec.bearing);
    root.remove(part);
    courtsGroup.add(part);
    const w = spec.width,
      d = spec.depth;
    const color = spec.kind === "badminton" ? C.clay : C.green;
    box(w + 2, 0.1, d + 2, 0, 0.1, 0, C.path);
    box(w, 0.12, d, 0, 0.24, 0, color);
    for (const x of [-w / 2 + 0.5, w / 2 - 0.5])
      box(0.15, 0.03, d - 1, x, 0.32, 0, C.white);
    for (const z of [-d / 2 + 0.5, d / 2 - 0.5])
      box(w - 1, 0.03, 0.15, 0, 0.32, z, C.white);
    box(0.15, 0.03, d - 1, 0, 0.32, 0, C.white);
    if (spec.kind === "futsal" || spec.kind === "basketball")
      add(new THREE.RingGeometry(2.8, 2.95, 40), C.white, 0, 0.34, 0, [
        -Math.PI / 2,
        0,
        0,
      ]);
    if (spec.kind === "futsal")
      for (const end of [-1, 1]) {
        for (const z of [-3, 3])
          box(0.13, 2.2, 0.13, (end * w) / 2, 1.4, z, C.white);
        box(0.13, 0.13, 6.1, (end * w) / 2, 2.5, 0, C.white);
        for (const z of [-4.5, 4.5])
          box(5.5, 0.03, 0.13, end * (w / 2 - 3), 0.33, z, C.white);
        box(0.13, 0.03, 9, end * (w / 2 - 5.7), 0.33, 0, C.white);
      }
    else if (spec.kind === "basketball")
      for (const end of [-1, 1]) {
        box(0.18, 3.4, 0.18, end * (w / 2 - 0.8), 1.9, 0, C.metal);
        box(0.2, 1.15, 1.8, end * (w / 2 - 1.2), 3.8, 0, C.white);
        add(
          new THREE.TorusGeometry(0.45, 0.055, 5, 20),
          "#c79b72",
          end * (w / 2 - 2),
          3.3,
          0,
          [Math.PI / 2, 0, 0],
        );
      }
    else {
      for (const z of [-d * 0.23, d * 0.23])
        box(w - 2, 0.03, 0.13, 0, 0.33, z, C.white);
      for (const z of [-d / 2, d / 2])
        box(0.12, 1.1, 0.12, 0, 0.85, z, C.metal);
      box(0.08, 0.65, d, 0, 1, 0, "#c6c5b1");
    }
  }
  section("park-playground");
  const [gx, gz] = YDP_PARK.playground;
  disk(16, 0.1, gx, 0.1, gz, "#cdb59a", [1, 1, 0.85]);
  for (const dx of [-2, 2])
    for (const dz of [-2, 2])
      box(0.18, 3.3, 0.18, gx + dx, 1.75, gz + dz, C.wood);
  box(5, 0.25, 5, gx, 2.5, gz, C.path);
  add(new THREE.ConeGeometry(4.2, 1.7, 4), C.teal, gx, 4.2, gz, [
    0,
    Math.PI / 4,
    0,
  ]);
  box(2, 0.17, 6, gx, 1.5, gz + 5, C.teal, [0.4, 0, 0]);
  for (let i = 0; i < 6; i++)
    box(1.6, 0.13, 0.4, gx - 3, 0.4 + i * 0.36, gz - 2.5 + i * 0.35, C.wood);
  section("park-benches-lamps");
  function bench(x, z, a) {
    const transform = (dx, dz) => [
      x + dx * Math.cos(a) + dz * Math.sin(a),
      z - dx * Math.sin(a) + dz * Math.cos(a),
    ];
    for (const dz of [-0.24, 0.24]) {
      const p = transform(0, dz);
      box(3, 0.13, 0.24, p[0], 0.7, p[1], C.wood, [0, a, 0]);
    }
    for (const dx of [-1.1, 1.1]) {
      const p = transform(dx, 0);
      box(0.18, 0.65, 0.7, p[0], 0.34, p[1], C.metal, [0, a, 0]);
    }
    const b = transform(0, -0.38);
    box(3, 0.6, 0.13, b[0], 1.1, b[1], C.wood, [0, a, 0]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    bench(px + Math.sin(a) * 27, pz + Math.cos(a) * 27, a);
  }
  for (const [x, z] of [
    [-102, 17],
    [-95, 92],
    [53, 48],
    [123, -20],
    [-25, -82],
  ]) {
    bench(x, z, 0);
    add(new THREE.CylinderGeometry(0.11, 0.18, 4, 7), C.metal, x + 3, 2, z);
    add(new THREE.SphereGeometry(0.4, 10, 6), C.white, x + 3, 4.1, z);
  }
  for (const [group, colors] of parts)
    for (const [color, geometries] of colors) {
      const geometry = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.95,
          side: THREE.DoubleSide,
        }),
      );
      mesh.castShadow = ![
        "park-walkways",
        "park-radial-plaza",
        "park-sports-courts",
        ...Object.keys(layout.courts).map((key) => "park-court-" + key),
      ].includes(group.name);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  function localPoint(point) {
    const p = point.clone().sub(center);
    return [
      p.x * Math.cos(angle) + p.y * Math.sin(angle),
      p.x * Math.sin(angle) - p.y * Math.cos(angle),
    ];
  }
  function allowsTree(point) {
    const [x, z] = localPoint(point);
    for (const [c, r] of [
      [YDP_PARK.plaza, layout.plazaRadiusM + 4],
      [YDP_PARK.fountain, 16],
      [YDP_PARK.playground, 19],
      [YDP_PARK.pavilion, 12],
      [YDP_PARK.sculpture, 9],
      [YDP_PARK.triangle, 14],
      [YDP_PARK.flowerGarden, 14],
    ])
      if (Math.hypot(x - c[0], z - c[1]) < r) return false;
    for (const [key, spec] of Object.entries(layout.courts)) {
      const c = YDP_PARK[key],
        a = relativeAngle(spec.bearing),
        dx = x - c[0],
        dz = z - c[1];
      const u = dx * Math.cos(a) - dz * Math.sin(a),
        v = dx * Math.sin(a) + dz * Math.cos(a);
      if (Math.abs(u) < spec.width / 2 + 4 && Math.abs(v) < spec.depth / 2 + 4)
        return false;
    }
    for (const { samples, width } of curves)
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1],
          b = samples[i],
          dx = b.x - a.x,
          dz = b.z - a.z,
          l = dx * dx + dz * dz;
        const t = l
          ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l))
          : 0;
        if (Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < width / 2 + 3.7)
          return false;
      }
    // Leave an open lawn, keeping rounded trees around its edge.
    if (
      ((x - YDP_PARK.lawn[0]) / 36) ** 2 + ((z - YDP_PARK.lawn[1]) / 24) ** 2 <
      1
    )
      return false;
    return true;
  }
  return { root, allowsTree };
}
