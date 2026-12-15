import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createFacadeMaterial } from "./facadeMaterial.js";

// Orthographic coordinates of the two LoD4 elevations, in the station's local frame.
// The street elevation faces northwest. Positive u runs towards the Lotte wing.
const angle = THREE.MathUtils.degToRad(28.1);
const cos = Math.cos(angle),
  sin = Math.sin(angle);
const elevations = {
  street: { origin: 515, ground: 532, scale: -8 },
  rail: { origin: 475, ground: 504, scale: 6.667 },
};
const width = 1100,
  height = 600;

export function stationPlane(points, normal, center) {
  if (Math.abs(normal.y) > 0.2) return null;
  const facing = -sin * normal.x - cos * normal.z;
  const p = points[0].clone().add(points[1]).add(points[2]).divideScalar(3);
  const x = p.x - center.x,
    z = p.z + center.y;
  const u = x * cos - z * sin,
    depth = -x * sin - z * cos;
  if (facing > 0.63 && depth > 68 && u > -54 && u < 40.8) return "street";
  if (
    facing < -0.95 &&
    depth > 22 &&
    depth < 27 &&
    u > -57 &&
    u < 58 &&
    p.y > 14
  )
    return "rail";
  return null;
}

export function elevationUv(kind, x, z, y) {
  const { origin, ground, scale } = elevations[kind];
  return [
    (origin + (x * cos - z * sin) * scale) / width,
    1 - (ground - y * Math.abs(scale)) / height,
  ];
}

