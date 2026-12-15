import * as THREE from "three";
import { createFacadeMaterial } from "./facadeMaterial.js";

// Metric elevations traced against the station LoD4 atlas. u increases toward
// the car park, d toward the main street. One atlas for all secondary faces.
const W = 96,
  H = 68,
  cols = 4,
  rows = 3;
const names = [
  "garageEnd",
  "garageSide",
  "gallery",
  "side",
  "court",
  "concourse",
  "south",
  "link",
  "platform",
  "vault",
  "deck",
  "return",
];
export function wingSurface(u, d, facing, side, face, observed) {
  if (face >= 403 && face <= 414) return "vault";
  if (observed === "roof") return "deck";
  if (!["banded", "stone", "glazing"].includes(observed)) return null;
  if (u > 73 && d < -38 && facing < -0.8) return "garageEnd";
  if (u > 73 && d < 26 && Math.abs(side) > 0.76) return "garageSide";
  if (u > 68 && d > 25) return "gallery";
  if (u < -54 && d > 25 && d < 68 && side < -0.8 && u > -58) return "side";
  if (u > 39 && d > 60 && facing > 0.7) return "court";
  if (u > 3 && u < 76 && d < -38 && d > -42 && facing < -0.8)
    return "concourse";
  if (d < -69 && facing < -0.8) return "south";
  if (u < -84 && d > -13 && d < 36 && Math.abs(side) < 0.75) return "platform";
  if (d < -38) return "link";
  return "return";
}
export function wingUv(kind, u, d, h, side, facing) {
  let x,
    y = h;
  switch (kind) {
    case "garageEnd":
      x = u - 73;
      break;
    case "garageSide":
      x = side > 0 ? d + 41 : 26 - d;
      break;
    case "gallery":
      x = 130 - u;
      break;
    case "side":
      x = 68 - d;
      break;
    case "court":
      x = 67 - u;
      break;
    case "concourse":
      x = u;
      break;
    case "south":
      x = (u + 41) * 0.75;
      break;
    case "vault":
      x = u + 41;
      y = d + 41;
      break;
    case "deck":
      x = u;
      y = d;
      break;
    default:
      x =
        kind === "link"
          ? u * 0.75 - d * 0.65
          : Math.abs(side) > 0.75
            ? d
            : facing > 0
              ? -u
              : u;
  }
  return [x, y];
}
export function wingCoordinates(kind, points) {
  const cell = names.indexOf(kind);

  const tile = kind === "deck";
  const periodic = ["link", "platform", "return"].includes(kind);
  return points.flatMap(([x, y]) => {
    const a = tile || periodic ? 48 + x * 0.28 : x;
    const b = tile ? 34 + y * 0.36 : y;
    return [
      ((cell % cols) + Math.max(0.2, Math.min(W - 0.2, a)) / W) / cols,
      (Math.floor(cell / cols) + Math.max(0.2, Math.min(H - 0.2, b)) / H) /
        rows,
    ];
  });
}
function draw() {
  const canvas = document.createElement("canvas"),
    scale = 7;
  canvas.width = W * cols * scale;
  canvas.height = H * rows * scale;
  const mask = canvas.cloneNode(),
    c = canvas.getContext("2d"),
    m = mask.getContext("2d");
  for (const ctx of [c, m]) ctx.scale(scale, scale);
  function panel(x, y, w, h, color, light = "#000") {
    c.fillStyle = color;
    c.fillRect(x, H - y - h, w, h);
    m.fillStyle = light;
    m.fillRect(x, H - y - h, w, h);
  }
  function glass(x, y, w, h, n, r = 1) {
    const a = w / n,
      b = h / r;
    panel(x, y, w, h, "#314854");
    for (let i = 0; i < n; i++)
      for (let j = 0; j < r; j++) {
        const X = x + i * a,
          Y = y + j * b;
        const light = y < 6 || (i + 2 * j) % 7 < 3 ? "#ffd69e" : "#273844";
        panel(X + 0.11, Y + 0.15, a - 0.19, b - 0.3, "#4d7886", light);
        panel(X + 0.11, Y + b * 0.62, a - 0.19, b * 0.32, "#81a4aa", light);
        panel(X, Y, 0.08, b, "#d2dfd9");
        panel(X, Y, a, 0.1, "#ddd8c9");
      }
  }
  function sign(text, x, y, size, w) {
    for (const ctx of [c, m]) {
      ctx.font = "bold " + size + "px Arial, Apple SD Gothic Neo, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = ctx === c ? "#f6f3e6" : "#fff0c9";
      ctx.fillText(text, x, H - y, w);
    }
  }
  names.forEach((name, i) => {
    for (const ctx of [c, m]) {
      ctx.save();
      ctx.translate((i % cols) * W, (rows - 1 - Math.floor(i / cols)) * H);
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
    }
    panel(0, 0, W, H, "#ddcdb8");
    for (let x = 0; x < W; x += 2) panel(x, 0, 0.1, H, "#bbae9d");
    for (let y = 0; y < H; y += 1.5) panel(0, y, W, 0.09, "#bbae9d");
    switch (name) {
      case "garageEnd":
      case "garageSide": {
        const end = name === "garageEnd",
          span = end ? 52 : 65;
        panel(0, 0, W, H, "#b6a083");
        panel(0, 30, W, 20, "#d8c49b");
        for (let x = 0; x < W; x += 1.6) panel(x, 30, 0.1, 20, "#b7a885");
        panel(0, 0, W, 10, "#35444b");
        for (let x = 2; x < span; x += 7) panel(x, 0, 0.9, 10, "#d6c9b2");
        for (let k = 0; k < 5; k++) {
          const y = 10 + k * 4;
          panel(0, y, W, 3.15, "#665951");
          panel(0, y + 1.35, W, 1.65, "#303f45");
          panel(0, y + 3, W, 0.27, "#f1e2cc");
          for (let x = 2; x < span; x += 6)
            panel(x, y + 2.32, 2, 0.14, "#a9a08f", "#ffcf8c");
        }
        glass(1, 10, 3.8, 36, 2, 9);
        glass(span - 5, 10, 3.8, 36, 2, 9);
        glass(0, 46, span, 3, Math.round(span / 2));
        if (!end) {
          panel(24, 26, 12, 19, "#857c75");
          for (let j = 0; j < 15; j++)
            panel(24, 26 + j * 1.2, 12, 0.15, "#57595a");
        }
        break;
      }
      case "gallery":
        glass(0, 0, W, 56, 42, 13);
        for (let x = 3; x < 57; x += 12) panel(x, 0, 0.65, 55, "#cdbdaa");
        panel(23, 0, 20, 19, "#35454f");
        glass(25, 0, 16, 13, 7, 3);
        panel(24, 13, 18, 0.6, "#cdbca8");
        break;
      case "side":
        glass(13, 0, 13, 57, 6, 12);
        for (let y = 16; y < 55; y += 8)
          for (const x of [6, 10, 31, 38])
            panel(x, y + (x === 10 ? 3 : 0), 0.65, 4.5, "#425763");
        panel(0, 57, W, 1, "#aa9b88");
        break;
      case "court":
        glass(0, 0, 30, 56, 13, 12);
        panel(3, 14, 17, 35, "#dfcdb9");
        panel(5, 22, 13, 19, "#78695e");
        panel(5.5, 22.5, 12, 18, "#47616c");
        sign("LOTTE", 11.5, 31, 2.6, 11);
        break;
      case "concourse":
        panel(0, 0, W, 23, "#eee6d8");
        for (const y of [4, 12, 17]) {
          glass(0, y, 80, 2.8, 40);
          panel(0, y + 2.8, W, 0.45, "#b6a999");
        }
        for (let x = 5; x < 77; x += 9) panel(x, 0, 0.68, 21, "#eee2cc");
        break;
      case "south":
        panel(0, 0, W, 19, "#695950");
        glass(0, 0, W, 5.5, 48);
        for (let x = 0; x < W; x += 4) panel(x, 5.5, 0.16, 10, "#ad9986");
        panel(0, 12.5, W, 0.6, "#e5d7bf");
        panel(1, 0, 14, 17, "#273c47");
        glass(2, 0, 12, 6, 6);
        glass(2, 10, 12, 6, 6, 2);
        sign("영등포역", 8, 7.1, 2.2, 12);
        panel(1, 6, 14, 0.45, "#d9cab5");
        break;
      case "link":
        panel(0, 0, W, 18, "#786558");
        glass(0, 0, W, 5, 64);
        glass(0, 8, W, 3.5, 64);
        for (let x = 0; x < W; x += 3) panel(x, 0, 0.32, 15, "#b4a391");
        break;
      case "platform":
        panel(0, 0, W, H, "#9eaba9");
        glass(0, 1, W, 5, 64);
        for (let y = 7; y < 18; y += 3) panel(0, y, W, 0.45, "#556d73");
        break;
      case "vault":
        panel(0, 0, W, H, "#a5bcc1");
        for (let x = 0; x < 24; x += 3.2) panel(x, 0, 0.12, H, "#68858d");
        for (let y = 0; y < H; y += 3) {
          panel(0, y, W, 0.44, "#536977");
          panel(0, y + 0.35, W, 0.18, "#f5f0df");
        }
        break;
      case "deck":
        panel(0, 0, W, H, "#bcbeb5");
        for (let x = 0; x < W; x += 3) panel(x, 0, 0.055, H, "#989f9c");
        for (let y = 0; y < H; y += 3) panel(0, y, W, 0.055, "#a0a6a2");
        break;
      case "return":
        for (let y = 2; y < 62; y += 7) {
          glass(0, y, W, 3.5, 48);
          panel(0, y + 3.5, W, 0.42, "#a18f7e");
        }
        break;
    }
    for (const ctx of [c, m]) ctx.restore();
  });
  const map = new THREE.CanvasTexture(canvas),
    light = new THREE.CanvasTexture(mask);
  for (const t of [map, light]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  map.userData.fixedNightWindows = true;
  map.userData.nightWindows = light;
  return map;
}
export function stationWingMaterial() {
  const map = typeof document === "undefined" ? null : draw();
  const mat = createFacadeMaterial(
    {
      map,
      color: map ? 0xffffff : 0xd7cbb8,
      side: THREE.DoubleSide,
      roughness: 0.8,
    },
    0.36,
  );
  mat.name = "station-kaf-wings";
  mat.userData.stationSurface = "wings";
  return mat;
}
