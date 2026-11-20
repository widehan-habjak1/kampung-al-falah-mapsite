import boundary from "./districtBoundary.json" with { type: "json" };
import { containsBuilding } from "./buildingStyle.js";
export const DISTRICT_BOUNDARY = boundary;
export const DISTRICT_GEOMETRY = boundary.features[0].geometry;
/** Exact administrative polygon, including holes and detached islands. */
export function inDistrict(coords) {
  return (
    Array.isArray(coords) &&
    coords.length === 2 &&
    coords.every(Number.isFinite) &&
    containsBuilding(DISTRICT_GEOMETRY, coords)
  );
}
