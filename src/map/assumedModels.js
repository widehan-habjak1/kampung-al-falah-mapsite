import { createMosqueExterior } from "./mosqueExterior.js";
import * as THREE from "three";
// A height assumption changes the main GIS volume, not its renderer ownership.
export const hasDedicatedExterior = (feature) =>
  feature?.properties.role === "mosque";

function canvasTexture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** GIS perimeter and street-facing photo interpretation, with explicit assumed height. */
export function createPhotoMosque(feature, origin) {
  const brick = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = "#9a8d7e";
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 16; row++)
      for (let col = -1; col < 5; col++) {
        ctx.fillStyle = ["#8b453a", "#9b5041", "#ad614e", "#793b34"][
          (row * 7 + col + 8) % 4
        ];
        const x = col * 128 + (row % 2) * 64;
        ctx.fillRect(x + 3, row * 32 + 3, 122, 26);
        ctx.fillStyle = "rgba(35,24,20,.25)";
        ctx.fillRect(x + 5, row * 32 + 23, 118, 4);
      }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  const signTexture = canvasTexture(1536, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, "#588ea0");
    gradient.addColorStop(1, "#479e98");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e7ecda";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = "#eff1d9";
    ctx.font = "bold 83px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("MASJID AL-FALAH SEOUL", w * 0.48, 113, w * 0.78);
    ctx.fillRect(w * 0.095, 135, w * 0.77, 3);
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(
      "MERAJUT UKHUWAH ISLAMIYAH MENUJU JANNAH",
      w * 0.48,
      180,
      w * 0.76,
    );
    ctx.beginPath();
    ctx.arc(w * 0.93, 112, 66, 0, Math.PI * 2);
    ctx.fillStyle = "#eee9ce";
    ctx.fill();
    ctx.fillStyle = "#55a36e";
    ctx.beginPath();
    ctx.arc(w * 0.93, 112, 49, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e4dc54";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("IKMI", w * 0.93, 122);
  });
  const logoTexture = new THREE.TextureLoader().load(
    `${import.meta.env.BASE_URL}assets/ikmi.png`,
  );
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  const serviceTexture = canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e7eee9";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#789dad";
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#244a65";
    ctx.textAlign = "center";
    ctx.font = "58px Georgia";
    ctx.fillText("Masjid Al-Falah", w * 0.48, 112, w * 0.77);
    ctx.font = "24px sans-serif";
    ctx.fillText("Center of Islamic Studies Seoul", w * 0.48, 174, w * 0.8);
  });
  return createMosqueExterior(feature, origin, {
    brick,
    sign: signTexture,
    logo: logoTexture,
    service: serviceTexture,
  });
}

export function disposeBuilding(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    if (o.material)
      for (const m of [].concat(o.material)) {
        m.map?.dispose();
        m.dispose();
      }
  });
}
