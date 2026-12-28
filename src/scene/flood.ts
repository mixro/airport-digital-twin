import * as THREE from 'three';

/** Places of the apron light masts. */
export const MASTS: [number, number][] = [[-385, 322], [-385, 545], [415, 322], [415, 605], [-215, 540], [215, 540], [-60, 596], [60, 596], [610, 330], [885, 330], [930, 350], [-120, 720], [120, 720], [-90, 830], [90, 830], [0, -225]];
/** 0 to 1: brightness of the flood lights. The power supply of the masts changes it. */
export const flood = { uFlood: { value: 0 }, uMasts: { value: MASTS.map(([x, z]) => new THREE.Vector2(x, z)) } };

/** Adds the light of the apron masts to a material, without real light sources. `tiles` draws floor joints. */
export function floodlit<T extends THREE.MeshStandardMaterial>(m: T, tiles = 0): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlood = flood.uFlood; s.uniforms.uMasts = flood.uMasts;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFl; varying vec3 vFn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 flw = vec4(transformed, 1.0); vec3 fln = objectNormal;
        #ifdef USE_INSTANCING
          flw = instanceMatrix * flw; fln = mat3(instanceMatrix) * fln;
        #endif
        vFl = (modelMatrix * flw).xyz; vFn = normalize(mat3(modelMatrix) * fln);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFl; varying vec3 vFn; uniform float uFlood; uniform vec2 uMasts[${MASTS.length}];`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${tiles ? `if (vFn.y > 0.9) { vec2 tg = abs(fract(vFl.xz / ${tiles.toFixed(1)}) - 0.5); float tl = smoothstep(0.485, 0.495, max(tg.x, tg.y)) * smoothstep(260.0, 40.0, distance(cameraPosition, vFl)); diffuseColor.rgb *= 1.0 - 0.16 * tl; vec2 tc = floor(vFl.xz / ${tiles.toFixed(1)}); diffuseColor.rgb *= 0.97 + 0.05 * fract(sin(dot(tc, vec2(12.9, 78.2))) * 43758.5); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uFlood > 0.01) { float fl = 0.0; for (int i = 0; i < ${MASTS.length}; i++) { vec2 q = vFl.xz - uMasts[i]; float d2 = dot(q, q) + 576.0; fl += 1700.0 / d2 * smoothstep(210.0, 60.0, sqrt(d2)); } totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * min(fl, 1.1) * uFlood * 0.5 * (0.55 + 0.45 * max(vFn.y, 0.0)); }`);
  };
  m.customProgramCacheKey = () => `flood${tiles}`;
  return m;
}
