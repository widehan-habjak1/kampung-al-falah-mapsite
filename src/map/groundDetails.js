import * as THREE from "three";
import { containsBuilding } from "./buildingStyle.js";

/**
 * Illustrative ground details on cadastral parcels: a running track with a
 * turf field in the largest building-free part of each school parcel (지목 학),
 * and stall lines on parking parcels (지목 차). Placement is computed from the
 * parcel and building outlines; the details themselves are not surveyed.
 */
const rad = Math.PI / 180;
const ringsOf = (g) =>
  g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];

function bboxOf(ring) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
}
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Local metric frame rotated to the parcel's minimum-area bounding box. */
function parcelFrame(ring) {
  const lat0 = ring[0][1],
    lng0 = ring[0][0];
  const kx = 111320 * Math.cos(lat0 * rad),
    ky = 111320;
  const pts = ring.map(([x, y]) => [(x - lng0) * kx, (y - lat0) * ky]);
  let best = null;
  for (let deg = 0; deg < 180; deg += 3) {
    const c = Math.cos(deg * rad),
      s = Math.sin(deg * rad);
    let u0 = Infinity,
      v0 = Infinity,
      u1 = -Infinity,
      v1 = -Infinity;
    for (const [x, y] of pts) {
      const u = x * c + y * s,
        v = -x * s + y * c;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, c, s, u0, v0, u1, v1 };
  }
  // Frame (u, v) -> [lng, lat]
  const toLngLat = (u, v) => {
    const x = u * best.c - v * best.s,
      y = u * best.s + v * best.c;
    return [lng0 + x / kx, lat0 + y / ky];
  };
  return { ...best, toLngLat };
}

/** Largest all-true axis-aligned rectangle in a boolean grid (histogram method). */
function largestRectangle(grid, rows, cols) {
  const heights = new Array(cols).fill(0);
  let best = { area: 0 };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) heights[c] = grid[r * cols + c] ? heights[c] + 1 : 0;
    const stack = [];
    for (let c = 0; c <= cols; c++) {
      const h = c === cols ? 0 : heights[c];
      while (stack.length && heights[stack[stack.length - 1]] >= h) {
        const top = stack.pop();
        const height = heights[top];
        const left = stack.length ? stack[stack.length - 1] + 1 : 0;
        const area = height * (c - left);
        if (area > best.area)
          best = { area, r0: r - height + 1, r1: r, c0: left, c1: c - 1 };
      }
      if (c < cols) stack.push(c);
    }
  }
  return best;
}

function freeGrid(frame, parcel, blockers, step) {
  const cols = Math.max(1, Math.floor((frame.u1 - frame.u0) / step)),
    rows = Math.max(1, Math.floor((frame.v1 - frame.v0) / step));
  const grid = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = frame.toLngLat(frame.u0 + (c + 0.5) * step, frame.v0 + (r + 0.5) * step);
      grid[r * cols + c] =
        containsBuilding(parcel, p) && !blockers.some((g) => containsBuilding(g, p)) ? 1 : 0;
    }
  return { grid, rows, cols };
}

function stadium(cu, cv, halfL, halfW, segments = 20) {
  const s = Math.max(0, halfL - halfW),
    out = [];
  for (let i = 0; i <= segments; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / segments;
    out.push([cu + s + halfW * Math.cos(a), cv + halfW * Math.sin(a)]);
  }
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / segments;
    out.push([cu - s + halfW * Math.cos(a), cv + halfW * Math.sin(a)]);
  }
  return out;
}

