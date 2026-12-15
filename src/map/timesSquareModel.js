import * as THREE from "three";
import native from "./timesSquareLod4.json" with { type: "json" };
import { createFacadeMaterial } from "./facadeMaterial.js";

export const TIMES_SQUARE_ID = "11560-18422-411497";
export const TIMES_SQUARE_HEIGHT = Number(native.heightM.toFixed(2));

// Elevations in metres, viewed from outside. Local coordinates are east/north
// relative to the spot. The mesh itself retains its original geodetic positions.
// Exterior references: https://smatch.kr/insight/posts/ybd-times-square
// Gate 3: https://amoena83.tistory.com/619
// The rear/service elevations interpret the native tile's surface atlas.
// Advertising art and tenant lettering are illustrative.
const elevations = {
  pad: [24, 15],
  tower: [48, 100],
  courtyard: [100, 76],
  hotelRear: [90, 76],
  lobby: [70, 37],
  plaza: [54, 38],
  cinema: [96, 55],
  west: [96, 55],
  service: [112, 40],
  east: [46, 57],
  department: [50, 57],
  stone: [50, 57],
  roof: [32, 32],
  skylight: [45, 50],
};
function surface(x, y, h, nx, ny, up) {
  if (up > 0.95 && h > 98.6 && x < -120) return "pad";
  if (Math.abs(up) > 0.52)
    return x > -103 && x < -63 && y > -73 && y < -4 && h > 35 && h < 37
      ? "skylight"
      : "roof";
  if (x < -106 && (y > -36.7 || (h > 42 && y > -42)) && y < -6) return "tower";
  if (x > -104 && x < -54 && y < -88) return "tower";
  if (x > -101 && x < -65 && y > -68 && y < -4) return "lobby";
  if (x < -98 && y > -7 && ny > 0.85) return "plaza";
  if (y < -48 && nx < -0.95 && x < -165) return "west";
  if (x < -105 && y < -108 && ny < -0.9) return "cinema";
  if (x > 41 && h < 57 && y > -34)
    return nx > 0.85 ? "east" : ny > 0.7 ? "department" : "stone";
  if (x >= -68 && x < 26 && y > -22 && ny > 0.73) return "courtyard";
  if (x >= -62 && x < 26 && y > -42 && h > 32) return "hotelRear";
  if (x >= -56 && y < -43 && ny < -0.8) return "service";
  return "stone";
}
function uv(kind, x, y, h, nx, ny) {
  const [w, H] = elevations[kind];
  if (kind === "pad")
    return [
      ((x + 140.2) * 0.994 - (y + 18) * 0.114) / 24 + 0.5,
      ((y + 18) * 0.994 + (x + 140.2) * 0.114) / 15 + 0.5,
    ];
  if (kind === "roof" || kind === "skylight") return [x / w, y / H];
  // Snap horizontal axes so neighbouring triangles share mullions.
  const angle = Math.round((Math.atan2(nx, ny) * 180) / Math.PI);
  let u;
  switch (kind) {
    case "lobby":
      u = 35 - 20 * Math.atan2(x + 82, Math.max(0.2, y + 25));
      break;
    case "plaza":
      u = 1 - (x + 101) * 0.976 + (y - 7) * 0.219;
      break;
    case "courtyard":
      u = 25 - x * 0.927 - y * 0.375;
      break;
    case "east":
      u = 1 + (x - 97) * 0.375 - (y - 27) * 0.927;
      break;
    case "department":
      u = 96 - x;
      break;
    case "west":
      u = y + 128;
      break;
    case "cinema":
      u = x + 175;
      break;
    case "service":
      u = (x + 56) * 0.927 + (y + 100) * 0.375;
      break;
    default: {
      const snapped =
        kind === "tower" ? 6.5 + 90 * Math.round((angle - 6.5) / 90) : angle;
      const a = (snapped * Math.PI) / 180;
      u = -x * Math.cos(a) + y * Math.sin(a);
      break;
    }
  }
  return [u / w, h / H];
}

