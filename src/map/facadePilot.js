import * as THREE from "three";
import { createFacadeTexture } from "./facadeTextures.js";
import { createFacadeMaterial } from "./facadeMaterial.js";

/** Spatially batched wall tiles. A whole facade uses two triangles regardless
 * of the number of floors; apartment floor ledges provide a little real depth. */
export function createFacadeBuilder(project) {
  const batches = new Map();
  let count = 0;
  function batch(point, profile, ground = false, band = false) {
    // Coarser culling cells keep city-wide per-building colours from producing
    // thousands of tiny draw calls. Ledges share one material across profiles.
    const style = band
      ? "bands"
      : `${profile.materialKey || profile.key}:${ground ? "ground" : "upper"}`;
    const key = `${Math.floor(point.x / 1000)},${Math.floor(point.y / 1000)}:${style}`;
    if (!batches.has(key))
      batches.set(key, {
        position: [],
        normal: [],
        uv: [],
        profile,
        ground,
        band,
      });
    return batches.get(key);
  }
  function wall(a, b, n, lo, hi, offset, cols, rows, profile, ground) {
    if (hi <= lo) return;
    const aa = a.clone().addScaledVector(n, offset),
      bb = b.clone().addScaledVector(n, offset);
    const vertices = [
      [aa.x, lo, -aa.y],
      [bb.x, lo, -bb.y],
      [aa.x, hi, -aa.y],
      [bb.x, hi, -bb.y],
    ];
    const uv = [
      [0, 0],
      [cols, 0],
      [0, rows],
      [cols, rows],
    ];
    const data = batch(a, profile, ground);
    for (const i of [0, 1, 2, 2, 1, 3]) {
      data.position.push(...vertices[i]);
      data.normal.push(n.x, 0, -n.y);
      data.uv.push(...uv[i]);
    }
  }
  function ledge(a, b, n, y, offset, profile) {
    const nearA = a.clone().addScaledVector(n, offset),
      nearB = b.clone().addScaledVector(n, offset),
      farA = a.clone().addScaledVector(n, offset + 0.24),
      farB = b.clone().addScaledVector(n, offset + 0.24);
    const v = [nearA, nearB, farA, farB],
      data = batch(a, profile, false, true);
    for (const i of [0, 2, 1, 1, 2, 3]) {
      data.position.push(v[i].x, y, -v[i].y);
      data.normal.push(0, 1, 0);
      data.uv.push(0, 0);
    }
  }
  return {
    add(rings, height, bevel, profile) {
      count++;
      const floorH = height / profile.floors;
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri].slice(0, -1).map(project);
        const area = ring.reduce((sum, a, i) => {
          const b = ring[(i + 1) % ring.length];
          return sum + a.x * b.y - b.x * a.y;
        }, 0);
        const orientation = (area >= 0 ? 1 : -1) * (ri === 0 ? 1 : -1);
        const longest = ring
          .reduce((best, a, i) => {
            const edge = ring[(i + 1) % ring.length].clone().sub(a);
            return edge.lengthSq() > best.lengthSq() ? edge : best;
          }, new THREE.Vector2())
          .normalize();
        for (let i = 0; i < ring.length; i++) {
          const rawA = ring[i],
            rawB = ring[(i + 1) % ring.length],
            length = rawA.distanceTo(rawB);
          if (length < 0.6) continue;
          const d = rawB.clone().sub(rawA).normalize(),
            n = new THREE.Vector2(d.y, -d.x).multiplyScalar(orientation);
          const inset = Math.min(bevel * 0.8, length * 0.08),
            a = rawA.clone().addScaledVector(d, inset),
            b = rawB.clone().addScaledVector(d, -inset);
          const offset = bevel + 0.025,
            lo = bevel + 0.025,
            hi = height - bevel - 0.025;
          const cols = Math.max(1, Math.round(length / profile.bay));
          const endWall = profile.blankEnds && Math.abs(d.dot(longest)) < 0.25;
          const surface = endWall
            ? {
                ...profile,
                pattern: "samhwan-end",
                materialKey: profile.materialKey + ":end",
              }
            : profile;
          const groundTop = Math.min(hi, floorH);
          wall(
            a,
            b,
            n,
            lo,
            groundTop,
            offset,
            cols,
            (groundTop - lo) / floorH,
            surface,
            true,
          );
          wall(
            a,
            b,
            n,
            Math.max(lo, floorH),
            hi,
            offset,
            cols,
            (hi - floorH) / floorH,
            surface,
            false,
          );
          if (
            !endWall &&
            ["apartment", "civic", "school", "office"].includes(profile.key)
          )
            for (let f = 1; f < profile.floors; f++)
              ledge(a, b, n, f * floorH - 0.035, offset, profile);
        }
      }
    },
    build() {
      const root = new THREE.Group();
      root.name = "kampung-facade-pilot";
      root.userData.facadeCount = count;
      const materials = new Map();
      for (const data of batches.values()) {
        const key = data.band
          ? "bands"
          : `${data.profile.materialKey || data.profile.key}:${data.ground}`;
        if (!materials.has(key))
          materials.set(
            key,
            createFacadeMaterial({
              color: data.band
                ? "#e1e1d5"
                : typeof document === "undefined"
                  ? data.profile.wall
                  : "#ffffff",
              map: data.band
                ? null
                : createFacadeTexture(data.profile, data.ground),
              roughness: 0.87,
              side: THREE.DoubleSide,
            }),
          );
        const g = new THREE.BufferGeometry();
        g.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(data.position, 3),
        );
        g.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(data.normal, 3),
        );
        g.setAttribute("uv", new THREE.Float32BufferAttribute(data.uv, 2));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, materials.get(key));
        mesh.name = data.band
          ? "facade-floor-ledges"
          : "facade-" + data.profile.key;
        mesh.receiveShadow = true;
        mesh.userData.evidence = data.band
          ? "typology-interpretation"
          : data.profile.evidence;
        root.add(mesh);
      }
      batches.clear();
      return root;
    },
  };
}
