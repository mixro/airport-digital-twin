import * as THREE from 'three';

/** Places of the apron light masts. */
export const MASTS: [number, number][] = [[-385, 322], [-385, 545], [415, 322], [415, 605], [-215, 540], [215, 540], [-60, 596], [60, 596], [610, 330], [885, 330], [930, 350], [-120, 720], [120, 720], [-90, 830], [90, 830], [0, -225]];
/** 0 to 1: brightness of the flood lights. The power supply of the masts changes it. */
export const flood = { uFlood: { value: 0 }, uMasts: { value: MASTS.map(([x, z]) => new THREE.Vector3(x, z, 1)) }, uPow: { value: new Float32Array(10).fill(1) } };
/** Board that feeds each mast. */
const MAST_FEED = MASTS.map(([x, z]) => (z < 0 ? 'LV-AF' : z > 700 ? 'LV-T-N' : x > 600 ? 'LV-CG' : x < 0 ? 'LV-PA-E' : 'LV-PB-E'));
/** Light of each building zone from its boards and lamps: check-in, pier A, pier B, cargo, energy centre, airfield, shops, arrivals, offices, basement. Small battery lamps mark the ways out when both boards are dead. `lamps` gives the brightness of a light zone from 0 to 1. The sun helps by day. */
export function powerLights(on: (board: string) => boolean, lamps?: (zone: string) => number, day = 0) {
  const two = (e: string, n: string) => (on(e) ? (on(n) ? 1 : 0.45) : 0.05), want = [two('LV-T-E', 'LV-T-N'), two('LV-PA-E', 'LV-PA-N'), two('LV-PB-E', 'LV-PB-N'), on('LV-CG') ? 1 : 0.03, on('LV-EC-E') ? 1 : 0.03, on('LV-AF') ? 1 : 0.03];
  const zone = (id: string, sun: number, feed: number) => (lamps ? Math.max(0.05, Math.min(1, lamps(id) + sun * day)) : feed);
  want[1] = zone('LZ-PA', 0.8, want[1]!); want[2] = zone('LZ-PB', 0.8, want[2]!); want.push(zone('LZ-AIR', 0.5, want[0]!), zone('LZ-ARR', 0.3, want[0]!), zone('LZ-OFF', 0.6, want[0]!), zone('LZ-BAG', 0, want[0]!)); want[0] = zone('LZ-CHK', 0.8, want[0]!);
  want.forEach((v, i) => { flood.uPow.value[i] = v; }); MASTS.forEach(([x, z], i) => { const own = z < 0 || x > 600 ? 1 : lamps ? lamps(z > 700 ? 'LZ-RD' : 'LZ-APR') : 1; flood.uMasts.value[i]!.z = on(MAST_FEED[i]!) ? own : 0; });
}

/** Adds the light of the apron masts to a material, without real light sources. `tiles` draws floor joints. */
export function floodlit<T extends THREE.MeshStandardMaterial>(m: T, tiles = 0): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlood = flood.uFlood; s.uniforms.uMasts = flood.uMasts; s.uniforms.uPow = flood.uPow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFl; varying vec3 vFn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 flw = vec4(transformed, 1.0); vec3 fln = objectNormal;
        #ifdef USE_INSTANCING
          flw = instanceMatrix * flw; fln = mat3(instanceMatrix) * fln;
        #endif
        vFl = (modelMatrix * flw).xyz; vFn = normalize(mat3(modelMatrix) * fln);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFl; varying vec3 vFn; uniform float uFlood; uniform vec3 uMasts[${MASTS.length}]; uniform float uPow[10];
        float zonePow(vec3 p) { if (p.z < 335.0 || p.z > 705.0) return 1.0; if (p.x > 600.0) return p.x < 900.0 ? uPow[3] : uPow[4]; if (p.x > 230.0) return uPow[4]; if (p.x < -400.0) return uPow[5]; if (p.x < -185.0) return 1.0; if (p.z > 598.0) return p.y < -0.5 ? uPow[9] : p.y < 5.5 ? uPow[7] : p.y > 11.5 ? uPow[8] : p.z > 650.0 ? uPow[0] : uPow[6]; return p.x < 0.0 ? uPow[1] : uPow[2]; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${tiles ? `if (vFn.y > 0.9) { vec2 tg = abs(fract(vFl.xz / ${tiles.toFixed(1)}) - 0.5); float tl = smoothstep(0.485, 0.495, max(tg.x, tg.y)) * smoothstep(260.0, 40.0, distance(cameraPosition, vFl)); diffuseColor.rgb *= 1.0 - 0.16 * tl; vec2 tc = floor(vFl.xz / ${tiles.toFixed(1)}); diffuseColor.rgb *= 0.97 + 0.05 * fract(sin(dot(tc, vec2(12.9, 78.2))) * 43758.5); } diffuseColor.rgb *= mix(0.22, 1.0, sqrt(zonePow(vFl)));` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= zonePow(vFl);
        if (uFlood > 0.01) { float fl = 0.0; for (int i = 0; i < ${MASTS.length}; i++) { vec2 q = vFl.xz - uMasts[i].xy; float d2 = dot(q, q) + 576.0; fl += uMasts[i].z * 1700.0 / d2 * smoothstep(210.0, 60.0, sqrt(d2)); } totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * min(fl, 1.1) * uFlood * 0.5 * (0.55 + 0.45 * max(vFn.y, 0.0)); }`);
  };
  m.customProgramCacheKey = () => `flood${tiles}`;
  return m;
}
