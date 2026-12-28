import type * as THREE from 'three';
import { Shape } from './shape';

/** The path point is the front axle. `front` is the distance from there to the bumper, `lift` moves up at the aircraft. */
export interface VehicleModel { geo: THREE.BufferGeometry; lift?: THREE.BufferGeometry; liftMode?: 'raise' | 'stretch'; front: number; wb: number; size: [number, number, number]; dock?: boolean; carts?: number }
const Y = '#e2b33a', W = '#e9eced', D = '#23292d', G = '#3a464d', GL = '#22323c', R = '#b8382f', B = '#2e6f94';

const cab = (s: Shape, x: number, w: number, h: number, l: number, c: string, y = 0.55) => { s.box(x, y, 0, l, h * 0.5, w, c); s.box(x - 0.05, y + h * 0.5, 0, l * 0.9, h * 0.42, w * 0.94, GL); s.box(x - 0.05, y + h * 0.92, 0, l * 0.92, h * 0.08, w * 0.96, c); };
const wheels = (s: Shape, xs: number[], w: number, r: number) => { for (const x of xs) for (const z of [1, -1]) s.wheel(x, r, z * (w / 2 - 0.16), r, 0.32); };
const truck = (len: number, w: number, c: string, wb: number) => { const s = new Shape(); s.box(1.05 - len / 2 + 0.2, 0.55, 0, len, 0.3, w * 0.82, D); cab(s, 0.35, w, 1.9, 1.8, c); wheels(s, [0.3, -wb], w, 0.48); return s; };

