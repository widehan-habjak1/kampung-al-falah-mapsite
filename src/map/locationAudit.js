import ledger from "./locationReviews.json" with { type: "json" };

export function mapReferenceLinks(query) {
  const encoded = encodeURIComponent(query);
  return [
    {
      provider: "Kakao Map",
      url: `https://map.kakao.com/link/search/${encoded}`,
    },
    { provider: "Naver Map", url: `https://map.naver.com/p/search/${encoded}` },
  ];
}

export function locationReview(id) {
  return ledger.reviews.find((review) => review.ids.includes(id));
}

// Preserve precision, holes and separate volumes. Ignore only ring start/direction.
function ringKey(ring) {
  const points = ring.map((point) => JSON.stringify(point));
  if (points.length > 1 && points[0] === points.at(-1)) points.pop();
  if (!points.length) return "";
  const rotations = [];
  for (const direction of [points, [...points].reverse()]) {
    const minimum = [...direction].sort()[0];
    direction.forEach((point, index) => {
      if (point === minimum)
        rotations.push(
          [...direction.slice(index), ...direction.slice(0, index)].join(";"),
        );
    });
  }
  return rotations.sort()[0];
}

export function footprintKey(geometry) {
  const polygons =
    geometry?.type === "Polygon"
      ? [geometry.coordinates]
      : geometry?.type === "MultiPolygon"
        ? geometry.coordinates
        : null;
  if (!polygons) return null;
  return JSON.stringify(
    polygons
      .map(([outer, ...holes]) => [
        ringKey(outer),
        ...holes.map(ringKey).sort(),
      ])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}

export function uniqueBuildingFeatures(features) {
  const seen = new Set();
  return features.filter((feature) => {
    const p = feature.properties;
    // Identical shapes alone may represent separate registered/stacked volumes.
    if (!p.gisId || !p.registerId) return true;
    const shape = footprintKey(feature.geometry);
    if (!shape) return true;
    const key = JSON.stringify([
      p.gisId,
      p.registerId,
      p.heightM,
      p.floors,
      shape,
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
