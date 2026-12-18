import annex from "./mosqueAnnex.json" with { type: "json" };

// Clip the shared shop row against the far jamb only after GLB load.
// Keep the source ring intact for fallback and subsequent rebuilds.
export function remainingShopGeometry(feature) {
  const geometry = feature.geometry;
  if (feature.properties.id !== annex.sharedBuildingId || geometry.type !== "Polygon")
    return geometry;
  const [, a, b] = annex.footprint;
  return clipShopRow(geometry, a, b);
}

export function clipShopRow(geometry, a, b) {
  const distance = ([x, y]) =>
    (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0]);
  const ring = geometry.coordinates[0];
  const result = [];
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i - 1], q = ring[i];
    const u = distance(p), v = distance(q);
    if (u >= 0) result.push(p);
    if (u * v < 0)
      result.push(p.map((x, j) => x + (q[j] - x) * u / (u - v)));
  }
  if (result.length < 3) return geometry;
  return { type: "Polygon", coordinates: [[...result, result[0]]] };
}

export function appendAnnexShell(vertices, indices, project) {
  const offset = vertices.length / 3;
  for (const h of [0, annex.heightM]) {
    for (const point of annex.footprint) {
      const p = project(point);
      vertices.push(p.x, h, -p.y);
    }
  }
  for (const side of [[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]) {
    const [a,b,c,d] = side.map(i => offset + i);
    indices.push(a,b,c,a,c,d);
  }
}
