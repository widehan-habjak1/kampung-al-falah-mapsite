import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import native from "./singilLod4.json" with { type: "json" };
import { createFacadeMaterial } from "./facadeMaterial.js";

export const SINGIL_ID = "11560-18456-506892";
export const SINGIL_HEIGHT = Number(native.heightM.toFixed(2));
const center = [126.9172249, 37.5170318];
const angle = THREE.MathUtils.degToRad(11),
  c = Math.cos(angle),
  s = Math.sin(angle);
// Dimensions in local metres. Four elevations, service walls and the roof
// share an atlas. The pitch of the skylights comes from the native mesh.
const W = 52,
  H = 26;
function uv(cell, x, y) {
  return [
    ((cell % 2) + THREE.MathUtils.clamp(x / W, 0.002, 0.998)) / 2,
    (Math.floor(cell / 2) + THREE.MathUtils.clamp(y / H, 0.004, 0.996)) / 3,
  ];
}
function atlas() {
  const canvas = document.createElement("canvas"),
    scale = 20;
  canvas.width = 2 * W * scale;
  canvas.height = 3 * H * scale;
  const mask = canvas.cloneNode(),
    day = canvas.getContext("2d"),
    night = mask.getContext("2d");
  const layers = [day, night];
  for (const g of layers) g.scale(scale, scale);
  function box(x, y, w, h, tint, light = "#000") {
    day.fillStyle = tint;
    day.fillRect(x, H - y - h, w, h);
    night.fillStyle = light;
    night.fillRect(x, H - y - h, w, h);
  }
  function label(text, x, y, size, width, color) {
    for (const g of layers) {
      g.font = "bold " + size + "px Arial, Apple SD Gothic Neo, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      if (g === day) {
        g.fillStyle = "#21374a88";
        g.fillText(text, x + 0.04, H - y + 0.06, width);
      }
      g.fillStyle = g === day ? color : "#c8dcff";
      g.fillText(text, x, H - y, width);
    }
  }
  function pane(x, y, w, h, lit) {
    box(x - 0.08, y - 0.08, w + 0.16, h + 0.16, "#cedbd2");
    box(x, y, w, h, "#254550");
    box(
      x + 0.1,
      y + 0.12,
      w - 0.2,
      h - 0.24,
      "#507982",
      lit ? "#ffd597" : "#122532",
    );
    box(
      x + 0.1,
      y + h * 0.61,
      w - 0.2,
      h * 0.34,
      "#88a9a8",
      lit ? "#ffebc2" : "#1f3f4f",
    );
    box(x, y + h * 0.59, w, 0.075, "#274a50");
    box(x - 0.03, y - 0.05, w + 0.06, 0.09, "#dce6d8");
  }
  function board(x, y, w, h) {
    box(x, y, w, h, "#809394");
    for (let Y = y; Y < y + h - 0.12; Y += 0.36) box(x, Y, w, 0.26, "#e3e7dc");
    label("신 길 역", x + w / 2, y + h * 0.63, h * 0.6, w * 0.88, "#144684");
  }
  for (let cell = 0; cell < 6; cell++) {
    for (const g of layers) {
      g.save();
      g.translate((cell % 2) * W, (2 - Math.floor(cell / 2)) * H);
      g.beginPath();
      g.rect(0, 0, W, H);
      g.clip();
    }
    box(0, 0, W, H, "#c1d5be");
    for (let j = 0; j < W; j += 2.1) box(j, 0, 0.045, H, "#678a81");
    for (let j = 0; j < H; j += 1.2) box(0, j, W, 0.045, "#658780");
    box(0, 0, W, 7.9, "#5b6c69");
    for (let j = 0; j < W; j += 2.1) box(j, 0, 0.065, 8, "#3d5354");
    for (let j = 0.7; j < 7.9; j += 0.7) box(0, j, W, 0.038, "#485a58");
    for (const y of [7.7, 11, 15.86]) box(0, y, W, 0.39, "#498984");
    if (cell === 0) {
      // Exit 2, city photo published 2025-05-14.
      // https://mediahub.seoul.go.kr/archives/2014389
      for (const x of [7.5, 10.4, 13.4, 33.6])
        pane(x, 9.5, 1.32, 3.65, x % 2 === 0);
      box(15.9, 0, 16.8, 19, "#c8dbc7");
      for (let j = 15.9; j < 32.7; j += 1.68) box(j, 0, 0.042, 19, "#67857c");
      for (let j = 8.3; j < 19; j += 1.27) box(15.9, j, 16.8, 0.05, "#7d968d");
      for (const y of [10.8, 13.3, 18.45]) box(15.9, y, 16.8, 0.44, "#508e89");
      for (const j of [0, 1, 2, 3, 6, 7, 8, 9])
        pane(17.5 + j * 1.42, 13.76, 0.81, 2.43, j % 3 !== 0);
      pane(23.08, 15.1, 2.82, 1.1, false);
      box(17.1, 0, 14.4, 10.78, "#20363d");
      box(17.1, 8.85, 14.4, 1.93, "#4d4940");
      for (let k = 0; k < 12; k++)
        pane(17.25 + k * 1.18, 0.35, 1.13, 8.34, k % 4 < 2);
      for (let k = 0; k < 12; k++)
        box(17.1, 6 + k * 0.23, 14.4, 0.045, "#b5c7bf");
      box(21.65, 0, 0.86, 10.8, "#b1c7b7");
      box(15.9, 10.55, 16.8, 0.94, "#225d9e", "#0d305f");
      label(
        "138  신 길 역   Singil Station   新吉驛",
        23.5,
        11,
        0.56,
        9.5,
        "#fff",
      );
      label("② 번출입구", 29.94, 11, 0.47, 2.65, "#fff");
      board(21.7, 18.75, 5.44, 3.84);
    } else if (cell === 1) {
      // North plaza, published 2026-01-11. https://invitetour.tistory.com/3220
      for (let k = 0; k < 12; k++)
        pane(7.1 + k * 3.02, 9.3, 1.49, k < 3 ? 3.38 : 2.21, k % 4 === 2);
      board(20.8, 16, 9.8, 3.42);
      label("Singil Station   新吉驛", 25.65, 16.62, 0.65, 8, "#17437b");
    } else if (cell === 2) {
      for (const x of [6.8, 9.9, 13, 20.2, 23.3, 26.4, 37.8, 40.9])
        pane(x, 9.56, 1.53, 3.3, x < 16 || x > 36);
      for (const [x, w] of [
        [15, 4.4],
        [29.1, 6],
        [44.8, 4.7],
      ]) {
        box(x, 0, w, 13, "#26434a");
        for (let j = 1; j < w; j += 1.2) box(x + j, 0, 0.1, 10.5, "#506668");
        box(x, 10.5, w, 3.4, "#31877a");
        for (let j = 0.25; j < w; j += 0.64)
          box(x + j, 10.5, 0.075, 3.4, "#79b9a7");
        box(x, 10.4, w, 0.19, "#cee2cf");
      }
    } else if (cell === 3) {
      for (const x of [16.5, 19.55, 30.5, 33.5, 36.5, 39.5, 42.5, 45.5])
        pane(x, 9.85, 1.4, 3.08, x < 35);
      box(23.3, 0, 6.5, 12.35, "#8c9f94");
      for (let j = 0; j < 6; j++)
        box(23.4 + j * 1.09, 0, 0.08, 12.3, "#526c6a");
      box(23.2, 11.7, 6.6, 0.6, "#448478");
      board(21.85, 16, 9.4, 3.35);
      label("Singil Station   新吉驛", 26.55, 16.6, 0.6, 8, "#17437b");
    } else if (cell === 4) {
      for (const x of [6, 9, 12, 15, 18]) pane(x, 9.6, 1.4, 3.15, x === 12);
      box(0, 18.6, W, 5, "#96a6a4");
      for (let x = 0; x < W; x += 1.2) box(x, 18.6, 0.11, 4, "#657675");
    } else {
      box(0, 0, W, H, "#b5afa1");
      for (let x = 1; x < W; x += 2) box(x, 0, 0.06, H, "#898d84");
      for (let y = 1; y < H; y += 1.6) box(0, y, W, 0.05, "#909287");
    }
    for (const g of layers) g.restore();
  }
  const map = new THREE.CanvasTexture(canvas),
    maskTex = new THREE.CanvasTexture(mask);
  for (const t of [map, maskTex]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  map.userData.fixedNightWindows = true;
  map.userData.nightWindows = maskTex;
  return map;
}

