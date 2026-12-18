// Picks a camera heading from which a selected building is least hidden by
// its neighbours. Pure geometry on GIS footprints and display heights.

const M_PER_DEG_LAT = 110540;
const CELL = 10;

/** Flatten features once into metre-space discs: { x, y, r, h, id }. */
export function buildingDiscs(features, origin) {
  const kx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
  const discs = [];
  for (const f of features) {
    const h = Number(f.properties?.renderHeightM);
    if (!(h > 0) || !f.geometry) continue;
    const rings =
      f.geometry.type === "Polygon"
        ? [f.geometry.coordinates[0]]
        : f.geometry.type === "MultiPolygon"
          ? f.geometry.coordinates.map((p) => p[0])
          : [];
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const ring of rings)
      for (const [lng, lat] of ring) {
        const x = (lng - origin[0]) * kx,
          y = (lat - origin[1]) * M_PER_DEG_LAT;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    if (!Number.isFinite(minX)) continue;
    // Large footprints become a grid of ~10 m cells, so a long neighbour
    // next to the target still counts along its whole length.
    const nx = Math.max(1, Math.ceil((maxX - minX) / CELL)),
      ny = Math.max(1, Math.ceil((maxY - minY) / CELL));
    const w = (maxX - minX) / nx,
      d = (maxY - minY) / ny;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        discs.push({
          x: minX + (i + 0.5) * w,
          y: minY + (j + 0.5) * d,
          r: Math.hypot(w, d) / 2,
          h,
          id: f.properties.id,
        });
  }
  return { discs, origin, kx };
}

/**
 * Score headings every 30°. A neighbour between the camera and the target
 * hides it when it rises above the sight line (camera pitch in degrees from
 * vertical). Returns a heading picked at random among the near-best ones, so
 * repeated clicks do not always look the same way.
 */
export function clearViewBearing(
  index,
  { center, targetId, targetHeight = 10, radius = 10, pitch = 55 },
  { current = 0, random = Math.random, previous = null } = {},
) {
  const { discs, origin, kx } = index;
  const tx = (center[0] - origin[0]) * kx,
    ty = (center[1] - origin[1]) * M_PER_DEG_LAT;
  const slope = Math.tan(((90 - pitch) * Math.PI) / 180);
  const reach = 160;
  const near = discs.filter(
    (d) =>
      d.id !== targetId &&
      Math.abs(d.x - tx) < reach + d.r &&
      Math.abs(d.y - ty) < reach + d.r &&
      // Skip parts that sit on the target itself (same block, annexes).
      Math.hypot(d.x - tx, d.y - ty) > radius * 0.8,
  );
  const aim = targetHeight * 0.5;
  const scores = [];
  for (let bearing = 0; bearing < 360; bearing += 30) {
    // The camera sits opposite the heading it looks along.
    const a = ((bearing + 180) * Math.PI) / 180;
    const ux = Math.sin(a),
      uy = Math.cos(a);
    let score = 0;
    for (const d of near) {
      const dx = d.x - tx,
        dy = d.y - ty;
      const along = dx * ux + dy * uy;
      if (along <= 0) continue;
      const side = Math.abs(dx * uy - dy * ux);
      if (side > radius + d.r * 0.7) continue;
      const gap = Math.max(1, along - d.r * 0.5);
      const over = d.h - (aim + gap * slope);
      if (over > 0) score += over * (1 - side / (radius + d.r + 1));
    }
    scores.push({ bearing, score });
  }
  const best = Math.min(...scores.map((s) => s.score));
  const unwrap = (b) => ((((b - current) % 360) + 540) % 360) - 180;
  let pool = scores.filter((s) => s.score <= best + 2 + best * 0.15);
  // Prefer a different view than last time when there is a fair choice.
  if (previous != null && pool.length > 1)
    pool = pool.filter((s) => Math.abs(unwrap(s.bearing) - unwrap(previous)) > 20);
  const pick = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  // Nearest equivalent angle, so the camera never spins a full turn.
  return current + unwrap(pick.bearing);
}