export const VEHICLE_MODELS: Record<string, () => VehicleModel> = {
  tug: () => { const s = new Shape(); s.box(-1.9, 0.45, 0, 6.6, 0.75, 2.9, Y); s.box(-1.9, 0.42, 0, 6.7, 0.18, 3, D); cab(s, 0.2, 2.2, 1.5, 1.6, Y, 1.05); wheels(s, [0.1, -3.9], 2.9, 0.62); return { geo: s.build(), front: 1.5, wb: 4, size: [6.8, 2.6, 3] }; },
  gpu: () => { const s = new Shape(); cab(s, 0.4, 1.9, 1.5, 1.5, W, 0.45); s.box(-2.6, 0.5, 0, 3.4, 1.7, 1.95, Y); s.box(-2.6, 0.9, 0, 3.45, 0.5, 2, D); wheels(s, [0.3, -3.2], 2, 0.38); return { geo: s.build(), front: 1.1, wb: 3.5, size: [5.6, 2.3, 2.1] }; },
  stairs: () => {
    const s = truck(8, 2.2, W, 5), l = new Shape();
    // The stairs rise to the front. Height 1 is stretched to the height of the door.
    for (let i = 0; i < 12; i++) l.box(-6.4 + i * 0.62, (i / 12) * 0.98, 0, 0.62, 0.05, 1.5, '#b9c2c6');
    l.box(2.2, 0.96, 0, 2.2, 0.05, 2.1, '#b9c2c6');
    for (const z of [1, -1]) { l.quad([[-6.6, 0.02, z * 0.82], [1.2, 0.98, z * 0.82], [1.2, 1.3, z * 0.82], [-6.6, 0.34, z * 0.82]], B); l.quad([[1.2, 0.98, z * 1.05], [3.2, 0.98, z * 1.05], [3.2, 1.3, z * 1.05], [1.2, 1.3, z * 1.05]], B); }
    return { geo: s.build(), lift: l.build(), liftMode: 'stretch', front: 3.3, wb: 5, size: [10, 4, 2.3], dock: true };
  },
  bus: () => { const s = new Shape(); s.box(-4.4, 0.35, 0, 12.6, 1, 2.9, W); s.box(-4.4, 1.35, 0, 12.5, 1.15, 2.84, GL, 3); s.box(-4.4, 2.5, 0, 12.6, 0.4, 2.9, B); for (const x of [-1, -4.4, -7.8]) for (const z of [1, -1]) s.box(x, 0.45, z * 1.44, 1.5, 2, 0.06, '#7d8b92'); wheels(s, [0, -8], 2.95, 0.5); return { geo: s.build(), front: 1.9, wb: 8, size: [12.8, 3, 3] }; },
  loader: () => { const s = new Shape(), l = new Shape(); s.box(-1.4, 0.5, 0, 6.6, 0.5, 1.9, Y); s.box(0.9, 1, -0.7, 1, 1, 0.5, D); wheels(s, [0.5, -3.2], 2, 0.42); for (let i = 0; i < 9; i++) l.box(-5 + i * 0.95, i / 9, 0, 0.97, 0.08, 0.95, D, 0, 0.1); for (const z of [1, -1]) l.quad([[-5.4, 0.05, z * 0.52], [3.4, 1.02, z * 0.52], [3.4, 1.12, z * 0.52], [-5.4, 0.15, z * 0.52]], Y); return { geo: s.build(), lift: l.build(), liftMode: 'stretch', front: 3.2, wb: 3.6, size: [9, 2.8, 2.1], dock: true }; },
  dolly: () => { const s = new Shape(); s.box(-0.6, 0.35, 0, 2.7, 0.6, 1.5, Y); s.box(-1.2, 0.95, 0, 0.7, 0.9, 1.3, G); s.box(-0.9, 1.9, 0, 1.6, 0.08, 1.4, Y); wheels(s, [0.1, -1.5], 1.55, 0.34); return { geo: s.build(), front: 0.9, wb: 1.6, size: [2.8, 2, 1.6], carts: 3 }; },
  catering: () => { const s = truck(7.6, 2.4, W, 4.6), l = new Shape(); l.box(-3.4, 1.05, 0, 5.6, 2.2, 2.45, W); l.box(-3.4, 1.05, 0, 5.62, 0.4, 2.47, R); l.box(0.4, 3.2, 0, 2.6, 0.06, 2.2, '#b9c2c6'); for (const x of [-1.8, -4.8]) l.box(x, 0.2, 0, 0.12, 0.9, 1.6, G); return { geo: s.build(), lift: l.build(), liftMode: 'raise', front: 1.7, wb: 4.6, size: [8, 3.4, 2.5], dock: true }; },
  cleaning: () => { const s = new Shape(); cab(s, 0.2, 2, 1.7, 1.7, W, 0.45); s.box(-2.5, 0.45, 0, 3.8, 1.9, 2.02, W); s.box(-2.5, 1, 0, 3.82, 0.35, 2.04, '#4b9b86'); wheels(s, [0.2, -3.3], 2.05, 0.36); return { geo: s.build(), front: 1.1, wb: 3.5, size: [5.6, 2.4, 2.1], dock: true }; },
  water: () => { const s = truck(6.6, 2.2, W, 4); s.tank(-3, 1.75, 0, 0.95, 4, B); s.box(-5.1, 0.85, 0, 0.5, 1.1, 1.8, D); wheels(s, [], 2, 0.4); return { geo: s.build(), front: 1.3, wb: 4, size: [6.9, 2.7, 2.3], dock: true }; },
  dispenser: () => { const s = truck(5.8, 2.2, W, 3.6); s.box(-2.7, 0.85, 0, 3.4, 1.1, 2.1, Y); s.box(-2.2, 1.95, 0, 1.8, 0.1, 1.6, G); s.box(-3.9, 1.95, 0, 0.6, 0.5, 1.6, D); return { geo: s.build(), front: 1.3, wb: 3.6, size: [6, 2.6, 2.3] }; },
  refueller: () => { const s = truck(10.4, 2.5, W, 6.6); s.tank(-4.9, 1.95, 0, 1.15, 7.4, Y); s.box(-4.9, 0.85, 0, 7.2, 0.3, 2.2, D); s.wheel(-5.4, 0.48, 1.05, 0.48, 0.32); s.wheel(-5.4, 0.48, -1.05, 0.48, 0.32); return { geo: s.build(), front: 1.3, wb: 6.6, size: [10.8, 3.1, 2.6] }; },
};
export const cartModel = () => { const s = new Shape(); s.box(-1.5, 0.42, 0, 2.7, 0.14, 1.55, G); s.box(-0.05, 0.42, 0, 0.6, 0.06, 0.08, D); for (const x of [-0.2, -2.8]) s.box(x, 0.5, 0, 0.06, 1.35, 1.5, '#9aa5aa'); s.box(-1.5, 1.85, 0, 2.75, 0.07, 1.6, W); for (const [x, z, c] of [[-0.8, 0.3, '#5b4a3e'], [-1.5, -0.3, '#2f4d63'], [-2.2, 0.25, '#7a2f38'], [-1.1, -0.35, '#30353a'], [-1.9, 0.1, '#4b5a3c']] as const) s.box(x, 0.56, z, 0.62, 0.72, 0.62, c); wheels(s, [-0.5, -2.5], 1.55, 0.24); return s.build(); };