// Draw the architectural rhythm once per elevation, including a separate
// light mask. No photographs are shipped with the model.
function texture(kind) {
  const [w, h] = elevations[kind];
  const scale = kind === "lobby" || kind === "courtyard" ? 14 : 9;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const mask = canvas.cloneNode(),
    c = canvas.getContext("2d"),
    m = mask.getContext("2d");
  for (const ctx of [c, m]) ctx.scale(scale, scale);
  function box(x, y, b, d, color, light = "#000") {
    c.fillStyle = color;
    c.fillRect(x, h - y - d, b, d);
    m.fillStyle = light;
    m.fillRect(x, h - y - d, b, d);
  }
  function label(text, x, y, size, max) {
    for (const ctx of [c, m]) {
      ctx.font = "bold " + size + "px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#243947";
      ctx.fillText(text, x + 0.09, h - y + 0.12, max);
      ctx.fillStyle = ctx === m ? "#ffebc6" : "#fff8e8";
      ctx.fillText(text, x, h - y, max);
    }
  }
  function glass(x, y, b, d, cols, rows, style) {
    const dx = b / cols,
      dy = d / rows;
    box(x, y, b, d, "#294453");
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < cols; i++) {
        const X = x + i * dx,
          Y = y + r * dy;
        const lit = (r * 7 + Math.floor(i / 3) * 3) % 11 < 4 || Y < 7;
        const pane =
          style === "hotel"
            ? "#416473"
            : style === "atrium"
              ? "#447789"
              : "#346673";
        box(
          X + 0.07,
          Y + 0.09,
          dx - 0.13,
          dy - 0.18,
          pane,
          lit ? "#ffd49b" : "#213b4c",
        );
        box(
          X + 0.07,
          Y + dy * 0.51,
          dx - 0.13,
          dy * 0.42,
          "#c5edf328",
          lit ? "#edc48d" : "#1b3348",
        );
        box(X, Y, dx, 0.1, "#ccdbd9");
        if (style === "atrium") continue;
        if (style === "office") {
          box(X, Y, dx, dy * 0.24, "#65938f");
          box(X, Y, 0.15, dy, "#a0c2ba");
          box(X + 0.15, Y, 0.09, dy, "#234554");
          if (i % 4 === 0) box(X, Y, 0.31, dy, "#87aaa2");
          continue;
        }
        box(X, Y, dx, dy * 0.32, style === "hotel" ? "#75a89e" : "#679e9e");
        box(X, Y + dy * 0.32, dx, 0.1, "#b3cfc5");
        box(X, Y, i % 3 === 0 ? 0.17 : 0.07, dy, "#b5d2ce");
        if (style === "hotel") box(X, Y, 0.32, dy, "#8bb6ac");
      }
  }
  function poster(x, y, b, d, i) {
    box(x - 0.23, y - 0.23, b + 0.46, d + 0.46, "#514e50");
    box(x, y, b, d, ["#e6d6be", "#698c9e", "#d79879"][i], "#786555");
    c.fillStyle = ["#c57151", "#ffdf95", "#f5dfc6"][i];
    c.beginPath();
    c.arc(x + b * 0.52, h - y - d * 0.62, b * 0.29, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ["#384f6a", "#315e69", "#9b5049"][i];
    c.beginPath();
    c.moveTo(x, h - y - d * 0.26);
    c.lineTo(x + b * 0.32, h - y - d * (0.48 + i * 0.08));
    c.lineTo(x + b * 0.62, h - y - d * 0.34);
    c.lineTo(x + b, h - y - d * 0.58);
    c.lineTo(x + b, h - y - d * 0.26);
    c.fill();
    for (let j = 0; j < 3; j++)
      box(
        x + b * 0.16,
        y + d * (0.13 + 0.05 * j),
        b * (0.68 - 0.1 * j),
        0.24,
        "#fff6da",
        "#f6dcaf",
      );
  }
  box(0, 0, w, h, "#aba199");
  for (let j = 0; j < h; j += 1.35) box(0, j, w, 0.08, "#877f78");
  for (let j = 0; j < w; j += 2) box(j, 0, 0.07, h, "#918b86");
  switch (kind) {
    case "pad":
      box(0, 0, w, h, "#548b76");
      c.strokeStyle = "#f5e7ac";
      c.lineWidth = 0.38;
      c.beginPath();
      c.arc(12, 7.5, 6, 0, 2 * Math.PI);
      c.stroke();
      label("H", 12, 5, 7, 7);
      break;
    case "roof":
    case "skylight":
      box(0, 0, w, h, kind === "roof" ? "#b7b8ad" : "#5d8f9a");
      for (let j = 0; j < w; j += 2) box(j, 0, 0.09, h, "#d5d9d2");
      for (let j = 0; j < h; j += 2.5) box(0, j, w, 0.1, "#8c9e9e");
      break;
    case "tower":
      glass(0, 0, w, h, 32, 24, "office");
      box(0, 0, w, 1, "#384752");
      break;
    case "lobby":
      glass(0, 0, w, 36, 36, 12, "atrium");
      for (let j = 0; j < 36; j += 6) box(0, j, w, 0.32, "#c7d1ce");
      box(23, 0, 24, 9, "#233d4a");
      glass(24, 0, 22, 4.6, 12, 1, "atrium");
      for (const x of [26, 33, 40]) {
        box(x, 0, 4, 3.8, "#162f39");
        glass(x + 0.18, 0, 3.64, 3.55, 3, 1, "atrium");
      }
      box(23, 4.6, 24, 0.35, "#d9d8c7");
      label("TIMES SQUARE", 35, 6, 2.35, 22);
      box(0, 35, w, 1, "#dae1db");
      break;
    case "courtyard":
    case "hotelRear":
      glass(0, 27, w, h - 27, Math.round(w / 2.5), 12, "hotel");
      glass(0, 0, w, 8, Math.round(w / 2), 2, "atrium");
      if (kind === "courtyard") {
        box(31, 0, 13, 46, "#273f4b");
        glass(32, 0, 11, 42, 6, 10, "atrium");
        label("COURTYARD", 37.5, 43, 1.45, 11);
        poster(49, 10, 8, 14, 1);
        poster(60, 10, 8, 14, 0);
        box(1, 26, w, 0.5, "#ddd5c9");
      }
      break;
    case "plaza":
      glass(0, 0, w, 7, 26, 2, "atrium");
      for (let j = 0; j < 3; j++) poster(7 + j * 14, 11, 10, 15, j);
      box(0, 28, w, 1, "#574d48");
      label("TIMES SQUARE", 29, 29.4, 2.1, 23);
      break;
    case "west":
    case "cinema":
      glass(0, 0, w, 6, 28, 2, "atrium");
      box(0, 9, w, 1, "#e5dacf");
      box(0, 31, w, 3, "#4c6268");
      for (let j = 0; j < 3; j++)
        poster((kind === "west" ? 22 : 9) + j * 13, 13, 11, 15, j);
      for (let j = 37; j < 48; j += 1.2) box(0, j, w, 0.46, "#635e5b");
      if (kind === "cinema") label("CGV", 32, 48, 3.3, 12);
      break;
    case "service":
      box(0, 0, w, 7.5, "#36424a");
      for (let j = 3; j < 106; j += 10) {
        glass(j, 9, 4, 19, 3, 5, "atrium");
        box(j - 1, 0, 0.85, 31, "#e0d6c7");
      }
      box(0, 29, w, 2, "#486572");
      box(0, 32, w, 1, "#e6dfd3");
      break;
    case "east":
    case "department":
      box(0, 0, w, 12, "#675d59");
      glass(0, 0, w, 7, 22, 2, "atrium");
      for (let j = 4; j < 43; j += 2.6) box(j, 45, 0.54, 2.6, "#474f52");
      poster(14, 21, 13, 17, 0);
      if (kind === "east") label("SHINSEGAE", 11, 50, 1.65, 18);
      break;
    default:
      glass(0, 0, w, 7, 25, 2, "atrium");
      for (let j = 3; j < 49; j += 11) glass(j, 11, 2.4, 30, 2, 8, "atrium");
  }
  const t = new THREE.CanvasTexture(canvas),
    light = new THREE.CanvasTexture(mask);
  for (const tex of [t, light]) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    if (kind === "roof" || kind === "skylight")
      tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
  }
  t.userData.nightWindows = light;
  t.userData.fixedNightWindows = true;
  return t;
}

