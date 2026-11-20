import * as THREE from "three";
import native from "./assemblyLod4.json" with { type: "json" };
import context from "./assemblyContext.json" with { type: "json" };
import { createFacadeTexture } from "./facadeTextures.js";
import { createFacadeMaterial } from "./facadeMaterial.js";
export const ASSEMBLY_SPOT = context.spot;
export const assemblyFeatures = [context.feature];
export const ASSEMBLY_REPLACED_IDS = context.replacedRegistryIds;
export const isAssemblyBuilding = (id) => id === context.feature.properties.id;
export const ASSEMBLY_HEIGHT_M = native.heightM;
export function createAssemblyModel(feature, project) {
  if (!isAssemblyBuilding(feature.properties.id))
    throw Error("Unknown Assembly model");
  const root = new THREE.Group();
  root.name = "national-assembly";
  root.userData = {
    buildingId: feature.properties.id,
    modelId: native.modelId,
    heightM: native.heightM,
    source: native.source,
    facadeStyle: "kaf-lod4",
    references: context.references,
  };
  const kinds = ["stone", "glass", "roof", "dome"],
    colors = {
      stone: "#ede9dc",
      glass: "#668e9a",
      roof: "#91a8ab",
      dome: "#67a992",
    };
  const materials = kinds.map((kind) => {
    const texture =
      kind === "glass"
        ? createFacadeTexture({
            key: "civic",
            pattern: "assembly-glass",
            wall: colors.stone,
            glass: colors.glass,
            accent: "#becbc6",
          })
        : null;
    const m = createFacadeMaterial(
      {
        color: texture ? "#ffffff" : colors[kind],
        map: texture,
        roughness: kind === "dome" ? 0.72 : 0.9,
        metalness: kind === "dome" ? 0.12 : 0,
        flatShading: kind !== "dome",
        side: THREE.DoubleSide,
      },
      kind === "glass" ? 0.38 : kind === "stone" ? 0.45 : 0.28,
    );
    m.name = `assembly-${kind}`;
    return m;
  });
  for (const part of native.parts) {
    const center = project(ASSEMBLY_SPOT.coords),
      angle = (31 * Math.PI) / 180;
    const points = part.positions.map(([lon, lat, h]) => {
      const p = project([lon, lat]);
      return new THREE.Vector3(p.x, h, -p.y);
    });
    const faces = [],
      smooth = new Map(),
      key = (p) =>
        p
          .toArray()
          .map((n) => n.toFixed(3))
          .join(",");
    for (let i = 0; i < part.indices.length; i += 3) {
      const ix = part.indices.slice(i, i + 3),
        p = ix.map((j) => points[j]),
        n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])),
        kind = part.surfaceStyles[i / 3];
      faces.push({ ix, p, n: n.clone().normalize(), kind });
      if (kind === "dome")
        for (const v of p) {
          const k = key(v);
          if (!smooth.has(k)) smooth.set(k, new THREE.Vector3());
          smooth.get(k).add(n);
        }
    }
    const position = [],
      normal = [],
      uv = [],
      sourceUv = [],
      indices = kinds.map(() => []);
    for (const { ix, p, n, kind } of faces) {
      const material = kinds.indexOf(kind);
      if (material < 0) throw Error("Missing Assembly surface style");
      const nx = n.x * Math.cos(angle) - n.z * Math.sin(angle),
        nz = n.x * Math.sin(angle) + n.z * Math.cos(angle);
      for (let j = 0; j < 3; j++) {
        const v = p[j],
          x = v.x - center.x,
          z = v.z + center.y;
        const along =
          Math.abs(nx) > Math.abs(nz)
            ? x * Math.sin(angle) + z * Math.cos(angle)
            : x * Math.cos(angle) - z * Math.sin(angle);
        indices[material].push(position.length / 3);
        position.push(...v.toArray());
        normal.push(
          ...(kind === "dome"
            ? smooth.get(key(v)).clone().normalize()
            : n
          ).toArray(),
        );
        uv.push(along / 5.2, v.y / 4.8);
        sourceUv.push(...part.uv.slice(ix[j] * 2, ix[j] * 2 + 2));
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [name, values, size] of [
      ["position", position, 3],
      ["normal", normal, 3],
      ["uv", uv, 2],
      ["sourceUv", sourceUv, 2],
    ])
      g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    const ordered = [];
    indices.forEach((values, i) => {
      if (values.length) {
        g.addGroup(ordered.length, values.length, i);
        ordered.push(...values);
      }
    });
    g.setIndex(ordered);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, materials);
    mesh.name = "assembly-native-lod4";
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