function drawElevation(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const mask = canvas.cloneNode();
  const ctx = canvas.getContext("2d"),
    night = mask.getContext("2d");
  ctx.scale(2, 2);
  night.scale(2, 2);
  night.fillStyle = "#000";
  night.fillRect(0, 0, width, height);
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function glazing(x, y, w, h, cols, rows = 1) {
    rect(x - 2, y - 2, w + 4, h + 6, "#9b948a");
    rect(x - 1, y - 1, w + 2, h + 2, "#495867");
    const step = w / cols,
      rise = h / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const left = x + step * col,
          top = y + rise * row;
        const tint = (col * 7 + row * 3) % 5;
        rect(
          left,
          top,
          step,
          rise,
          ["#7494a1", "#64818f", "#86a3ad", "#7695a0", "#668694"][tint],
        );
        rect(left, top, step, rise * 0.35, "#f2fbff2e");
        rect(left, top + rise * 0.36, step, 1.1, "#435965");
        rect(left, top, 1.5, rise, "#384c57");
        rect(left + 1.5, top, 0.8, rise, "#cad3d1");
        rect(left, top, step, 1.5, "#364d5b");
        if ((col + row * 3 + Math.floor(x)) % 5 < 3) {
          night.fillStyle = "#ffdaa4";
          night.fillRect(left + 2.4, top + 2, step - 3.2, rise * 0.33 - 1.5);
          night.fillRect(
            left + 2.4,
            top + rise * 0.36 + 2,
            step - 3.2,
            rise * 0.64 - 3,
          );
        }
      }
    }
    rect(x, y + h, w, 2, "#d6d8cf");
  }
  function lettering(text, x, y, size, maxWidth, color) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 " + size + "px Arial, Apple SD Gothic Neo, sans-serif";
    rect(x - maxWidth / 2, y - size * 0.54, maxWidth, size * 1.08, "#ecdccc");
    ctx.fillStyle = "#71615777";
    ctx.fillText(text, x + 0.9, y + 1.5, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
    night.font = ctx.font;
    night.textAlign = "center";
    night.textBaseline = "middle";
    night.fillStyle = "#9ebccc";
    night.fillText(text, x, y, maxWidth);
  }
  function stationName(x, y) {
    lettering("영 등 포 역", x, y, 23, 126, "#204b78");
    lettering("Yeongdeungpo Station  永登浦驛", x, y + 16, 8, 136, "#24496a");
  }
  rect(0, 0, width, height, "#ecdccc");
  for (let x = 0; x < width; x += 14) rect(x, 0, 0.6, height, "#cbbfaf");
  for (let y = 0; y < height; y += 14) rect(0, y, width, 0.6, "#cbbfaf");
  if (kind === "street") {
    // KTO 2908321 and iNews24 1859505. Four projecting ribbons flank a recessed light well.
    glazing(548, 83, 96, 446, 6, 10);

    for (let row = 0; row < 4; row++) {
      const y = 124 + row * 73;
      glazing(211, y, 195, 39, 11);
      glazing(678, y, 238, 39, 14);
      for (const x of [410, 445, 482, 519, 661, 937]) {
        const top = y + (x === 445 || x === 519 ? 0 : 39);
        rect(x, top, 5, 35, "#54646a");
        rect(x, top, 1.4, 35, "#263e4c");
      }
      for (const x of [253, 332, 805, 884]) rect(x, y + 40, 4, 32, "#5b696b");
    }
    for (const x of [263, 335, 410, 445, 482, 519, 659, 874, 932])
      rect(x, 405, 5, 41, "#5b686c");
    glazing(435, 125, 108, 41, 6);
    ctx.fillStyle = "#514648";
    ctx.beginPath();
    ctx.arc(298, 98, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f0e7dc";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(294, 103);
    ctx.bezierCurveTo(305, 88, 294, 89, 296, 98);
    ctx.quadraticCurveTo(298, 104, 303, 101);
    ctx.stroke();
    lettering("LOTTE", 357, 99, 24, 98, "#4d4747");
    lettering("DEPARTMENT", 445, 94, 8, 72, "#464244");
    lettering("STORE", 433, 103, 8, 42, "#464244");
    stationName(755, 93);
    lettering("LOTTE", 726, 405, 13, 58, "#514949");
    lettering("DEPARTMENT STORE", 726, 415, 5, 65, "#514949");
    lettering("영등포역", 797, 406, 14, 65, "#1f497b");
    glazing(207, 450, 330, 81, 19, 2);
    glazing(652, 449, 282, 82, 16, 2);
    night.fillStyle = "#000";
    night.fillRect(673, 439, 152, 94);
    rect(680, 442, 140, 91, "#2c3941");
    // Entrance published by iNews24 on 2025-06-27. Recessed hall,
    // central information panels and the glazed booth on the right.
    rect(681, 443, 136, 21, "#bfb1a1");
    for (let x = 684; x < 816; x += 12) rect(x, 443, 0.7, 21, "#9a9086");
    rect(681, 464, 136, 5, "#192b34");
    for (const x of [689, 701, 774, 786]) {
      rect(x, 473, 8, 44, "#43545a");
      night.fillStyle = "#ffc77a";
      night.fillRect(x, 474, 8, 2);
    }
    for (let y = 514; y < 532; y += 3) rect(684, y, 105, 2, "#859195");
    for (const x of [714, 729, 744, 759]) {
      rect(x, 469, 13, 63, "#536268");
      rect(x + 1, 480, 11, 36, x === 744 ? "#354449" : "#c5d4d7");
      for (let y = 485; y < 508; y += 5) rect(x + 3, y, 7, 1, "#89999e");
    }
    rect(786, 454, 31, 78, "#c6bcb0");
    glazing(788, 456, 27, 47, 3, 2);
    rect(788, 476, 27, 4, "#23487b");
    night.fillStyle = "#000";
    night.fillRect(788, 476, 27, 4);
    for (const x of [673, 816]) rect(x, 439, 9, 94, "#cfc1b2");
    // The backlit poster hides the glazing behind the metal screen.
    night.fillStyle = "#000";
    night.fillRect(684, 186, 134, 161);
    rect(684, 186, 134, 161, "#394953");
    rect(687, 189, 128, 155, "#b9b7b2");
    for (let x = 689; x < 816; x += 9) rect(x, 189, 1, 154, "#949da0");
    rect(702, 204, 98, 124, "#ebe5d9");
    rect(706, 208, 90, 116, "#708c9c");
    rect(709, 211, 84, 110, "#f5e2cc");
    // Simplified artwork from the KTO reference. Posters rotate over time.
    for (const [x, y, r, color] of [
      [751, 240, 23, "#e7ba52"],
      [751, 275, 28, "#b76349"],
      [745, 265, 12, "#ed9964"],
      [760, 280, 10, "#eca773"],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = "#465a78";
    ctx.beginPath();
    ctx.moveTo(709, 321);
    for (const [x, y] of [
      [709, 305],
      [721, 297],
      [745, 314],
      [777, 299],
      [793, 306],
      [793, 321],
    ])
      ctx.lineTo(x, y);
    ctx.fill();
    night.globalAlpha = 0.65;
    night.drawImage(canvas, 1418, 422, 168, 220, 709, 211, 84, 110);
    night.globalAlpha = 1;
  } else {
    lettering("LOTTE", 152, 142, 16, 72, "#544843");
    stationName(278, 139);
    for (let i = 0; i < 4; i++) {
      // The rail-facing ribbons rise toward the east on the source mesh.
      for (const layer of [ctx, night]) {
        layer.save();
        layer.transform(1, -0.105, 0, 1, 0, 34);
      }
      glazing(198, 181 + i * 62, 174, 32, 12);
      for (const layer of [ctx, night]) layer.restore();
      rect(408, 161 + i * 70, 440, 16, "#c4ab96");
    }
    for (const x of [120, 147, 173, 569, 595, 621, 647, 673])
      for (let y = 176; y < 360; y += 58)
        rect(x, y + (x % 2) * 25, 4, 30, "#5b6b70");
    glazing(685, 181, 70, 160, 5, 5);
    for (const x of [452, 788]) rect(x, 177, 58, 162, "#f5ede0");
    night.fillStyle = "#000";
    night.fillRect(250, 231, 72, 96);
    rect(250, 231, 72, 96, "#9f9992");
    rect(254, 235, 64, 88, "#fff2de");
    rect(258, 240, 56, 78, "#ac5260");
    for (let i = 0; i < 5; i++)
      rect(263 + i * 9, 250 + i * 5, 6, 34, "#edab87");
    lettering("LOTTE", 286, 304, 10, 48, "#863d49");
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.fixedNightWindows = true;
  texture.userData.nightWindows = new THREE.CanvasTexture(mask);
  texture.userData.nightWindows.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function stationElevationMaterial(kind) {
  const map = typeof document === "undefined" ? null : drawElevation(kind);
  // Keep the glass mask continuous across each single, non-repeating elevation.
  const material = createFacadeMaterial(
    {
      color: map ? "#ffffff" : "#ecdccc",
      map,
      side: THREE.DoubleSide,
      roughness: 0.83,
    },
    0.39,
  );
  material.name = "station-kaf-" + kind;
  material.userData.stationSurface = kind;
  return material;
}

export function addStationTrim(root, center) {
  const pieces = [];
  function beam(u, depth, y, w, d, h, color) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    geometry.translate(u, y, -depth);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  // Local depths follow the two projecting walls and the existing entry volume.
  for (let i = 0; i < 4; i++) {
    for (const [u, depth, w] of [
      [25.8, 79.75, 24.6],
      [-35.25, 74, 30],
    ]) {
      const top = 51 - i * 9.125;
      if (u < 0 && (i === 1 || i === 2)) {
        // Break both projecting bands at the billboard edge (x=818).
        beam(-44, depth, top, 12.5, 0.74, 0.28, "#55616b");
        beam(-44, depth, top - 5.1, 12.5, 0.96, 0.34, "#afa99d");
        beam(-50.25, depth, top - 2.54, 0.23, 0.86, 5.3, "#878782");
        continue;
      }
      beam(u, depth, top, w, 0.74, 0.28, "#55616b");
      beam(u, depth, top - 5.1, w, 0.96, 0.34, "#afa99d");
      for (const side of [-1, 1])
        beam(u + (side * w) / 2, depth, top - 2.54, 0.23, 0.86, 5.3, "#878782");
    }
  }
  beam(-29.3, 76.6, 11.5, 19.4, 6.8, 0.32, "#879fa1");
  beam(-29.3, 80, 11.5, 19.6, 0.22, 0.46, "#c9c9c0");
  for (let i = -5; i <= 5; i++)
    beam(-29.3 + i * 1.86, 76.6, 11.7, 0.1, 6.9, 0.18, "#546870");
  // South entrance and shallow porch along the adjacent GIS strip.
  beam(-30, -83.5, 6.2, 18.6, 4.5, 0.34, "#839fa5");
  beam(-30, -85.7, 6.2, 18.8, 0.19, 0.55, "#e7dbc2");
  beam(-12.5, -79, 5.3, 17.5, 6.1, 0.42, "#867d73");
  beam(-12.5, -82, 5.3, 17.6, 0.24, 0.68, "#c6b69e");
  for (const u of [-20, -15, -10, -5])
    beam(u, -81.4, 2.55, 0.36, 0.38, 5.1, "#dfd3bd");
  for (let i = 0; i < 10; i++)
    beam(-38.5 + i * 1.9, -83.5, 6.43, 0.11, 4.6, 0.14, "#526774");
  // Exposed slab edges along the parking wing.
  for (let i = 0; i < 5; i++) {
    beam(99.5, -40.45, 13.15 + i * 4, 42, 0.94, 0.33, "#c3b19a");
    beam(124.65, -6.6, 13.15 + i * 4, 1.45, 58, 0.33, "#c3b19a");
  }
  const trim = new THREE.Mesh(
    mergeGeometries(pieces),
    createFacadeMaterial({ vertexColors: true, roughness: 0.74 }, 0),
  );
  for (const piece of pieces) piece.dispose();
  trim.name = "station-window-frames-and-entry-canopy";
  trim.rotation.y = angle;
  trim.position.set(center.x, 0, -center.y);
  trim.castShadow = trim.receiveShadow = true;
  root.add(trim);
}
