import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import layout from "./yeouidoParkLayout.json" with { type: "json" };
import { containsBuilding } from "./buildingStyle.js";

export const YEOUIDO_PARK = layout.boundary;
export const YEOUIDO_SPOT = {
  id: YEOUIDO_PARK.id,
  type: "park",
  amenity: "park",
  name: "Yeouido Park",
  ko: "여의도공원",
  coords: [126.922348225, 37.526127708],
  address: "서울 영등포구 여의공원로 68",
  description: {
    id: "Taman Yeouido: hutan ekologi, Culture Plaza, padang rumput dan taman tradisional. Posisi diselaraskan secara visual dari Kakao Map/Skyview; detail 3D diinterpretasikan dari referensi VWorld pengguna.",
    ko: "자연생태의 숲, 문화의마당, 잔디마당과 한국전통의 숲. 위치는 카카오맵·스카이뷰를 시각적으로 대조했으며 3D 세부는 사용자 VWorld 참고 이미지 기반입니다.",
    en: "Yeouido Park: ecological forest, Culture Plaza, lawns and traditional garden. Positions are visually aligned to Kakao Map/Skyview; 3D detail interprets the user's VWorld references.",
  },
};
export function withYeouidoPark(parks) {
  // Replace the former incomplete vector-tile fragment, never add a duplicate.
  return [
    ...parks.filter((f) => Number(f.id) !== 4459 && f.id !== YEOUIDO_PARK.id),
    YEOUIDO_PARK,
  ];
}
const distanceToSegment = (p, a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = dx * dx + dy * dy;
  const t = d
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

/** Original illustrative geometry, geographically digitized from Kakao's UI. */
export function createYeouidoPark(project) {
  const root = new THREE.Group();
  root.name = "yeouido-park-details";
  root.userData.source = layout.source;
  const batches = new Map();
  const local = (coords) =>
    coords.map((c) => {
      const p = project(c);
      return [p.x, p.y];
    });
  const boundary = {
    type: "Polygon",
    coordinates: [local(YEOUIDO_PARK.geometry.coordinates[0])],
  };
  const areas = layout.areas.map((a) => ({
    ...a,
    geometry: { type: "Polygon", coordinates: [local(a.coordinates)] },
  }));
  const paths = layout.paths.map((p) => ({
    width: p.width,
    points: p.coordinates.map(project),
  }));
  const landmarks = Object.fromEntries(
    Object.entries(layout.landmarks).map(([id, v]) => [
      id,
      project(v.coordinates),
    ]),
  );
  function add(geometry, color) {
    if (geometry.index) {
      const flat = geometry.toNonIndexed();
      geometry.dispose();
      geometry = flat;
    }
    if (!geometry.attributes.uv)
      geometry.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(
          new Float32Array(geometry.attributes.position.count * 2),
          2,
        ),
      );
    if (!batches.has(color)) batches.set(color, []);
    batches.get(color).push(geometry);
  }
  function box(w, h, d, x, y, z, color, rotation = 0) {
    add(
      new THREE.BoxGeometry(w, h, d).rotateY(rotation).translate(x, y, z),
      color,
    );
  }
  function disk(r, h, p, y, color) {
    add(new THREE.CylinderGeometry(r, r, h, 32).translate(p.x, y, -p.y), color);
  }
  function surface(area, color, height) {
    const shape = new THREE.Shape(
      area.geometry.coordinates[0].map((p) => new THREE.Vector2(...p)),
    );
    add(
      new THREE.ShapeGeometry(shape)
        .rotateX(-Math.PI / 2)
        .translate(0, height, 0),
      color,
    );
  }
  for (const area of areas) {
    surface(
      area,
      area.kind === "water"
        ? "#37b2c9"
        : area.kind === "plaza"
          ? "#d5c9af"
          : "#91bf3b",
      area.kind === "water" ? 0.02 : 0.01,
    );
    root.userData[area.id] = area.coordinates;
  }
  for (const path of paths) {
    const vertices = [];
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1],
        b = path.points[i],
        length = a.distanceTo(b),
        steps = Math.ceil(length / 3);
      if (!steps) continue;
      const nx = ((-(b.y - a.y) / length) * path.width) / 2,
        ny = (((b.x - a.x) / length) * path.width) / 2;
      for (let j = 0; j < steps; j++) {
        const p = a.clone().lerp(b, j / steps),
          q = a.clone().lerp(b, (j + 1) / steps);
        const corners = [
          [p.x + nx, p.y + ny],
          [p.x - nx, p.y - ny],
          [q.x + nx, q.y + ny],
          [q.x - nx, q.y - ny],
        ];
        if (!corners.every((c) => containsBuilding(boundary, c))) continue;
        for (const k of [0, 1, 2, 2, 1, 3])
          vertices.push(corners[k][0], 0.07, -corners[k][1]);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    );
    geometry.computeVertexNormals();
    add(geometry, path.width > 5 ? "#d9ccb2" : "#ede2c9");
  }
  // Geographic anchors stay in the same world frame as every GIS footprint.
  const flag = landmarks.flagpole;
  disk(4, 0.3, flag, 0.15, "#dedbd1");
  add(
    new THREE.CylinderGeometry(0.13, 0.18, 25, 8).translate(
      flag.x,
      12.5,
      -flag.y,
    ),
    "#c3ced1",
  );
  box(4.2, 2.5, 0.06, flag.x + 2.1, 23, -flag.y, "#faf9eb");
  const sejong = landmarks["sejong-statue"];
  disk(7, 0.12, sejong, 0.1, "#e4dcc7");
  box(3, 2.2, 3, sejong.x, 1.2, -sejong.y, "#c4c0ac");
  box(1.2, 2.3, 0.9, sejong.x, 3.3, -sejong.y, "#637958");
  add(
    new THREE.SphereGeometry(0.48, 10, 7).translate(sejong.x, 4.9, -sejong.y),
    "#637958",
  );
  const memorial = landmarks["canonization-memorial"];
  disk(6, 0.25, memorial, 0.16, "#eee6d7");
  disk(2.8, 0.7, memorial, 0.55, "#e6d9b8");
  const pavilion = landmarks.yeouijeong;
  disk(5, 0.4, pavilion, 0.3, "#d7c9aa");
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(
      0.25,
      3,
      0.25,
      pavilion.x + 3.5 * Math.cos(a),
      1.9,
      -pavilion.y + 3.5 * Math.sin(a),
      "#985b36",
    );
  }
  add(
    new THREE.ConeGeometry(5.4, 2, 8)
      .rotateY(Math.PI / 8)
      .translate(pavilion.x, 4.4, -pavilion.y),
    "#4b716b",
  );
  add(
    new THREE.ConeGeometry(3.6, 1.1, 8)
      .rotateY(Math.PI / 8)
      .translate(pavilion.x, 5.5, -pavilion.y),
    "#38635f",
  );
  // Sparse benches beside the main walking loop, clear of ponds and plazas.
  const loop = paths[0].points;
  for (let i = 1; i < loop.length; i++) {
    const a = loop[i - 1],
      b = loop[i],
      d = a.distanceTo(b);
    if (d < 60) continue;
    const p = a.clone().lerp(b, 0.5),
      angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (!containsBuilding(boundary, [p.x, p.y])) continue;
    box(2.5, 0.16, 0.6, p.x, 0.6, -p.y, "#b7864b", angle);
    box(0.14, 0.5, 0.5, p.x - 0.85, 0.3, -p.y, "#52685f");
    box(0.14, 0.5, 0.5, p.x + 0.85, 0.3, -p.y, "#52685f");
  }
  for (const [color, list] of batches) {
    const g = mergeGeometries(list, false);
    for (const item of list) item.dispose();
    const mesh = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return {
    root,
    allowsTree(point) {
      if (!containsBuilding(boundary, [point.x, point.y])) return false;
      if (areas.some((a) => containsBuilding(a.geometry, [point.x, point.y])))
        return false;
      if (Object.values(landmarks).some((p) => p.distanceTo(point) < 9))
        return false;
      return !paths.some((p) =>
        p.points.some(
          (b, i) =>
            i > 0 &&
            distanceToSegment(point, p.points[i - 1], b) < p.width / 2 + 3.5,
        ),
      );
    },
  };
}
