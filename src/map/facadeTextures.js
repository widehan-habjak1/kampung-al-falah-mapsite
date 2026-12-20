import * as THREE from "three";

// Original procedural artwork inspired by the user's VWorld view. These are
// typology tiles, not scraped photographs or textures of a particular building.
export function createFacadeTexture(profile, ground = false) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 384;
  const c = canvas.getContext("2d"),
    W = 256,
    H = 384;
  const nightCanvas = document.createElement("canvas");
  nightCanvas.width = W;
  nightCanvas.height = H;
  const night = nightCanvas.getContext("2d");
  night.fillStyle = "#000000";
  night.fillRect(0, 0, W, H);
  c.fillStyle = profile.wall;
  c.fillRect(0, 0, W, H);
  if (["brick", "villa", "school"].includes(profile.key)) {
    c.fillStyle = "#b3a18a";
    c.fillRect(0, 0, W, H);
    for (let row = 0; row < 32; row++)
      for (let col = -1; col < 9; col++) {
        const x = col * 32 + (row % 2) * 16,
          y = row * 12;
        c.fillStyle = profile.wall;
        c.fillRect(x + 1, y + 1, 30, 10);
        c.fillStyle =
          (row + col) % 3 ? "rgba(66,38,28,.08)" : "rgba(240,200,166,.16)";
        c.fillRect(x + 2, y + 2, 28, 7);
      }
  } else {
    c.strokeStyle = "rgba(88,99,92,.13)";
    c.lineWidth = 1;
    for (let y = 0; y < H; y += 96) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    for (let x = 0; x < W; x += 128) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function pane(x, y, w, h, cols = 2, rows = 1) {
    // Emission is confined to glass; walls, roof bands and frames stay unlit.
    night.fillStyle = ground ? "#ffda9b" : "#ffd18a";
    night.fillRect(x, y, w, h);
    night.fillStyle = "#000000";
    for (let i = 0; i <= cols; i++)
      night.fillRect(x + (w * i) / cols - 1.5, y, 3, h);
    for (let i = 0; i <= rows; i++)
      night.fillRect(x, y + (h * i) / rows - 1.5, w, 3);
    rect(x - 7, y - 7, w + 14, h + 14, "rgba(32,44,43,.35)");
    rect(x - 3, y - 3, w + 6, h + 6, "#e0e0d1");
    rect(x, y, w, h, profile.glass);
    const shade = c.createLinearGradient(x, y, x + w, y + h);
    shade.addColorStop(0, "rgba(224,240,255,.2)");
    shade.addColorStop(0.5, "rgba(58,81,83,.1)");
    shade.addColorStop(1, "rgba(29,52,56,.28)");
    c.fillStyle = shade;
    c.fillRect(x, y, w, h);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.fillStyle = "rgba(232,244,231,.16)";
    c.beginPath();
    c.moveTo(x, y + h * 0.62);
    c.lineTo(x + w, y + h * 0.1);
    c.lineTo(x + w, y + h * 0.33);
    c.lineTo(x, y + h * 0.84);
    c.fill();
    c.restore();
    for (let i = 0; i <= cols; i++)
      rect(x + (w * i) / cols - 1.5, y, 3, h, "#c2cac2");
    for (let i = 0; i <= rows; i++)
      rect(x, y + (h * i) / rows - 1.5, w, 3, "#c2cac2");
    rect(x - 8, y + h + 4, w + 16, 7, "#e6e2d2");
    rect(x - 8, y + h + 11, w + 16, 4, "rgba(38,48,42,.25)");
  }
  const key = profile.key;
  if (profile.pattern === "kbri-plaque") {
    c.textAlign = "center";
    c.fillStyle = "#6e592f";
    c.font = "bold 15px sans-serif";
    c.fillText("KEDUTAAN BESAR", W / 2, 133, W - 30);
    c.fillText("REPUBLIK INDONESIA", W / 2, 155, W - 30);
    c.font = "14px sans-serif";
    c.fillText("인도네시아 대사관", W / 2, 178, W - 30);
  } else if (
    profile.pattern === "kbri-front" ||
    profile.pattern === "kbri-ribbon"
  ) {
    // One texture spans the wall height. Position the ribbon glazing by elevation.
    const yAt = (meters) => H * (1 - meters / 24);
    for (const sill of [1.2, 5.15, 9.15, 13.15]) {
      const top = yAt(sill + 1.35);
      pane(7, top, W - 14, yAt(sill) - top, 12, 1);
    }
    if (profile.pattern === "kbri-front")
      rect(0, yAt(16.85), W, yAt(16.14) - yAt(16.85), "#b72c40");
  } else if (profile.pattern === "assembly-glass") {
    rect(0, 0, W, H, profile.wall);
    pane(12, 18, 232, 348, 2, 1);
  } else if (profile.pattern === "station-stone") {
    // Light station stone piers with narrow inset windows, distinct from the
    // wide glazing bays. Drawn in the same KAF canvas/material system.
    rect(0, 0, W, H, profile.wall);
    for (let y = 0; y < H; y += 64) rect(0, y, W, 1, "#d3d0c4");
    for (let x = 0; x < W; x += 128) rect(x, 0, 1, H, "#d8d5c9");
    pane(105, 92, 46, 154, 1, 2);
    rect(0, 353, W, 10, "#dbd9cd");
  } else if (profile.pattern === "daebang-station") {
    // Grey tile cladding with blue bands (public street photo, 대방역).
    rect(0, 0, W, H, profile.wall);
    for (let y = 0; y < H; y += 32) rect(0, y, W, 1.5, "#c3c7c6");
    for (let x = 0; x < W; x += 32) rect(x, 0, 1.5, H, "#c8cccb");
    rect(0, 0, W, 16, profile.accent);
    if (ground) {
      rect(0, 70, W, 34, profile.accent);
      pane(14, 118, 228, 230, 4, 1);
    } else {
      rect(0, 330, W, 14, profile.accent);
      for (const x of [12, 132]) {
        rect(x - 3, 90, 118, 166, "#2f4f4d");
        pane(x, 93, 112, 160, 3, 2);
      }
    }
  } else if (profile.pattern === "janghoon-pink") {
    // Pink plaster, grey floor band and dark window rows (user photos, 장훈고).
    rect(0, 0, W, H, profile.wall);
    rect(0, 300, W, 60, profile.accent);
    for (const x of [16, 136]) {
      rect(x - 4, 96, 112, 176, "#3d4a52");
      pane(x, 100, 104, 168, 2, 1);
    }
  } else if (profile.pattern === "samhwan-end") {
    rect(0, 0, W, H, profile.wall);
    rect(0, 0, 13, H, "#c4cac7");
    rect(242, 0, 14, H, "#d0d4cd");
  } else if (profile.pattern === "samhwan") {
    rect(42, 0, 173, H, "#424f59");
    pane(57, 33, 140, 231, 2, 2);
    rect(49, 280, 155, 64, "#54616a");
    for (let x = 55; x < 205; x += 13) rect(x, 283, 2, 49, "#b9c6c4");
    rect(46, 276, 162, 6, "#d3d9d0");
    rect(42, 345, 173, 15, "#d4d8cd");
  } else if (ground && ["civic", "office"].includes(key)) {
    rect(12, 42, 232, 44, profile.accent);
    rect(19, 50, 218, 27, "#d4dfda");
    pane(20, 109, 216, 242, 4, 1);
    rect(124, 114, 5, 237, "#475e60");
    rect(114, 245, 3, 25, "#e8e9da");
    rect(0, 365, W, 19, "#b4b6aa");
  } else if (key === "apartment") {
    rect(0, 0, 24, H, "#e9e8dd");
    rect(232, 0, 24, H, "#cbcec3");
    rect(25, 0, 13, H, profile.accent);
    rect(218, 0, 12, H, "#c2d9dc");
    pane(48, 48, 157, 226, 3, 2);
    rect(37, 282, 178, 56, "#c0c9c5");
    for (let i = 0; i < 13; i++) rect(42 + i * 13, 285, 2, 42, "#edf0e7");
    rect(34, 278, 185, 6, "#f2f1e7");
    rect(29, 337, 197, 14, "#ecebdc");
    rect(29, 351, 197, 5, "rgba(44,62,62,.2)");
  } else if (key === "school") {
    rect(0, 0, W, 29, "#ddd9c6");
    rect(0, 311, W, 27, "#e3dfcc");
    rect(0, 338, W, 5, "rgba(47,50,43,.17)");
    pane(17, 105, 222, 154, 5, 1);
    rect(0, 0, 12, H, "#d3cbb8");
    rect(0, 31, W, 7, profile.accent);
  } else if (key === "office") {
    pane(12, 22, 232, 333, 3, 3);
    rect(0, 0, 9, H, "#dbe2d9");
    rect(247, 0, 9, H, "#aebcb6");
    rect(0, 365, W, 19, "#d0d6ca");
  } else if (key === "civic") {
    rect(0, 0, 17, H, "#e6e5d8");
    rect(239, 0, 17, H, "#adb8ae");
    pane(41, 65, 174, 214, 3, 2);
    rect(0, 327, W, 15, "#b1b9b1");
    rect(22, 327, 45, 15, profile.accent);
  } else if (key === "industrial") {
    for (let x = 0; x < W; x += 14) rect(x, 0, 2, H, "rgba(57,76,72,.13)");
    pane(26, 65, 204, 94, 4, 1);
    rect(0, 350, W, 34, "#a4afa5");
  } else {
    pane(52, 85, 152, 167, 2, 1);
    if (key === "brick" || key === "villa") {
      rect(212, 257, 31, 26, "#d7d6c9");
      for (let i = 0; i < 5; i++) rect(216, 262 + i * 4, 23, 1, "#8d9b93");
      rect(0, 343, W, 9, "#c7bca6");
      rect(0, 352, W, 4, "rgba(61,47,38,.2)");
      if (key === "villa") {
        for (let x = 49; x < 210; x += 13) rect(x, 211, 2, 43, "#a5ada4");
        rect(48, 210, 159, 3, "#a5ada4");
      }
    } else {
      rect(0, 347, W, 12, "#c0c3b6");
      rect(212, 255, 28, 25, "#bec7bd");
    }
    if (ground) {
      rect(5, 172, 34, 189, "#586b65");
      rect(8, 175, 28, 180, "#7f8980");
      rect(29, 265, 3, 14, "#e0dfcd");
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  const nightTexture = new THREE.CanvasTexture(nightCanvas);
  nightTexture.colorSpace = THREE.SRGBColorSpace;
  nightTexture.wrapS = nightTexture.wrapT = THREE.RepeatWrapping;
  nightTexture.anisotropy = 4;
  texture.userData.nightWindows = nightTexture;
  return texture;
}
