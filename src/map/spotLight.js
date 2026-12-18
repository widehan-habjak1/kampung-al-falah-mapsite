import westShell from "../../blender/references/lane/41920990.json" with { type: "json" };
import southShell from "../../blender/references/lane/41920213.json" with { type: "json" };
import { appendAnnexShell } from "./mosqueAnnex.js";
import mosque from "./mosqueLod4.json" with { type: "json" };
import { SINGIL_ID, createSingilGeometry } from "./singilModel.js";
import { isStationBuilding, stationSelectionGeometry } from "./stationModel.js";
import {
  TIMES_SQUARE_ID,
  createTimesSquareGeometry,
} from "./timesSquareModel.js";
import * as THREE from "three";

/** An additive shell follows the selected footprint; source meshes stay intact. */
export function createSpotLight(project) {
  const root = new THREE.Group();
  root.name = "selected-building-light";
  let key = null,
    started = -Infinity,
    particles = null,
    shell = null;
  function clear() {
    for (const child of [...root.children]) {
      root.remove(child);
      child.geometry.dispose();
      child.material.dispose();
    }
    key = null;
    particles = shell = null;
    started = -Infinity;
    delete root.userData.selectedId;
  }
  function select(feature, { sparkle = false, reduced = false, makeShell = null } = {}) {
    if (!feature) {
      clear();
      return;
    }
    // 8 cm is only the flat selection decoration, not a building height.
    const height =
      Number(feature.properties.renderHeightM || feature.properties.heightM) ||
      0.08;
    const nextKey = `${feature.properties.id}:${height}`;
    const changed = key !== nextKey;
    if (changed) {
      clear();
      key = nextKey;
      const polygons =
        feature.geometry.type === "Polygon"
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates;
      const nativeMall = feature.properties.id === TIMES_SQUARE_ID;
      const nativeStation = isStationBuilding(feature.properties.id);
      const nativeSingil = feature.properties.id === SINGIL_ID;
      const shellData = feature.properties.mosqueLod4 ? mosque
        : feature.properties.lanePart === "West" ? westShell
        : feature.properties.lanePart === "South" ? southShell : null;
      const useMesh = !!makeShell || nativeMall || nativeStation || nativeSingil || !!shellData;
      for (const rings of useMesh ? [null] : polygons) {
        let geometry;
        if (makeShell) geometry = makeShell();
        else if (shellData) {
          geometry = new THREE.BufferGeometry();
          const vertices = shellData.positions.flatMap(([lon, lat, h]) => {
            const p = project([lon, lat]);
            return [p.x, h, -p.y];
          });
          const indices = [...shellData.indices];
          if (shellData === mosque) appendAnnexShell(vertices, indices, project);
          geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
          geometry.setIndex(indices);
        } else if (nativeStation) geometry = stationSelectionGeometry(project);
        else if (nativeSingil) geometry = createSingilGeometry(project);
        else if (nativeMall) {
          geometry = createTimesSquareGeometry(project);
        } else {
          const shape = new THREE.Shape(rings[0].slice(0, -1).map(project));
          shape.holes = rings
            .slice(1)
            .map((ring) => new THREE.Path(ring.slice(0, -1).map(project)));
          geometry = new THREE.ExtrudeGeometry(shape, {
            depth: height,
            steps: 1,
            bevelEnabled: true,
            bevelSize: Math.min(0.32, height * 0.25),
            bevelThickness: Math.min(0.12, height * 0.1),
            bevelSegments: 1,
            curveSegments: 1,
          });
          geometry.rotateX(-Math.PI / 2);
        }
        const glow = new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({
            color: "#ffce56",
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthTest: useMesh,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        glow.name = "spot-luminous-shell";
        glow.renderOrder = 24;
        root.add(glow);
        shell = glow;
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry, useMesh ? 60 : 35),
          new THREE.LineBasicMaterial({
            color: "#ffe38a",
            transparent: true,
            opacity: 0.95,
            depthTest: useMesh,
            depthWrite: false,
          }),
        );
        edges.renderOrder = 25;
        root.add(edges);
      }
      const box = new THREE.Box3().setFromObject(root),
        center = box.getCenter(new THREE.Vector3()),
        size = box.getSize(new THREE.Vector3());
      const positions = [];
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        positions.push(
          center.x + Math.cos(angle) * (size.x / 2 + 1.8),
          height * (0.35 + (i % 7) / 8),
          center.z + Math.sin(angle) * (size.z / 2 + 1.8),
        );
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      particles = new THREE.Points(
        geometry,
        new THREE.ShaderMaterial({
          uniforms: { progress: { value: 0 } },
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `uniform float progress; void main(){vec3 p=position;p.y+=progress*4.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=10.*(1.-progress*.6);}`,
          fragmentShader: `uniform float progress; void main(){vec2 p=abs(gl_PointCoord-.5)*2.;float star=pow(max(0.,1.-min(p.x,p.y)*5.),2.)*max(0.,1.-max(p.x,p.y));gl_FragColor=vec4(1.,.82,.35,star*sin(progress*3.14159));}`,
        }),
      );
      particles.name = "spot-model-sparkles";
      particles.frustumCulled = false;
      particles.renderOrder = 26;
      root.add(particles);
    }
    if (sparkle && !reduced) started = performance.now();
    if (particles && (changed || sparkle || reduced))
      particles.visible = sparkle && !reduced;
    root.userData.selectedId = feature.properties.id;
  }
  return {
    root,
    select,
    tick(now) {
      const t = Math.min(1, Math.max(0, (now - started) / 1700));
      if (particles?.visible) {
        particles.material.uniforms.progress.value = t;
        particles.visible = t < 1;
      }
      if (shell)
        shell.material.opacity =
          0.16 + (t < 1 ? Math.sin(t * Math.PI) * 0.12 : 0);
      return t < 1 && Boolean(particles?.visible);
    },
    clear() {
      clear();
      delete root.userData.selectedId;
    },
  };
}
