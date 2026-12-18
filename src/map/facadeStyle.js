import config from "./facadePilot.json" with { type: "json" };
import coverage from "../mapCoverage.json" with { type: "json" };
import { buildingCategory } from "./buildingStyle.js";
import photoMatches from "./facadeMatches.json" with { type: "json" };
export const facadePhotoMatch = (id) => photoMatches[String(id)] || null;

export const FACADE_PILOT = config;
// Native LoD4 colour samples (2.8 MB) are fetched from public/data instead of being
// bundled into the main script; until they arrive buildings use typology colours.
let nativeObservations = { buildings: {}, metadata: { counts: {} }, tiles: [] };
export const facadeNativeMatch = (id) =>
  nativeObservations.buildings[String(id)] || null;
export const facadeSourceCounts = () => nativeObservations.metadata.counts;
export function setFacadeObservations(data) {
  if (data?.buildings && data?.metadata) nativeObservations = data;
}
export async function loadFacadeObservations(signal) {
  const response = await fetch(
    `${import.meta.env.BASE_URL}data/facade-native-observations.json`,
    { signal },
  );
  if (!response.ok) throw new Error(`facade observations ${response.status}`);
  setFacadeObservations(await response.json());
}
// A finite display palette keeps shared GPU materials bounded. Raw observed RGB
// remains in the audit; shadowed photography is lifted for readable daytime walls.
const wallPalette = [
  "#f0e9dc",
  "#e3e4df",
  "#d2d9d7",
  "#c1d0d3",
  "#c4beb1",
  "#d9c6a7",
  "#e4b28c",
  "#cf997d",
  "#bd8872",
  "#bd9fa1",
  "#aeb8bd",
  "#9eafb6",
];
const roofPalette = [
  "#aeb2ac",
  "#939b96",
  "#7e8987",
  "#617576",
  "#527b6b",
  "#3f7060",
  "#74938a",
  "#718d99",
  "#997762",
  "#ad7a5c",
  "#a89c85",
  "#c1baaa",
];
function nearestColour(hex, palette, lift = false) {
  let rgb = hex.match(/[a-f0-9]{2}/gi).map((x) => parseInt(x, 16));
  const luma = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  if (lift && luma < 155) rgb = rgb.map((v) => Math.min(245, v + (155 - luma)));
  return palette.reduce(
    (best, colour) => {
      const channels = colour
        .match(/[a-f0-9]{2}/gi)
        .map((x) => parseInt(x, 16));
      const distance = channels.reduce(
        (sum, v, i) => sum + (v - rgb[i]) ** 2,
        0,
      );
      return distance < best.distance ? { colour, distance } : best;
    },
    { colour: palette[0], distance: Infinity },
  ).colour;
}
function variantFor(p) {
  return (
    [...String(p.id || p.name || p.mainUseCode || "")].reduce(
      (h, c) => (h * 31 + c.charCodeAt(0)) >>> 0,
      0,
    ) % 3
  );
}
export const FACADE_STYLES = {
  brick: {
    label: "Rumah bata",
    wall: "#cf8968",
    roof: "#739087",
    bay: 2.65,
    glass: "#688d9b",
  },
  villa: {
    label: "Vila bata",
    wall: "#da9e7a",
    roof: "#7e8987",
    bay: 2.8,
    glass: "#5f8d9c",
  },
  plaster: {
    label: "Hunian plester",
    wall: "#eee5d2",
    roof: "#74938a",
    bay: 2.8,
    glass: "#6a99aa",
  },
  apartment: {
    label: "Apartemen",
    wall: "#f5f8f2",
    roof: "#929d9a",
    bay: 3.3,
    glass: "#6596a8",
    accent: "#67bed9",
  },
  school: {
    label: "Sekolah",
    wall: "#e9ad69",
    roof: "#a69b89",
    bay: 4.0,
    glass: "#7096a0",
    accent: "#8987c6",
  },
  civic: {
    label: "Fasilitas umum",
    wall: "#fff1db",
    roof: "#87999a",
    bay: 3.5,
    glass: "#6896a7",
    accent: "#ff9048",
  },
  office: {
    label: "Gedung kantor",
    wall: "#d2edf5",
    roof: "#6e838d",
    bay: 3.1,
    glass: "#558ba0",
    accent: "#ff9048",
  },
  industrial: {
    label: "Bangunan utilitas",
    wall: "#e8f1eb",
    roof: "#84989c",
    bay: 4,
    glass: "#759da7",
  },
  neutral: {
    label: "Fasad netral",
    wall: "#fff0d3",
    roof: "#8b9992",
    bay: 3,
    glass: "#729ba5",
  },
};
export function inFacadePilot(feature) {
  if (feature.properties?.customModel) return false;
  const polygons =
    feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates]
      : feature.geometry.coordinates;
  const [[w, so], [e, n]] = coverage.bounds;
  const bounds = [[w, so, e, n], ...(coverage.extraBounds || [])];
  return polygons.some((rings) =>
    rings[0].some(([x, y]) =>
      bounds.some(
        ([west, south, east, north]) =>
          x >= west && x <= east && y >= south && y <= north,
      ),
    ),
  );
}
export function facadeProfile(p) {
  const category = p.category || buildingCategory(p);
  const name = `${p.mainUseName || ""} ${p.name || ""}`;
  const structure = p.structureName || "";
  let key = "neutral";
  const floors = Number(p.floors) || Number(p.renderHeightM) / 3.1;
  if (
    category === "apartment" ||
    (floors >= 8 &&
      (category === "home" ||
        /래미안|자이|아파트|힐스테이트|푸르지오/.test(name)))
  )
    key = "apartment";
  else if (category === "school") key = "school";
  else if (/업무시설|오피스텔/.test(name)) key = "office";
  else if (/공장|창고|자동차관련|위험물/.test(name)) key = "industrial";
  else if (category === "facility") key = "civic";
  else if (/벽돌/.test(structure))
    key = /공동주택/.test(name) ? "villa" : "brick";
  else if (category === "home") key = "plaster";
  const match = facadePhotoMatch(p.id);
  const nativeMatch = facadeNativeMatch(p.id);
  const base = FACADE_STYLES[key];
  const variant = variantFor(p);
  const interpreted = {
    ...base,
    wall: [base.wall, nearestColour(base.wall, wallPalette), base.wall][
      variant
    ],
    roof: [base.roof, "#7e8987", "#a89c85"][variant],
  };
  const sampled = nativeMatch
    ? {
        wall: nearestColour(nativeMatch.wall.hex, wallPalette, true),
        roof: nativeMatch.roof
          ? nearestColour(nativeMatch.roof.hex, roofPalette)
          : interpreted.roof,
      }
    : {};
  const style = { ...interpreted, ...sampled, ...(match?.style || {}) };
  return {
    key,
    ...style,
    materialKey: match
      ? `${key}:${p.id}`
      : `${key}:${nativeMatch ? "native" : "typology"}:${style.wall}`,
    match,
    nativeMatch,
    floors: Math.max(
      1,
      Math.min(
        150,
        Math.round(Number(p.floors) || Number(p.renderHeightM) / 3.1 || 2),
      ),
    ),
    evidence: match
      ? "photo-observation"
      : nativeMatch
        ? "native-texture-colour"
        : "typology-interpretation",
  };
}
