// Runs after `vite build`: slims the GeoJSON copied into dist/data for the web.
// Coordinates keep 7 decimals (~1 cm); provenance fields the app never reads
// are dropped. The source files in public/data stay untouched.
import { readFile, writeFile } from "node:fs/promises";

const FILES = [
  "building-outlines.geojson",
  "building-surveys.geojson",
  "korean-routing-roads.geojson",
  "korean-roads.geojson",
];
const UNUSED = ["sourceUrl", "license", "districtCode", "buildingPropertiesFilledFields", "sourceShpId"];
const round = (c) =>
  typeof c === "number" ? Math.round(c * 1e7) / 1e7 : Array.isArray(c) ? c.map(round) : c;

for (const name of FILES) {
  const url = new URL(`../dist/data/${name}`, import.meta.url);
  const before = await readFile(url, "utf8");
  const data = JSON.parse(before);
  for (const feature of data.features) {
    if (feature.geometry) feature.geometry.coordinates = round(feature.geometry.coordinates);
    for (const key of UNUSED) delete feature.properties?.[key];
  }
  const after = JSON.stringify(data);
  await writeFile(url, after);
  console.log(`${name}: ${(before.length / 1e6).toFixed(1)} → ${(after.length / 1e6).toFixed(1)} MB`);
}
