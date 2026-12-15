import * as THREE from "three";
import native from "./kbriLod4.json" with { type: "json" };
import { createFacadeMaterial } from "./facadeMaterial.js";
import { createFacadeTexture } from "./facadeTextures.js";

export const isKbriBuilding = (id) => id === native.surveyId;
export const KBRI_MODEL_HEIGHT_M = Number(native.heightM.toFixed(2));

const ANCHOR = [126.931682, 37.518579];
const FINISHES = {
  stone: "#eeeae0",
  roof: "#508d77",
  front: "#eeeae0",
  ribbon: "#eeeae0",
  plaque: "#eeeae0",
};
const TEXTURED = new Set(["front", "ribbon", "plaque"]);

export function createKbriModel(project) {
  const root = new THREE.Group();
  root.name = "kbri-seoul";
  root.userData = {
    buildingId: native.surveyId,
    modelId: native.modelId,
    source: native.source,
    heightM: native.heightM,
  };
  const anchor = project(ANCHOR);
  const kinds = Object.keys(FINISHES);
  const materials = kinds.map((kind) => {
    const map = TEXTURED.has(kind)
      ? createFacadeTexture({
          pattern: "kbri-" + kind,
          wall: FINISHES[kind],
          glass: "#537e79",
        })
      : null;
    const material = createFacadeMaterial(
      {
        map,
        color: map ? "#ffffff" : FINISHES[kind],
        roughness: 0.88,
        side: THREE.DoubleSide,
      },
      kind === "roof" ? 0.13 : 0.43,
    );
    material.name = "kbri-" + kind;
    return material;
  });

  for (const part of native.parts) {
    const points = part.positions.map(([lon, lat, height]) => {
      const point = project([lon, lat]);
      return new THREE.Vector3(point.x - anchor.x, height, anchor.y - point.y);
    });
    const positions = [],
      uvs = [];
    const indices = kinds.map(() => []);
    for (let offset = 0; offset < part.indices.length; offset += 3) {
      const face = part.indices.slice(offset, offset + 3).map((i) => points[i]);
      const [a, b, c] = face;
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (normal.lengthSq() === 0) continue;
      const midpoint = a.clone().add(b).add(c).divideScalar(3);
      const heading =
        ((Math.atan2(normal.x, -normal.z) * 180) / Math.PI + 360) % 360;
      const depth = midpoint.x * normal.x + midpoint.z * normal.z;
      let kind = "stone";
      let viewHeading = 325,
        left = -15.5,
        width = 22;
      // These planes are identified from the LoD4 mesh and its rendered elevations.
      if (normal.y > 0.8 && midpoint.y > 14) {
        kind = "roof";
      } else if (Math.abs(normal.y) < 0.15) {
        if (heading > 310 && heading < 337 && depth > 6 && midpoint.y < 17) {
          kind = "front";
        } else if (
          heading > 310 &&
          heading < 337 &&
          depth > 3 &&
          depth < 6 &&
          midpoint.y > 5 &&
          midpoint.y < 15 &&
          midpoint.x < -5
        ) {
          kind = "plaque";
          viewHeading = 320;
          left = -19.8;
          width = 5.4;
        } else if (heading > 222 && heading < 240 && depth < 5 && depth > 0) {
          kind = "ribbon";
          viewHeading = 230;
          left = -25.6;
          width = 21.5;
        } else if (
          heading > 43 &&
          heading < 62 &&
          depth > 8 &&
          midpoint.y < 17
        ) {
          kind = "ribbon";
          viewHeading = 50;
          left = -9.6;
          width = 16.4;
        }
      }
      const angle = THREE.MathUtils.degToRad(viewHeading);
      for (const point of face) {
        indices[kinds.indexOf(kind)].push(positions.length / 3);
        positions.push(point.x, point.y, point.z);
        const along = point.x * Math.cos(angle) + point.z * Math.sin(angle);
        uvs.push(
          THREE.MathUtils.clamp((along - left) / width, 0.001, 0.999),
          THREE.MathUtils.clamp(point.y / 24, 0.001, 0.999),
        );
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const ordered = [];
    indices.forEach((group, material) => {
      if (group.length) {
        geometry.addGroup(ordered.length, group.length, material);
        ordered.push(...group);
      }
    });
    geometry.setIndex(ordered);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  root.position.set(anchor.x, 0, -anchor.y);
  return root;
}
