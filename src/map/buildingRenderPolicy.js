// Display policy, not a claim that a structure is absent on Kakao/Skyview.
// Keep the original registry files intact for later reference checks.
import { nativeModelHeight } from "./buildingStyle.js";
export function footprintAreaM2(geometry) {
  const polygons =
    geometry?.type === "Polygon"
      ? [geometry.coordinates]
      : geometry?.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  const ringArea = (ring) => {
    if (!ring?.length) return 0;
    const [lon, lat] = ring[0];
    const xScale = 111319.490793 * Math.cos((lat * Math.PI) / 180);
    const points = ring.map(([x, y]) => [
      (x - lon) * xScale,
      (y - lat) * 111319.490793,
    ]);
    return (
      Math.abs(
        points.reduce((sum, a, i) => {
          const b = points[(i + 1) % points.length];
          return sum + a[0] * b[1] - b[0] * a[1];
        }, 0),
      ) / 2
    );
  };
  return polygons.reduce(
    (sum, [outer, ...holes]) =>
      sum +
      Math.max(0, ringArea(outer) - holes.reduce((n, r) => n + ringArea(r), 0)),
    0,
  );
}

export function buildingRenderDecision(
  feature,
  { protectedBuilding = false } = {},
) {
  const p = feature.properties || {};
  const reference = `${p.attributeSource || ""} ${p.footprintSource?.reference || ""}`;
  // An address/coordinate alone never authorizes generating a building volume.
  const official =
    /VWorld|브이월드|국토교통부|AL_D010/i.test(reference) ||
    ["official-gis", "field-survey"].includes(p.footprintSource?.kind);
  if (!official || /OpenStreetMap|OpenFreeMap|\bOSM\b/i.test(reference))
    return { visible: false, reason: "unsupported-footprint" };
  if (protectedBuilding) return { visible: true, reason: "curated-spot" };
  if (footprintAreaM2(feature.geometry) < 30)
    return { visible: false, reason: "small-structure-awaiting-review" };
  const nativeHeight = nativeModelHeight(p);
  if (!(Number(p.heightM) > 0 && Number(p.heightM) <= 500) && !nativeHeight)
    return { visible: true, reason: "estimated-display-height" };
  if (nativeHeight && !(Number(p.heightM) > 0))
    return { visible: true, reason: "native-vworld-model-height" };
  return { visible: true, reason: "registry-footprint" };
}

export function vworldBasemap(key) {
  return key?.trim()
    ? {
        type: "raster",
        tiles: [
          `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(key.trim())}/Base/{z}/{y}/{x}.png`,
        ],
        tileSize: 256,
        minzoom: 6,
        maxzoom: 19,
        attribution:
          '© <a href="https://www.vworld.kr/">국토교통부 · VWorld</a>',
      }
    : null;
}
