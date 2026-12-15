import * as THREE from "three";

/** A texture-coloured daytime fill keeps vertical walls bright in shadow.
 * Only facade materials get this fill; roofs and nighttime keep normal lighting. */
export function createFacadeMaterial(parameters, daylightFill = 0.45) {
  const material = new THREE.MeshStandardMaterial(parameters);
  material.emissive.copy(material.color);
  material.emissiveMap = material.map;
  material.emissiveIntensity = daylightFill;
  material.userData.daylightFill = daylightFill;
  if (material.map?.userData.nightWindows) {
    const fixedLights = Boolean(material.map.userData.fixedNightWindows);
    const strength = { value: 0 };
    material.userData.nightWindowStrength = strength;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.nightWindows = {
        value: material.map.userData.nightWindows,
      };
      shader.uniforms.nightWindowStrength = strength;
      shader.fragmentShader =
        `uniform sampler2D nightWindows;
        uniform float nightWindowStrength;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec2 room = floor(vMapUv);
        float occupied = ${fixedLights ? "1.0" : "step(.40, fract(sin(dot(room + vec2(3., 7.), vec2(12.9898,78.233))) * 43758.5453))"};
        totalEmissiveRadiance += texture2D(nightWindows, vMapUv).rgb * nightWindowStrength * occupied;`,
      );
    };
    material.customProgramCacheKey = () =>
      "kaf-night-windows-v1-" + fixedLights;
    material.addEventListener("dispose", () =>
      material.map.userData.nightWindows.dispose(),
    );
  }
  return material;
}