export interface RescueModel extends VehicleModel { beacon: [number, number, number] }
const RED = '#c4322a', LIME = '#dfe34a';
/** Foam tender and command vehicle of the airport fire service. */
export const RESCUE_MODELS = {
  tender: (): RescueModel => {
    const s = new Shape(); s.box(-4, 0.75, 0, 11.4, 0.4, 2.6, D); s.box(0.55, 0.8, 0, 2.5, 1.15, 3, RED); s.box(0.6, 1.95, 0, 2.3, 1.15, 2.9, GL); s.box(0.45, 3.1, 0, 2.3, 0.14, 2.94, RED); s.box(-5.1, 1.15, 0, 8.7, 2.1, 3, RED); s.box(-5.1, 1.75, 0, 8.72, 0.36, 3.04, LIME); s.box(0.55, 1.35, 0, 2.52, 0.3, 3.04, LIME);
    for (const x of [-2.2, -4.6, -7]) for (const z of [1, -1]) s.box(x, 1.3, z * 1.5, 1.8, 1.5, 0.04, '#a9b2b6'); s.box(-5.4, 3.25, 0, 6.8, 0.18, 2.4, D); s.box(-0.9, 3.25, 0, 0.7, 0.45, 0.7, D); s.box(0.5, 3.55, 0, 2.4, 0.16, 0.2, '#d8dcdd'); s.box(1.95, 0.75, 0, 0.35, 0.5, 2.9, '#e9eced'); s.box(2.2, 1.15, 0, 0.9, 0.14, 0.16, '#d8dcdd'); wheels(s, [0.1, -4.8, -6.5], 3, 0.68);
    return { geo: s.build(), front: 2.2, wb: 5.6, size: [12, 3.8, 3.1], beacon: [0.9, 3.42, 1.1] };
  },
  command: (): RescueModel => { const s = new Shape(); s.box(-1.4, 0.5, 0, 5.4, 0.9, 2, RED); s.box(-1.5, 1.4, 0, 3.7, 0.7, 1.86, GL); s.box(-1.5, 2.1, 0, 3.6, 0.1, 1.86, RED); s.box(-1.4, 0.8, 0, 5.42, 0.22, 2.03, LIME); wheels(s, [0.2, -3], 2, 0.42); return { geo: s.build(), front: 1.3, wb: 3.2, size: [5.6, 2.4, 2.1], beacon: [-0.6, 2.35, 0.7] }; },
  security: (): RescueModel => { const s = new Shape(); s.box(-1.4, 0.5, 0, 5.4, 0.9, 2, W); s.box(-1.5, 1.4, 0, 3.7, 0.7, 1.86, GL); s.box(-1.5, 2.1, 0, 3.6, 0.1, 1.86, W); s.box(-1.4, 0.8, 0, 5.42, 0.22, 2.03, B); wheels(s, [0.2, -3], 2, 0.42); return { geo: s.build(), front: 1.3, wb: 3.2, size: [5.6, 2.4, 2.1], beacon: [-0.6, 2.35, 0.7] }; },
};
/** Vehicles of the public road. The paint comes from the instance. */
export const carModel = () => { const s = new Shape(); s.box(0, 0.32, 0, 4.4, 0.55, 1.8, W, 1); s.box(1.65, 0.8, 0, 1, 0.1, 1.66, W, 1); s.box(-0.25, 0.86, 0, 2.5, 0.5, 1.6, GL); s.box(-0.35, 1.34, 0, 2, 0.09, 1.52, W, 1); s.box(2.2, 0.5, 0, 0.06, 0.16, 1.5, '#eef4f6'); s.box(-2.2, 0.55, 0, 0.06, 0.14, 1.5, R); wheels(s, [1.4, -1.35], 1.84, 0.33); return s.build(); };
export const coachModel = () => { const s = new Shape(); s.box(0, 0.4, 0, 11.6, 0.95, 2.5, W, 1); s.box(0, 1.35, 0, 11.5, 1.25, 2.44, GL, 3); s.box(0, 2.6, 0, 11.6, 0.4, 2.5, W, 2); for (const x of [-3.6, 0, 3.6]) s.box(x, 1.3, 0, 0.14, 1.35, 2.48, W, 2); wheels(s, [3.9, -3.4], 2.52, 0.5); return s.build(); };
export const vanModel = () => { const s = new Shape(); s.box(-0.3, 0.4, 0, 5.2, 1, 1.95, W, 2); s.box(-0.7, 1.4, 0, 4, 0.85, 1.9, W, 2); s.box(1.55, 1.35, 0, 0.7, 0.75, 1.8, GL); s.box(-0.3, 0.85, 0, 5.22, 0.28, 1.97, W, 1); s.box(0.6, 2.25, 0, 0.3, 0.16, 1, '#ff9d2e'); wheels(s, [1.5, -1.9], 2, 0.36); return s.build(); };
export const lorryModel = () => { const s = new Shape(); cab(s, 6.4, 2.5, 2.7, 2.2, W, 0.6); s.box(6.4, 1.2, 0, 2.22, 0.35, 2.52, W, 1); s.box(-0.4, 0.8, 0, 13, 0.3, 2.3, D); s.box(-1, 1.1, 0, 11.6, 2.8, 2.5, W, 1); s.box(-1, 3.6, 0, 11.64, 0.3, 2.54, W, 2); wheels(s, [6.5, 4.2, -3.6, -4.8, -6], 2.5, 0.5); return s.build(); };