export function buildGroundDetails(parcels, buildingFeatures, project) {
  const root = new THREE.Group();
  root.name = "ground-details";
  const buildingBoxes = buildingFeatures
    .filter((f) => f.geometry)
    .map((f) => ({ g: f.geometry, b: bboxOf(ringsOf(f.geometry)[0]?.[0] || []) }));
  const fills = { track: [], turf: [] },
    whites = [];
  const local = (frame, u, v) => project(frame.toLngLat(u, v));
  const shapeOf = (frame, pts) =>
    new THREE.Shape(pts.map(([u, v]) => local(frame, u, v)));
  const loop = (frame, pts, y) => {
    for (let i = 0; i < pts.length; i++) {
      const a = local(frame, ...pts[i]),
        b = local(frame, ...pts[(i + 1) % pts.length]);
      whites.push(a.x, y, -a.y, b.x, y, -b.y);
    }
  };
  const segment = (frame, u0, v0, u1, v1, y) => {
    const a = local(frame, u0, v0),
      b = local(frame, u1, v1);
    whites.push(a.x, y, -a.y, b.x, y, -b.y);
  };
  let tracks = 0,
    stalls = 0;
  for (const parcel of parcels) {
    const jimok = parcel.properties?.jimok;
    if (jimok !== "학" && jimok !== "차") continue;
    for (const rings of ringsOf(parcel.geometry)) {
      const ring = rings[0];
      if (!ring || ring.length < 4) continue;
      const box = bboxOf(ring);
      const blockers = buildingBoxes.filter((x) => overlaps(x.b, box)).map((x) => x.g);
      const frame = parcelFrame(ring);
      const geometry = { type: "Polygon", coordinates: rings };
      if (jimok === "학") {
        if (frame.area < 2500) continue;
        const step = 2;
        const { grid, rows, cols } = freeGrid(frame, geometry, blockers, step);
        const rect = largestRectangle(grid, rows, cols);
        if (!rect.area) continue;
        let w = (rect.c1 - rect.c0 + 1) * step,
          h = (rect.r1 - rect.r0 + 1) * step;
        const cu = frame.u0 + (rect.c0 * step + w / 2),
          cv = frame.v0 + (rect.r0 * step + h / 2);
        w -= 4;
        h -= 4; // keep clear of walls and fences
        const long = Math.max(w, h),
          short = Math.min(w, h);
        if (long < 40 || short < 22) continue;
        // Stadium shapes run along u; swap axes when the free area is taller.
        const along = w >= h;
        const toFrame = (pts) => (along ? pts : pts.map(([a, b]) => [cu + (b - cv), cv + (a - cu)]));
        const halfL = long / 2,
          halfW = short / 2,
          lane = Math.min(6, short * 0.14);
        const outer = toFrame(stadium(cu, cv, halfL, halfW));
        const inner = toFrame(stadium(cu, cv, halfL - lane, halfW - lane));
        const track = shapeOf(frame, outer);
        track.holes = [new THREE.Path(inner.map(([u, v]) => local(frame, u, v)))];
        fills.track.push(new THREE.ShapeGeometry(track, 2));
        fills.turf.push(new THREE.ShapeGeometry(shapeOf(frame, inner), 2));
        loop(frame, outer, -0.27);
        loop(frame, inner, -0.27);
        loop(frame, toFrame(stadium(cu, cv, halfL - lane / 2, halfW - lane / 2)), -0.27);
        // Halfway line and centre circle on the field.
        const [a, b] = toFrame([
          [cu, cv - (halfW - lane)],
          [cu, cv + (halfW - lane)],
        ]);
        segment(frame, a[0], a[1], b[0], b[1], -0.27);
        const circle = [];
        const cr = Math.min(5, (halfW - lane) * 0.35);
        for (let i = 0; i < 24; i++)
          circle.push([cu + cr * Math.cos((i / 24) * 2 * Math.PI), cv + cr * Math.sin((i / 24) * 2 * Math.PI)]);
        loop(frame, circle, -0.27);
        tracks++;
      } else {
        // Parking: stall rows (5 m deep, 2.5 m wide) facing 6 m aisles.
        const inside = (u, v) => {
          const p = frame.toLngLat(u, v);
          return containsBuilding(geometry, p) && !blockers.some((g) => containsBuilding(g, p));
        };
        const longU = frame.u1 - frame.u0 >= frame.v1 - frame.v0;
        const [a0, a1, b0, b1] = longU
          ? [frame.u0, frame.u1, frame.v0, frame.v1]
          : [frame.v0, frame.v1, frame.u0, frame.u1];
        const at = (a, b) => (longU ? [a, b] : [b, a]);
        for (let row = b0 + 1; row + 5 <= b1 - 1; row += 8) {
          for (let a = a0 + 1.5; a <= a1 - 1.5; a += 2.5) {
            const p0 = at(a, row),
              p1 = at(a, row + 5);
            if (!inside(...p0) || !inside(...p1)) continue;
            segment(frame, ...p0, ...p1, -0.3);
            stalls++;
          }
        }
      }
    }
  }
  const material = (color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
  for (const [key, color, y] of [
    ["track", "#c0644c", -0.3],
    ["turf", "#6fa24a", -0.29],
  ]) {
    for (const g of fills[key]) {
      const geometry = g.rotateX(-Math.PI / 2).translate(0, y, 0);
      const item = new THREE.Mesh(geometry, material(color));
      item.receiveShadow = true;
      root.add(item);
    }
  }
  if (whites.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(whites, 3));
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#ffffff" })));
  }
  root.userData = { tracks, stalls };
  return root;
}
