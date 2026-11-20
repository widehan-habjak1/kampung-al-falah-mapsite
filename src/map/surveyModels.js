import * as THREE from "three";
import { buildingKey, validCoordinates } from "../residents.js";

const R = 6378137;
const rad = Math.PI / 180;
const trustedKinds = new Set(["official-gis", "field-survey"]);

function hasEvidence(value) {
  return (
    value &&
    trustedKinds.has(value.kind) &&
    typeof value.reference === "string" &&
    value.reference.trim().length > 0
  );
}
function validRing(ring) {
  return (
    Array.isArray(ring) &&
    ring.length >= 4 &&
    ring.every(validCoordinates) &&
    ring[0][0] === ring.at(-1)[0] &&
    ring[0][1] === ring.at(-1)[1]
  );
}

/** Accept documented WGS84 building outlines and positive measured/register heights only. */
export function normalizeBuildingSurveys(input) {
  if (
    input?.type !== "FeatureCollection" ||
    !Array.isArray(input.features) ||
    input.features.length > 50000
  ) {
    throw Error(
      "Expected a WGS84 GeoJSON FeatureCollection of up to 50,000 buildings.",
    );
  }
  if (input.crs && !JSON.stringify(input.crs).match(/4326|CRS84/))
    throw Error("Convert coordinates to WGS84 (EPSG:4326) first.");
  const seen = new Set();
  return input.features.map((feature, index) => {
    const p = feature.properties || {};
    const id = String(p.id ?? feature.id ?? "");
    if (!id || seen.has(id))
      throw Error(`Missing or duplicate building ID at feature ${index + 1}.`);
    seen.add(id);
    if (typeof p.address !== "string" || !p.address.trim())
      throw Error(`Address required: ${id}`);
    const geometry = feature.geometry;
    const polygons =
      geometry?.type === "Polygon"
        ? [geometry.coordinates]
        : geometry?.type === "MultiPolygon"
          ? geometry.coordinates
          : [];
    if (
      !polygons.length ||
      !polygons.every((polygon) => polygon.length && polygon.every(validRing))
    )
      throw Error(`Closed Polygon or MultiPolygon required: ${id}`);
    if (!Number.isFinite(p.heightM) || p.heightM <= 0 || p.heightM > 500)
      throw Error(`A documented positive height in meters is required: ${id}`);
    if (!hasEvidence(p.footprintSource) || !hasEvidence(p.heightSource))
      throw Error(`Footprint and height evidence required: ${id}`);
    return {
      id,
      address: p.address,
      buildingId: buildingKey(p.address),
      role: p.role || "building",
      heightM: p.heightM,
      floors: p.floors || null,
      mainUseCode: p.mainUseCode || null,
      mainUseName: p.mainUseName || null,
      pnu: p.pnu || null,
      geometry,
      footprintSource: p.footprintSource,
      heightSource: p.heightSource,
      block: p.block || null,
      name: p.name || "",
      registerId: p.registerId || null,
      gisId: p.gisId || null,
      undergroundFloors: p.undergroundFloors ?? null,
      buildingAreaM2: p.buildingAreaM2 ?? null,
      grossFloorAreaM2: p.grossFloorAreaM2 ?? null,
      siteAreaM2: p.siteAreaM2 ?? null,
      structureCode: p.structureCode || null,
      structureName: p.structureName || null,
      approvalDate: p.approvalDate || null,
      dataDate: p.dataDate || null,
      attributeSource: p.attributeSource || null,
      apiId: p.apiId || null,
      apiFetchedAt: p.apiFetchedAt || null,
      apiFilledFields: p.apiFilledFields || [],
      heightCheckedAt: p.heightCheckedAt || null,
      heightApiStatus: p.heightApiStatus || null,
      buildingPropertiesSource: p.buildingPropertiesSource || null,
      buildingPropertiesCheckedAt: p.buildingPropertiesCheckedAt || null,
      buildingPropertiesHeightStatus: p.buildingPropertiesHeightStatus || null,
      registerSource: p.registerSource || null,
      registerCheckedAt: p.registerCheckedAt || null,
      registerHeightStatus: p.registerHeightStatus || null,
      buildingRegisterPk: p.buildingRegisterPk || null,
      modelHeightM: p.modelHeightM || null,
      modelHeightSource: p.modelHeightSource || null,
    };
  });
}

/** Map metres: +x east, +y up, +z south. Never infer shape from area or height from floors. */
export function createSurveyMesh(record, origin, color = "#458f77") {
  const scale = Math.cos(origin[1] * rad);
  const mercatorY = (latitude) =>
    R * Math.log(Math.tan(Math.PI / 4 + (latitude * rad) / 2));
  const project = ([lon, lat]) =>
    new THREE.Vector2(
      R * (lon - origin[0]) * rad * scale,
      (mercatorY(lat) - mercatorY(origin[1])) * scale,
    );
  const polygons =
    record.geometry.type === "Polygon"
      ? [record.geometry.coordinates]
      : record.geometry.coordinates;
  const shapes = polygons.map((rings) => {
    const shape = new THREE.Shape(rings[0].map(project));
    shape.holes = rings
      .slice(1)
      .map((ring) => new THREE.Path(ring.map(project)));
    return shape;
  });
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth: record.heightM,
    bevelEnabled: false,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
  );
  mesh.userData = {
    buildingSurvey: record.id,
    heightM: record.heightM,
    footprintSource: record.footprintSource,
    heightSource: record.heightSource,
  };
  return mesh;
}