export function createTimesSquareGeometry(project) {
  const positions = [],
    uvs = [],
    groups = new Map();
  for (const part of native.parts) {
    const vertices = part.positions.map(([lon, lat, h]) => {
      const p = project([lon, lat]);
      return new THREE.Vector3(p.x, h, -p.y);
    });
    const origin = project([126.9042788, 37.5176343]);
    for (let i = 0; i < part.indices.length; i += 3) {
      const pts = part.indices.slice(i, i + 3).map((j) => vertices[j]);
      const normal = new THREE.Triangle(...pts).getNormal(new THREE.Vector3());
      const local = pts.map((v) => [v.x - origin.x, -v.z - origin.y, v.y]);
      const mid = [0, 1, 2].map(
        (j) => local.reduce((sum, p) => sum + p[j], 0) / 3,
      );
      let kind = surface(...mid, normal.x, -normal.z, normal.y);
      // Long coplanar LoD4 faces straddle zone boundaries. Keep both halves
      // of each wall on the same finish, including recessed tower corners.
      const face = i / 3;
      if (
        [
          32, 33, 34, 36, 37, 42, 44, 46, 48, 49, 50, 52, 2630, 2631, 2632,
          2633, 2636, 2680, 2681, 2684, 2686, 2687, 2688, 2689, 2692,
        ].includes(face)
      )
        kind = "tower";
      if ([2823, 2824, 2728, 2729, 131, 133].includes(face)) kind = "stone";
      if ([2702, 2704, 2705, 2707, 2708].includes(face)) kind = "plaza";
      if (!groups.has(kind)) groups.set(kind, []);
      for (const [j, v] of pts.entries()) {
        groups.get(kind).push(positions.length / 3);
        positions.push(...v.toArray());
        uvs.push(...uv(kind, ...local[j], normal.x, -normal.z));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const indices = [];
  for (const [key, group] of groups) {
    g.addGroup(
      indices.length,
      group.length,
      Object.keys(elevations).indexOf(key),
    );
    indices.push(...group);
  }
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function createTimesSquareModel(project) {
  const materials = Object.keys(elevations).map((kind) => {
    const map = typeof document === "undefined" ? null : texture(kind);
    const mat = createFacadeMaterial(
      {
        map,
        color: map ? 0xffffff : 0xbab9ac,
        side: THREE.DoubleSide,
        roughness: 0.78,
      },
      0.32,
    );
    mat.name = "times-square-" + kind;
    return mat;
  });
  const mesh = new THREE.Mesh(createTimesSquareGeometry(project), materials);
  mesh.name = "times-square-lod4";
  mesh.userData = {
    buildingId: TIMES_SQUARE_ID,
    modelId: native.modelId,
    heightM: native.heightM,
    source: native.tileUrl,
  };
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
