import { validCoordinates } from "../residents.js";
// Local network approximation from bundled official VWorld address-road centerlines.
// Address-road data does not certify pedestrian access or grade separation.
// No resident coordinates are sent to an external routing service.
export function createRoadRouter(features, origin) {
  const kx = 111320 * Math.cos((origin[1] * Math.PI) / 180),
    ky = 111320;
  const xy = (p) => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * ky];
  const ll = (p) => [origin[0] + p[0] / kx, origin[1] + p[1] / ky];
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const segments = [];
  for (const f of features) {
    const p = f.properties || {};
    if (
      f.geometry.type !== "LineString" ||
      ["rail", "trunk", "busway"].includes(p.class)
    )
      continue;
    const points = f.geometry.coordinates.map(xy);
    const level = `${p.layer || 0}:${p.brunnel || "ground"}`;
    for (let i = 1; i < points.length; i++)
      if (distance(points[i - 1], points[i]) > 0.1)
        segments.push({ a: points[i - 1], b: points[i], level, cuts: [0, 1] });
  }
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  // Restrict intersection tests to shared 100 m cells; the official network
  // has many more vertices than the former background network.
  const segmentCells = new Map(),
    memberships = [];
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i],
      keys = [];
    for (
      let x = Math.floor(Math.min(s.a[0], s.b[0]) / 100);
      x <= Math.floor(Math.max(s.a[0], s.b[0]) / 100);
      x++
    )
      for (
        let y = Math.floor(Math.min(s.a[1], s.b[1]) / 100);
        y <= Math.floor(Math.max(s.a[1], s.b[1]) / 100);
        y++
      ) {
        const key = `${x},${y},${s.level}`;
        if (!segmentCells.has(key)) segmentCells.set(key, []);
        segmentCells.get(key).push(i);
        keys.push(key);
      }
    memberships.push(keys);
  }
  function* candidates() {
    for (let i = 0; i < segments.length; i++) {
      const seen = new Set();
      for (const key of memberships[i])
        for (const j of segmentCells.get(key))
          if (j > i && !seen.has(j)) {
            seen.add(j);
            yield [i, j];
          }
    }
  }
  for (const [i, j] of candidates()) {
    const a = segments[i],
      b = segments[j];
    if (a.level !== b.level) continue;
    const r = sub(a.b, a.a),
      s = sub(b.b, b.a),
      q = sub(b.a, a.a),
      den = cross(r, s);
    if (Math.abs(den) < 1e-8) continue;
    const t = cross(q, s) / den,
      u = cross(q, r) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      a.cuts.push(t);
      b.cuts.push(u);
    }
  }
  const nodes = [],
    edges = [],
    buckets = new Map();
  function node(p, level) {
    const x = Math.floor(p[0] / 2),
      y = Math.floor(p[1] / 2);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const id of buckets.get(`${x + dx},${y + dy},${level}`) || [])
          if (distance(nodes[id].p, p) < 1.5) return id;
    const id = nodes.length,
      key = `${x},${y},${level}`;
    nodes.push({ p, links: [] });
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(id);
    return id;
  }
  for (const s of segments) {
    const ts = [...new Set(s.cuts)].sort((a, b) => a - b);
    const point = (t) => [
      s.a[0] + (s.b[0] - s.a[0]) * t,
      s.a[1] + (s.b[1] - s.a[1]) * t,
    ];
    for (let i = 1; i < ts.length; i++) {
      const a = node(point(ts[i - 1]), s.level),
        b = node(point(ts[i]), s.level);
      if (a === b) continue;
      const length = distance(nodes[a].p, nodes[b].p);
      nodes[a].links.push({ id: b, length });
      nodes[b].links.push({ id: a, length });
      edges.push({ a, b, length });
    }
  }
  function snap(coords, reachableOnly = false) {
    const p = xy(coords);
    let best = null;
    for (const e of edges) {
      if (
        reachableOnly &&
        !Number.isFinite(costs[e.a]) &&
        !Number.isFinite(costs[e.b])
      )
        continue;
      const a = nodes[e.a].p,
        b = nodes[e.b].p,
        d = sub(b, a);
      const t = Math.max(
        0,
        Math.min(
          1,
          ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (e.length * e.length),
        ),
      );
      const q = [a[0] + d[0] * t, a[1] + d[1] * t],
        gap = distance(p, q);
      if (!best || gap < best.gap) best = { ...e, p: q, gap };
    }
    return best?.gap <= 100 ? best : null;
  }
  const start = snap(origin),
    costs = nodes.map(() => Infinity),
    previous = nodes.map(() => -1);
  // Binary heap keeps loading responsive with the full official road network.
  const heap = [];
  const push = (item) => {
    let i = heap.length;
    heap.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].cost <= item.cost) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = item;
  };
  const pop = () => {
    const first = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let child = i * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost)
          child++;
        if (heap[child].cost >= last.cost) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = last;
    }
    return first;
  };
  if (start) {
    for (const id of [start.a, start.b]) {
      costs[id] = distance(start.p, nodes[id].p);
      push({ id, cost: costs[id] });
    }
    while (heap.length) {
      const { id, cost } = pop();
      if (cost > costs[id]) continue;
      for (const link of nodes[id].links)
        if (cost + link.length < costs[link.id]) {
          costs[link.id] = cost + link.length;
          previous[link.id] = id;
          push({ id: link.id, cost: costs[link.id] });
        }
    }
  }
  return (coords) => {
    if (!validCoordinates(coords)) return null;
    const end = snap(coords, true);
    if (!start || !end) return null;
    const score = (id) => costs[id] + distance(nodes[id].p, end.p);
    const last = score(end.a) < score(end.b) ? end.a : end.b;
    if (!Number.isFinite(costs[last])) return null;
    let path = [end.p],
      id = last;
    while (id >= 0) {
      path.push(nodes[id].p);
      id = previous[id];
    }
    path.push(start.p);
    path.reverse();
    // Two points on the same road segment need no detour via its endpoints.
    if (start.a === end.a && start.b === end.b) path = [start.p, end.p];
    return path.filter((p, i) => !i || distance(p, path[i - 1]) > 0.05).map(ll);
  };
}
