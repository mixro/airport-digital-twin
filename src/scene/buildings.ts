import * as THREE from 'three';
import { Batch } from './batch';
import { flood, floodlit, MASTS } from './flood';
import { cladding, facade } from './textures';
import { BUILDINGS, CAROUSELS, CHECKIN_X, COUNTERS_PER_SIDE, ESCALATORS, laneX, LEVELS, LIFTS, PASSPORT_ARR, PASSPORT_DEP, passportX, POND, ROOMS, SECURITY_LANES, SOLAR, STANDS, TANKS, TOWER, WALKS, type Building, type Level } from '@/seed/site';
import { makeRng } from '@/engine/rng';

export interface Buildings {
  group: THREE.Group;
  /** Interior of each level: floor, walls and furniture. */
  levels: Record<Level, THREE.Group>;
  shell: THREE.Group;
  night(v: number): void;
  mode(m: 'solid' | 'glass' | 'open' | 'xray', level: Level, tower: boolean): void;
}
const wallMat = (map?: THREE.Texture, o: THREE.MeshStandardMaterialParameters = {}) => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...(map ? { map } : {}), ...o }));

/** Four walls with UVs that repeat the facade every 32 m and every 6 m of height. */
function walls(b: Batch, x0: number, z0: number, x1: number, z1: number, y0: number, h: number, color: string, uw: number, uh: number) {
  const side = (ax: number, az: number, bx: number, bz: number) => {
    const l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;
    const g = new THREE.BufferGeometry();
    const p = [ax, y0, az, ax, y0 + h, az, bx, y0 + h, bz, ax, y0, az, bx, y0 + h, bz, bx, y0, bz];
    const u = [0, 0, 0, h / uh, l / uw, h / uh, 0, 0, l / uw, h / uh, l / uw, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [nx, 0, nz]).flat(), 3));
    b.add(g, color);
  };
  side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1); side(x0, z1, x0, z0);
}
const TONE = { hall: '#b9ae99', air: '#93a7a8', staff: '#a3abbd', plant: '#85898a', bag: '#8f8d84' } as const;