export function createSingilGeometry(project) {
  const origin = project(center),
    positions = [],
    uvs = [],
    groups = [[], []];
  for (const part of native.parts) {
    const vertices = part.positions.map(([lon, lat, z]) => {
      const p = project([lon, lat]);
      return new THREE.Vector3(p.x, z, -p.y);
    });
    for (let i = 0; i < part.indices.length; i += 3) {
      const face = part.indices.slice(i, i + 3).map((j) => vertices[j]);
      const local = face.map((v) => {
        const x = v.x - origin.x,
          y = -v.z - origin.y;
        return [x * c - y * s, x * s + y * c, v.y];
      });
      const [u, d] = [0, 1].map(
        (j) => local.reduce((sum, v) => sum + v[j], 0) / 3,
      );
      const n = new THREE.Triangle(...face).getNormal(new THREE.Vector3());
      const east = n.x * c + n.z * s,
        north = n.x * s - n.z * c;
      const skylight =
        local.every(
          ([x, y, h]) => Math.abs(x) < 4.2 && Math.abs(y) < 10.2 && h < 16.8,
        ) && local.some((p) => p[2] > 16.35);
      let cell = 4;
      if (Math.abs(n.y) > 0.6) cell = 5;
      else if (east < -0.97 && u < -16) cell = 0;
      else if (north > 0.97 && d > 19) cell = 1;
      else if (east > 0.97 && u > 20) cell = 2;
      else if (north < -0.97 && d < -19) cell = 3;
      for (const [j, v] of face.entries()) {
        const [x, y, h] = local[j];
        groups[Number(skylight)].push(positions.length / 3);
        positions.push(...v.toArray());
        const along = [
          -y,
          -x,
          y,
          x,
          east < -0.7 && north < -0.3 ? -y - 28 : Math.abs(east) > 0.6 ? -y : x,
          x,
        ][cell];
        uvs.push(...uv(cell, 26 + along, cell === 5 ? 13 + y * 0.48 : h));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(groups.flat());
  geometry.addGroup(0, groups[0].length, 0);
  geometry.addGroup(groups[0].length, groups[1].length, 1);
  geometry.computeVertexNormals();
  return geometry;
}
export function createSingilModel(project) {
  const root = new THREE.Group(),
    origin = project(center);
  root.name = "singil-station";
  root.userData = {
    buildingId: SINGIL_ID,
    modelId: native.modelId,
    heightM: native.heightM,
    source: native.tileUrl,
  };
  const map = typeof document === "undefined" ? null : atlas();
  const facade = createFacadeMaterial(
    { map, side: THREE.DoubleSide, roughness: 0.8 },
    0.32,
  );
  const skylight = createFacadeMaterial(
    { color: "#92b8be", roughness: 0.37, side: THREE.DoubleSide },
    0.28,
  );
  const mesh = new THREE.Mesh(createSingilGeometry(project), [
    facade,
    skylight,
  ]);
  mesh.name = "singil-native-lod4";
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  const boxes = [];
  function beam(x, y, z, w, d, h, color) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, z, -y);
    const tint = new THREE.Color(color),
      colors = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < colors.length; j += 3) tint.toArray(colors, j);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    boxes.push(g);
  }
  // Narrow reveal and projecting lintel on the west entrance.
  for (const y of [-6.06, 3.89, 9.5])
    beam(-18.56, y, 5.23, 0.53, y === 3.89 ? 0.84 : 1.18, 10.46, "#aec5b4");
  beam(-18.61, 1.72, 10.47, 0.76, 16.89, 0.15, "#4d696d");
  beam(-18.54, 1.72, 11.57, 0.46, 16.89, 0.1, "#9ea79d");
  for (let i = 0; i < 3; i++)
    beam(-18.52, -6 + i * 7.5, 19.04, 0.5, 0.32, 0.15, "#476467");
  const trim = new THREE.Mesh(
    mergeGeometries(boxes),
    new THREE.MeshStandardMaterial({ vertexColors: true }),
  );
  for (const b of boxes) b.dispose();
  trim.rotation.y = -angle;
  trim.position.set(origin.x, 0, -origin.y);
  trim.castShadow = trim.receiveShadow = true;
  root.add(trim);
  return root;
}
