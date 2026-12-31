import * as THREE from 'three';
import { vi } from 'vitest';
import { Host } from '@/twin/host';
import { SceneClock } from '@/twin/clock';
import type { TwinSnapshot } from '@/twin/protocol';
import { cutAll } from '@/scene/smooth';
import type { Frame, SceneLayer } from '@/scene/world';
import type { StartConfig } from '@/engine/types';

/** Wall time of the test in ms. */
export let wall = 1000;
export let host: Host;
const inbox: { at: number; f: () => void }[] = [];
/** The answer of the worker comes a little later, like in the browser. */
export const ask = (q: Parameters<Host['query']>[0]) => { const r: unknown = structuredClone(host.query(q)); return { then: (ok: (x: unknown) => void) => { inbox.push({ at: wall + 25, f: () => ok(r) }); return { finally: (g: () => void) => { inbox.push({ at: wall + 25, f: g }); } }; } }; };

export function browser() {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  Object.assign(globalThis, { innerHeight: 800, document: { createElement: () => ({ getContext: () => ctx, width: 1, height: 1, style: {} }) } });
  vi.spyOn(performance, 'now').mockImplementation(() => wall);
}
export interface Film { ms: number; t: number; items: Map<string, { x: number; y: number; z: number; yaw: number }> }
/**
 * Runs the worker loop and the scene like a browser: a tick each 50 ms, a snapshot at least each 240 ms, and pictures
 * at 60 a second with small irregular delays.
 */
export function film(cfg: Partial<StartConfig>, speed: number, seconds: number, layers: () => SceneLayer[], look: Partial<Frame>, warm = 8, before?: (h: Host) => void, picture?: (l: SceneLayer[], n: number) => void) {
  host = new Host({ seed: 2027, startLocalHour: 9, traffic: 1, weather: 'clear', ...cfg }); before?.(host); host.control({ op: 'speed', speed });
  const clock = new SceneClock(), list = layers(), out: Film[] = [], cam = new THREE.PerspectiveCamera(); cam.position.set(0, 120, 500); inbox.length = 0;
  let snap = structuredClone(host.snapshot()) as TwinSnapshot, dirty = false, sent = wall, tick = wall, last = wall, cuts = -1, calm = 0; clock.push(snap.t, snap.speed, wall);
  const end = wall + (seconds + warm) * 1000; let n = 0;
  while (wall < end) {
    n++; wall += 16.667 + ((n * 7919) % 13 === 0 ? 14 : ((n * 31) % 5) * 0.4 - 0.8);
    while (tick + 50 + ((tick * 7) % 9) <= wall) { const d = 50 + ((tick * 7) % 9); tick += d; let i = 0; if (host.tick(d, 1e9, () => i++ * 0)) dirty = true; if (dirty && tick - sent >= 240) { const s = structuredClone(host.snapshot()) as TwinSnapshot; inbox.push({ at: tick + 6 + (tick % 11), f: () => { snap = s; clock.push(s.t, s.speed, wall); } }); sent = tick; dirty = false; } }
    for (let i = 0; i < inbox.length;) { const m = inbox[i]!; if (m.at <= wall) { inbox.splice(i, 1); m.f(); } else i++; }
    const t = clock.tick(wall), dt = Math.min(0.1, (wall - last) / 1000); last = wall; if (clock.cuts !== cuts) { cuts = clock.cuts; cutAll(); } calm += dt * Math.min(4, speed);
    const f: Frame = { t, dt, snap, cam, view: 'xray', level: 'L1', day: 1, show: {}, detail: 1, selected: null, focus: new THREE.Vector3(0, 0, 600), inner: true, wind: { x: 1, z: 0 }, calm, ...look };
    for (const l of list) l.update(f);
    if (wall > end - seconds * 1000) { const items: Film['items'] = new Map(); for (const l of list) for (const i of l.items?.() ?? []) items.set(i.id, { x: i.x, y: i.y, z: i.z, yaw: i.yaw }); out.push({ ms: wall, t, items }); picture?.(list, out.length); }
  }
  return out;
}