export function buildBuildings(): Buildings {
  const group = new THREE.Group(), shell = new THREE.Group();
  group.add(shell);
  const glass = wallMat(facade(false), { roughness: 0.18, metalness: 0.35, emissive: '#ffffff', emissiveMap: facade(true), emissiveIntensity: 0, side: THREE.DoubleSide });
  const solid = wallMat(cladding(), { roughness: 0.7 }), plain = wallMat(undefined, { roughness: 0.75 }), roof = wallMat(undefined, { roughness: 0.9 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffdf9e', emissiveIntensity: 0, vertexColors: false }); // lamp heads of the masts
  const inner = floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, color: '#d2d2d2', emissive: '#ffffff', emissiveIntensity: 0.05, envMapIntensity: 0.5 }), 3);
  const fc = new Batch(), cabRoof = new Batch(), gl = new Batch(), so = new Batch(), pl = new Batch(), rf = new Batch();
  const rng = makeRng(11, 'buildings');

  for (const b of BUILDINGS) {
    const terminal = b.style === 'glass';
    if (terminal) {
      walls(gl, b.x0, b.z0, b.x1, b.z1, 0, b.h, '#ffffff', 32, 6);
      rf.box(b.x0 - 3, b.h, b.z0 - 2, b.x1 + 3, b.h + 1.4, b.z1 + (b.id === 'BLD-T' ? 9 : 2), '#c9cfcf');
    } else {
      const c = b.style === 'metal' ? '#c5ced1' : b.style === 'brick' ? '#9c5143' : '#b8b5ab';
      walls(so, b.x0, b.z0, b.x1, b.z1, 0, b.h, c, 6, 6);
      rf.box(b.x0 - 0.6, b.h, b.z0 - 0.6, b.x1 + 0.6, b.h + 0.8, b.z1 + 0.6, '#c2c9c9');
    }
  }
  // Terminal roof plant: air handling units and skylights
  for (const x of [-140, 140]) { rf.box(x - 6, 20.4, 612, x + 6, 23.6, 622, '#b9c2c4'); rf.box(x + 6, 21, 615, x + 14, 22.4, 618, '#a3adb0'); }
  for (let i = 0; i < 7; i++) rf.box(-128 + i * 40, 20.4, 640, -112 + i * 40, 20.9, 672, '#7f9dab');
  for (const px of [-150, 150]) for (let z = 360; z < 590; z += 60) rf.box(px - 4, 13.9, z, px + 4, 16.4, z + 8, '#b9c2c4');
  // Elevated departures road with columns
  fc.box(-190, 5.2, 688, 190, 6, 704, '#c3c6c4'); for (let x = -180; x <= 180; x += 24) fc.box(x - 0.6, 0, 695.4, x + 0.6, 5.2, 696.6, '#aeb3b2');
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) fc.box(s * (190 + i * 6), Math.max(0, 5.2 - i * 0.5 - 0.6), 690, s * (196 + i * 6), Math.max(0.1, 6 - i * 0.5), 702, '#c3c6c4');
  // Tower
  const T = TOWER;
  pl.cyl(T.x, 0, T.z, 6, 8, '#c9cdcc', 6, 28).cyl(T.x, 8, T.z, 4.2, 30, '#d3d6d4', 3.6, 28).cyl(T.x, 38, T.z, 4, 4.5, '#c1c7c7', 9.4, 28);
  cabRoof.cyl(T.x, 47.2, T.z, 10.6, 1.2, '#e4e7e7', 10.6, 28).cyl(T.x, 48.4, T.z, 0.25, 9, '#d5402f', 0.12, 8).cyl(T.x + 3, 48.4, T.z, 1.6, 0.6, '#ccc', 1.6);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(10, 8.6, 4.8, 28, 1, true).translate(T.x, 44.8, T.z), new THREE.MeshStandardMaterial({ color: '#4a6d80', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  cab.renderOrder = 20; group.add(cab);
  pl.cyl(T.x, 42.3, T.z, 8.6, 0.3, '#8d9596', 8.6, 28);
  // Fuel farm
  for (const k of TANKS) { pl.cyl(k.x, 0, k.z, k.r, k.h, '#eceeea', k.r, 36); rf.cyl(k.x, k.h, k.z, k.r, 1.3, '#dcdfdb', 1.5, 36); for (let a = 0; a < 14; a++) pl.box(k.x + Math.cos(a / 4) * (k.r + 0.7) - 0.6, (a * k.h) / 14, k.z + Math.sin(a / 4) * (k.r + 0.7) - 0.6, k.x + Math.cos(a / 4) * (k.r + 0.7) + 0.6, (a * k.h) / 14 + 0.15, k.z + Math.sin(a / 4) * (k.r + 0.7) + 0.6, '#889'); }
  for (const [x0, z0, x1, z1] of [[-1010, 456, -850, 457], [-1010, 504, -850, 505], [-1010, 456, -1009, 505], [-851, 456, -850, 505]] as const) pl.box(x0, 0, z0, x1, 1.8, z1, '#b5b0a4');
  // Energy centre outside: transformers, cooling towers, stacks
  for (const x of [245, 262]) { pl.box(x, 0, 622, x + 9, 4.5, 634, '#7e8f86'); for (let i = 0; i < 3; i++) pl.cyl(x + 2 + i * 2.5, 4.5, 628, 0.3, 1.6, '#6e4a36', 0.2, 8); }
  for (let i = 0; i < 3; i++) pl.cyl(250 + i * 9, 12, 690, 0.8, 9, '#8b9394', 0.8, 12);
  // Pond wall, water plant basins
  for (const [x0, z0, x1, z1] of [[POND.x0 - 1, POND.z0 - 1, POND.x1 + 1, POND.z0], [POND.x0 - 1, POND.z1, POND.x1 + 1, POND.z1 + 1], [POND.x0 - 1, POND.z0, POND.x0, POND.z1], [POND.x1, POND.z0, POND.x1 + 1, POND.z1]] as const) pl.box(x0, 0, z0, x1, 1, z1, '#b7b7ae');
  pl.box(POND.x1 + 6, 0, 470, POND.x1 + 26, 3.4, 484, '#a9b0ab');
  for (const x of [-745, -715, -685]) pl.cyl(x, 0, 540, 11, 2.6, '#b4b7b0', 11, 32);
  for (const x of [-735, -705]) pl.cyl(x, 0, 660, 9, 9, '#cfd6d6', 9, 32);
  // Hangar and fire station doors, cargo doors
  so.box(965, 0, 359.4, 1075, 23, 360, '#8fa3ad'); for (let i = 0; i < 6; i++) so.box(-42 + i * 14.4, 0, -214.9, -31 + i * 14.4, 6.2, -214.4, '#e3e3dd');
  for (let i = 0; i < 12; i++) { so.box(630 + i * 21, 1, 500, 641 + i * 21, 5.5, 500.5, '#7c8b92'); so.box(630 + i * 21, 0, 431.5, 641 + i * 21, 6, 432, '#8b9aa1'); }
  // Apron light masts
  const masts = MASTS;
  for (const [x, z] of masts) { pl.cyl(x, 0, z, 0.5, 24, '#9aa3a6', 0.3, 8); pl.box(x - 2.4, 24, z - 0.5, x + 2.4, 25, z + 0.5, '#8a9396'); }
  const heads = new Batch(); for (const [x, z] of masts) heads.box(x - 2.2, 23.6, z - 0.7, x + 2.2, 24, z + 0.7, '#fff');
  const hm = heads.mesh(lamp, { cast: false }); hm.geometry.deleteAttribute('color'); group.add(hm);
  // ILS antennas and glide path mast
  for (const s of [-1, 1]) { for (let k = -7; k <= 7; k++) pl.box(s * 2115 - 0.4, 0, k * 2.4 - 0.15, s * 2115 + 0.4, 3, k * 2.4 + 0.15, '#d8522f'); pl.box(s * 1500 - 0.3, 0, -120.3, s * 1500 + 0.3, 14, -119.7, '#d8522f'); pl.box(s * 1500 - 3, 0, -128, s * 1500 + 3, 2.8, -124, '#ddd'); }
  pl.cyl(-1450, 0, -110, 0.15, 10, '#e8e8e8', 0.1, 8); pl.box(-1453, 0, -113, -1450, 1.6, -111, '#ddd');
  // Solar field
  const sol = new Batch();
  for (let z = SOLAR.z0 + 6; z < SOLAR.z1; z += 9) for (let x = SOLAR.x0; x < SOLAR.x1; x += 30) sol.add(new THREE.BoxGeometry(28, 0.15, 4), '#1f3a57', x + 14, 1.5, z, 0, 0.21);
  const fore = fc.mesh(plain), cabTop = cabRoof.mesh(roof); group.add(fore, cabTop);
  shell.add(gl.mesh(glass, { name: 'glass' }), rf.mesh(roof, { name: 'roof' }));
  group.add(so.mesh(solid), pl.mesh(plain), sol.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.5 })));

  // Interiors
  const levels = {} as Record<Level, THREE.Group>;
  const mk = (l: Level, b: Batch, extra?: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(b.mesh(inner, { cast: false })); for (const e of extra ?? []) g.add(e); g.visible = false; levels[l] = g; group.add(g); };
  const floors: Record<Level, Batch> = { B1: new Batch(), L0: new Batch(), L1: new Batch(), L2: new Batch(), RF: new Batch() };
  for (const l of ['B1', 'L0', 'L1', 'L2'] as const) {
    const y = LEVELS[l], b = floors[l], up = l === 'L0' ? 0.08 : 0; // the ground floor lies just above the grass
    const outline: [number, number, number, number][] = l === 'B1' ? [[-165, 600, 165, 682]] : l === 'L2' ? [[-165, 600, 165, 682]] : [[-165, 600, 165, 682], [-165, 335, -135, 600], [135, 335, 165, 600]];
    for (const [x0, z0, x1, z1] of outline) b.box(x0, y - 0.35, z0, x1, y - 0.05 + up, z1, l === 'B1' ? '#8f9290' : '#bfc3c1');
    for (const r of ROOMS) if (r.level === l) {
      b.box(r.x0 + 0.1, y - 0.05, r.z0 + 0.1, r.x1 - 0.1, y + up, r.z1 - 0.1, TONE[r.tone]);
      if (r.tone === 'staff' || r.tone === 'plant') { const h = l === 'L2' || r.tone === 'plant' ? 2.8 : 1.1, c = '#e6e8e6'; if (!['RM-SEC', 'RM-PPD', 'RM-IMM', 'RM-CUS'].includes(r.id)) { b.box(r.x0, y, r.z0, r.x1, y + h, r.z0 + 0.15, c); b.box(r.x0, y, r.z0, r.x0 + 0.15, y + h, r.z1, c); b.box(r.x1 - 0.15, y, r.z0, r.x1, y + h, r.z1, c); b.box(r.x0, y, r.z1 - 0.15, r.x1 - 3, y + h, r.z1, c); } }
    }
    for (let x = -150; x <= 150; x += 30) for (const z of [608, 640, 674]) { b.cyl(x, y, z, 0.45, 5.6, '#c7ccca', 0.45, 10); if (l !== 'L2') b.box(x - 13, y + 5.5, z + 9.6, x + 13, y + 5.6, z + 10, '#fffdf2'); }
    for (const s of LIFTS) if (l !== 'L2' || s.z > 600) { for (const [dx, dz] of [[-1.5, -1.6], [1.5, -1.6], [-1.5, 1.6], [1.5, 1.6]] as const) b.box(s.x + dx - 0.12, y, s.z + dz - 0.12, s.x + dx + 0.12, y + 5.5, s.z + dz + 0.12, '#8297a0'); b.box(s.x - 1.6, y + 2.5, s.z + 1.5, s.x + 1.6, y + 3.1, s.z + 1.7, '#4b5f68'); b.box(s.x - 1.6, y, s.z - 1.7, s.x + 1.6, y + 5.5, s.z - 1.62, '#aebbc0'); }
  }
  // L1: check-in islands, security, passport control, shops, gate lounges
  const L1 = floors.L1, y1 = LEVELS.L1;
  for (const cx of CHECKIN_X) {
    L1.box(cx - 0.8, y1, 653, cx + 0.8, y1 + 0.5, 672, '#4b5358'); // collector belt
    for (const s of [-1, 1]) for (let k = 0; k < COUNTERS_PER_SIDE; k++) { const z = 656 + k * 2.8; L1.box(cx + s * 2.6, y1, z - 0.9, cx + s * 3.5, y1 + 1.05, z + 0.9, '#2f6f86'); L1.box(cx + s * 0.9, y1 + 0.1, z - 0.4, cx + s * 2.6, y1 + 0.5, z + 0.4, '#5b6468'); }
    L1.box(cx - 3.6, y1 + 3, 654, cx + 3.6, y1 + 3.5, 672, '#33454e');
  }
  for (let i = 0; i < 12; i++) { const x = -88 + i * 16; L1.box(x - 0.35, y1, 678.6, x + 0.35, y1 + 1.4, 679.2, '#39505b'); L1.box(x - 0.28, y1 + 0.9, 678.5, x + 0.28, y1 + 1.35, 678.62, '#a9e0ee'); }
  for (let i = 0; i < SECURITY_LANES; i++) { const x = laneX(i); L1.box(x - 1.9, y1, 635, x - 0.7, y1 + 0.8, 648, '#6b7479'); L1.box(x - 2.2, y1, 639, x - 0.4, y1 + 1.7, 642.6, '#3d5563'); L1.box(x + 0.6, y1, 640, x + 0.8, y1 + 2.2, 641.4, '#9aa6ab'); L1.box(x + 2, y1, 640, x + 2.2, y1 + 2.2, 641.4, '#9aa6ab'); L1.box(x + 0.6, y1 + 2.2, 640, x + 2.2, y1 + 2.4, 641.4, '#9aa6ab'); L1.box(x + 4, y1, 636, x + 4.1, y1 + 1.2, 648, '#c9d3d6'); }
  for (let i = 0; i < PASSPORT_DEP; i++) { const x = passportX(i); L1.box(x - 1, y1, 624, x + 0.6, y1 + 1.3, 627, '#41596a'); L1.box(x + 2.4, y1, 624, x + 2.6, y1 + 1.1, 627, '#93a3aa'); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * (68 + i * 16); L1.box(x - 7, y1, 634, x + 7, y1 + 3, 634.2, '#dcdad2'); L1.box(x - 7, y1, 634, x - 6.8, y1 + 3, 648, '#dcdad2'); L1.box(x - 6, y1 + 2.6, 633.6, x + 6, y1 + 3.3, 634, ['#a2553a', '#2e7a6a', '#7a5a9a', '#2c6b93', '#a5832c', '#7a8c35'][i]!); for (let k = 0; k < 3; k++) L1.box(x - 5 + k * 4, y1, 638, x - 3 + k * 4, y1 + 1.5, 645, '#b98f62'); }
  const seat = (b: Batch, x: number, y: number, z: number, along: boolean) => { const [w, d] = along ? [4.6, 0.6] : [0.6, 4.6]; b.box(x - w / 2, y + 0.35, z - d / 2, x + w / 2, y + 0.48, z + d / 2, '#34596a'); b.box(x - w / 2, y + 0.48, z - (along ? 0.05 : d / 2), x + (along ? w / 2 : 0.05), y + 0.95, z + (along ? 0.05 : d / 2), '#2c4c5b'); };
  for (let x = -150; x <= 150; x += 12) for (const z of [604, 611]) if (Math.abs(x) > 20) seat(L1, x, y1, z, true);
  for (const s of STANDS) if (s.contact) { const px = s.pier === 'A' ? -150 : 150, d = Math.sign(s.nose[0] - px); for (let i = -2; i <= 2; i++) for (const o of [5, 8]) if (Math.abs(i) > 0) seat(L1, px + d * o, y1, s.nose[1] + i * 5.4, false); L1.box(px + d * 12.4, y1, s.nose[1] - 1, px + d * 13.2, y1 + 1.1, s.nose[1] + 1, '#2f6f86'); L1.box(px + d * 13.6, y1 + 2.4, s.nose[1] - 1.5, px + d * 13.8, y1 + 3.2, s.nose[1] + 1.5, '#f0c84a'); }
  for (const m of WALKS) { L1.box(m.x - 0.7, y1, m.z0, m.x + 0.7, y1 + 0.06, m.z1, '#3f474b'); for (const s of [-1, 1]) L1.box(m.x + s * 0.8 - 0.06, y1, m.z0, m.x + s * 0.8 + 0.06, y1 + 1, m.z1, '#7f979f'); }
  // L0: passport control, carousels, customs, arrivals
  const L0 = floors.L0;
  for (let i = 0; i < PASSPORT_ARR; i++) { const x = -71.5 + i * 11; L0.box(x - 1, 0, 612, x + 0.6, 1.3, 615, '#41596a'); L0.box(x + 2.4, 0, 612, x + 2.6, 1.1, 615, '#93a3aa'); }
  for (const x of CAROUSELS) { for (const s of [-1, 1]) L0.box(x + s * 4 - 0.8, 0, 632, x + s * 4 + 0.8, 0.45, 652, '#565e62'); L0.box(x - 4.8, 0, 652, x + 4.8, 0.45, 653.6, '#565e62'); L0.box(x - 4.8, 0, 630.4, x + 4.8, 0.45, 632, '#565e62'); L0.box(x - 3, 0, 633, x + 3, 0.8, 651, '#c3c7c5'); L0.box(x - 1.6, 2.6, 641, x + 1.6, 3.6, 641.3, '#22343c'); }
  for (const x of [-30, -10, 10, 30]) L0.box(x - 2.5, 0, 662, x + 2.5, 0.9, 663.2, '#7b8a91');
  for (const s of [-1, 1]) { const px = s * 150; for (let z = 545; z < 585; z += 8) { seat(L0, px, 0, z, true); L0.box(px + s * 13.4, 0, z - 0.8, px + s * 14, 1.1, z + 0.8, '#2f6f86'); } }
  // L2: control rooms, lounge, offices
  const L2 = floors.L2, y2 = LEVELS.L2;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = -44 + i * 7.4, z = 651 + r * 5.5; L2.box(x - 2.6, y2, z, x + 2.6, y2 + 0.75, z + 1, '#46555c'); for (const k of [-1.4, 0, 1.4]) L2.box(x + k - 0.6, y2 + 0.8, z + 0.15, x + k + 0.6, y2 + 1.3, z + 0.2, '#67bcd3'); }
  L2.box(-45, y2 + 1, 641, -5, y2 + 2.7, 641.3, '#2b5566'); for (let i = 0; i < 8; i++) L2.box(-44.5 + i * 4.9, y2 + 1.1, 641.3, -40 + i * 4.9, y2 + 2.6, 641.35, i % 3 ? '#4d9db4' : '#7fbf8f');
  for (let i = 0; i < 4; i++) { L2.box(9 + i * 7, y2, 654, 14 + i * 7, y2 + 0.75, 655, '#46555c'); L2.box(9.4 + i * 7, y2 + 0.8, 654.2, 13.6 + i * 7, y2 + 1.4, 654.3, '#8fa9b5'); }
  for (let x = -158; x < -64; x += 9) for (const z of [610, 620, 630]) seat(L2, x, y2, z, true);
  for (let x = 66; x < 160; x += 8) for (let z = 610; z < 675; z += 8) L2.box(x, y2, z, x + 3.6, y2 + 0.75, z + 1.6, '#a68a63');
  // B1: plant and server rooms. The baggage system draws its own belts.
  const B1 = floors.B1, yb = LEVELS.B1;
  for (let i = 0; i < 6; i++) B1.box(-155 + i * 14, yb, 612, -146 + i * 14, yb + 3, 618, rng.next() > 0.5 ? '#6f8f86' : '#7d8890');
  for (let i = 0; i < 10; i++) for (const z of [660, 666]) B1.box(-150 + i * 4.4, yb, z, -146.4 + i * 4.4, yb + 2.1, z + 1.1, '#2d3a41');
  // The opening in the upper floor above each escalator, with a glass guard.
  for (const e of ESCALATORS) {
    const a = LEVELS[e.from], c = LEVELS[e.to], top = Math.max(a, c), s = Math.sign(c - a), f = floors[top === LEVELS.L1 ? 'L1' : 'L2'], z0 = e.z - s * 6.2, z1 = e.z + s * 1.2;
    f.box(e.x - 0.85, top + 0.01, Math.min(z0, z1), e.x + 0.85, top + 0.03, Math.max(z0, z1), '#20282c').box(e.x - 0.65, top + 0.02, z0 - 0.7, e.x + 0.65, top + 0.05, z0 + 0.7, '#8d9a9f');
    for (const q of [-0.9, 0.9]) f.box(e.x + q - 0.04, top, Math.min(z0, z1), e.x + q + 0.04, top + 1.05, Math.max(z0, z1), '#8fb0ba');
    f.box(e.x - 0.9, top, z1 - 0.04, e.x + 0.9, top + 1.05, z1 + 0.04, '#8fb0ba');
  }
  // Escalators: the frame and the two sides. The moving steps are in services.ts.
  for (const e of ESCALATORS) { const a = LEVELS[e.from], c = LEVELS[e.to], lo = Math.min(a, c), t = Math.sign(c - a) * 0.463, f = floors[lo === 0 ? 'L0' : 'L1']; f.add(new THREE.BoxGeometry(1.3, 0.35, 13.4), '#4c565b', e.x, lo + 2.75, e.z, 0, t); for (const q of [-0.72, 0.72]) f.add(new THREE.BoxGeometry(0.08, 0.95, 13.6), '#9fb3bb', e.x + q, lo + 3.45, e.z, 0, t).add(new THREE.BoxGeometry(0.14, 0.1, 13.8), '#22292d', e.x + q, lo + 3.98, e.z, 0, t); }
  // Roof level uses the same objects as the shell roof.
  for (const l of ['B1', 'L0', 'L1', 'L2', 'RF'] as const) mk(l, floors[l].empty ? floors[l].box(0, 25, 0, 0.01, 25.01, 0.01, '#fff') : floors[l]);

  const shellGlass = shell.getObjectByName('glass') as THREE.Mesh, shellRoof = shell.getObjectByName('roof') as THREE.Mesh;
  return {
    group, levels, shell,
    night(v) { flood.uFlood.value = v; glass.emissiveIntensity = 0.75 * v; lamp.emissiveIntensity = 2.6 * v; inner.emissiveIntensity = 0.05 + 0.3 * v; inner.emissive.set(v > 0.3 ? '#ffe2b8' : '#ffffff'); },
    mode(m, level, tower) {
      fore.visible = m !== 'open' || level === 'RF'; cabTop.visible = cab.visible = !tower;
      const see = m !== 'solid';
      glass.transparent = see; glass.opacity = m === 'glass' ? 0.28 : m === 'xray' ? 0.12 : 1; glass.depthWrite = !see; glass.needsUpdate = true;
      for (const x of [solid, roof]) { x.transparent = m === 'xray'; x.opacity = m === 'xray' ? 0.16 : 1; x.depthWrite = m !== 'xray'; x.needsUpdate = true; }
      shellGlass.visible = m !== 'open'; shellRoof.visible = m !== 'open' || level === 'RF'; shellGlass.castShadow = !see;
      if (m === 'open' && level === 'RF') shellGlass.visible = true;
      for (const l of Object.keys(levels) as Level[]) levels[l].visible = m === 'open' ? l === level : see;
    },
  };
}
export const buildingAt = (x: number, z: number): Building | undefined => BUILDINGS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
