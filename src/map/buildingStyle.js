export const BUILDING_COLORS = {
  home: "#20c673",
  apartment: "#67bed9",
  facility: "#ff9048",
  school: "#8987c6",
  mosque: "#098da7",
  other: "#91b2ae",
};
export function buildingCategory(p) {
  const code = String(p.mainUseCode || "")
    .replace(/\0/g, "")
    .padStart(5, "0")
    .slice(0, 2);
  const name = `${p.mainUseName || ""} ${p.name || ""}`;
  if (
    code === "10" ||
    /초등학교|중학교|고등학교|대학교|유치원|교육연구/.test(name)
  )
    return "school";
  // 공동주택 also includes villas and dormitories; require an explicit apartment label.
  if (
    /아파트|\bapartments?\b|\bapartemen\b/i.test(name) ||
    p.building === "apartments"
  )
    return "apartment";
  if (
    ["01", "02"].includes(code) ||
    /단독주택|공동주택|아파트|기숙사/.test(name)
  )
    return "home";
  if (
    [
      "03",
      "04",
      "05",
      "06",
      "07",
      "08",
      "09",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "28",
      "29",
    ].includes(code) ||
    /주민센터|구청|치안센터|경찰|보건|우체국|도서관|시장/.test(name)
  )
    return "facility";
  return "other";
}
export function nativeModelHeight(p) {
  const height = Number(p.modelHeightM), source = p.modelHeightSource;
  if (!(height > 0 && height <= 500) || source?.kind !== "vworld-3d-model" || !source.reference) return null;
  const iou = Number(source.matchIoU);
  const strong = iou >= (source.samePnu === true ? .8 : .9);
  const aligned = iou >= .65 && Number(source.footprintCoverage) >= .8 && Number(source.modelCoverage) >= .8;
  return strong || aligned ? height : null;
}
export function buildingAppearance(p, { category } = {}) {
  category = category || buildingCategory(p);
  if (category === "home" && buildingCategory(p) === "apartment")
    category = "apartment";
  const height = Number(p.heightM);
  if (height > 0 && height <= 500)
    return {
      category,
      categoryColor: BUILDING_COLORS[category],
      renderHeightM: height,
      heightKind: "official-gis",
      heightEstimated: false,
    };
  const modelHeight = nativeModelHeight(p);
  if (modelHeight)
    return {
      category,
      categoryColor: BUILDING_COLORS[category],
      renderHeightM: modelHeight,
      heightKind: "vworld-3d-model",
      heightEstimated: false,
    };
  return {
    category,
    categoryColor: BUILDING_COLORS[category],
    ...estimatedDisplayHeight(p, category),
  };
}
// Display completion only: never write these values into registry/model heights.
// Prefer recorded above-ground floors; category defaults are illustrative.
export function estimatedDisplayHeight(p, category = buildingCategory(p)) {
  const floors = Number(p.floors);
  const perFloor = ["school", "facility", "mosque"].includes(category) ? 3.5 : 3.1;
  if (Number.isInteger(floors) && floors > 0 && floors <= 140)
    return {
      renderHeightM: Math.round(floors * perFloor * 100) / 100,
      heightKind: "estimated-floors",
      heightEstimated: true,
      heightEstimateBasis: `${floors} × ${perFloor} m`,
    };
  const defaults = { home: 6.2, apartment: 31, school: 10.5, facility: 10.5, mosque: 7, other: 6.2 };
  return {
    renderHeightM: defaults[category] || defaults.other,
    heightKind: "estimated-typology",
    heightEstimated: true,
    heightEstimateBasis: category,
  };
}
function containsRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [u, v] = ring[j];
    if (
      y > point[1] !== v > point[1] &&
      point[0] < ((u - x) * (point[1] - y)) / (v - y) + x
    )
      inside = !inside;
  }
  return inside;
}
export function containsBuilding(geometry, point) {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(
    (rings) =>
      containsRing(point, rings[0]) &&
      !rings.slice(1).some((r) => containsRing(point, r)),
  );
}
// A POI is matched only to a footprint containing it, not to an arbitrary neighbour.
export function matchSpotBuilding(features, point) {
  return features.find((f) => containsBuilding(f.geometry, point));
}

// A school POI may sit in its yard. Resolve only a nearby named registry
// building in that campus, never an arbitrary neighbouring house.
export function matchSchoolBuilding(features, place) {
  if (place.amenity !== "school" || !place.coords) return null;
  const stem = (place.ko || "").replace(
    /초등학교|고등학교|중학교|학교|\s/g,
    "",
  );
  if (stem.length < 2) return null;
  return (
    features
      .map((f) => {
        if (!(f.properties.name || "").replace(/\s/g, "").includes(stem))
          return null;
        const points = f.geometry.coordinates.flat(
          f.geometry.type === "Polygon" ? 1 : 2,
        );
        const center = points
          .reduce((sum, p) => [sum[0] + p[0], sum[1] + p[1]], [0, 0])
          .map((x) => x / points.length);
        const distance = Math.hypot(
          (center[0] - place.coords[0]) * 88000,
          (center[1] - place.coords[1]) * 111000,
        );
        return distance < 180 ? { feature: f, distance } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance)[0]?.feature || null
  );
}
