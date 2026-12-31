import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SceneClock } from '@/twin/clock';
import { CameraRig } from '@/scene/cameras';
import { cutAll, History, Slides } from '@/scene/smooth';
import { landsideLayer } from '@/scene/landside';
import { peopleLayer } from '@/scene/people';
import { safetyLayer } from '@/scene/safety';
import { servicesLayer } from '@/scene/services';
import { trafficLayer } from '@/scene/traffic';
import { cargoLayer } from '@/scene/cargo';
import { browser, film } from './smooth-tools';

vi.mock('@/twin/store', async () => { const m = await import('./smooth-tools'); return { query: m.ask, useTwin: { getState: () => ({}) } }; });

/** Runs a clock at 60 pictures a second. The engine sends whole seconds, as the worker does. `real` is the speed that the computer reaches. */
function runClock(speed: number, seconds: number, real = speed) {
  const c = new SceneClock(), rates: number[] = []; let sent = 0, engine = 100, newest = 100, ahead = 0; c.push(100, speed, 0); c.tick(0);
  for (let ms = 16; ms < seconds * 1000; ms += 16) {
    if (ms % 48 === 0) { engine += real * 0.048; if (Math.floor(engine) > newest && ms - sent >= 240) { sent = ms; newest = Math.floor(engine); c.push(newest, speed, ms + (ms % 7)); } }
    const a = c.t, b = c.tick(ms + 8); if (ms > 6000) rates.push((b - a) / 0.016); if (b > newest) ahead++;
  }
  return { min: Math.min(...rates), max: Math.max(...rates), lag: newest - c.t, ahead, cuts: c.cuts };
}

describe('clock of the moving pictures', () => {
  it.each([1, 2, 5, 10, 20, 50, 100])('runs evenly at ×%i', (v) => {
    const r = runClock(v, 20); expect(r.min).toBeGreaterThan(v * 0.9); expect(r.max).toBeLessThan(v * 1.1); expect(r.ahead).toBe(0); expect(r.cuts).toBe(1); expect(r.lag).toBeLessThan(2.2 + v * 0.45);
  });
  it('stays even when the computer is too slow for the speed', () => { const r = runClock(100, 25, 40); expect(r.min).toBeGreaterThan(30); expect(r.max).toBeLessThan(50); expect(r.cuts).toBe(1); });
  it('stops at the exact second, and jumps only when the engine jumps', () => {
    const c = new SceneClock(); c.push(50, 1, 0); c.tick(0); for (let s = 1; s < 8; s++) { c.push(50 + s, 1, s * 1000); for (let k = 0; k < 60; k++) c.tick(s * 1000 + k * 16.6); }
    let last = c.t; c.push(57, 0, 8000); for (let k = 0; k < 400; k++) { const t = c.tick(8000 + k * 16.6); expect(t).toBeGreaterThanOrEqual(last); expect(t - last).toBeLessThan(0.08); last = t; } expect(c.t).toBe(57); expect(c.cuts).toBe(1);
    c.push(20, 0, 15000); expect(c.t).toBe(20); expect(c.cuts).toBe(2);
    c.push(3620, 0, 15100); c.tick(15110); c.tick(15120); expect(c.t).toBe(3620); expect(c.cuts).toBe(3);
  });
});

describe('tools for soft movement', () => {
  it('slides to a new way without a jump of the place or of the speed', () => {
    cutAll(); const s = new Slides(), dt = 1 / 60; let old = 0, v = 0, dv = 0, x = 0;
    for (let i = 0; i < 400; i++) { s.begin(); const t = i * dt, p = t < 2 ? 3 * t : 9 + 3 * (t - 2); x = s.put('a', t < 2 ? '1' : '2', { x: p, y: 0, z: 0, yaw: 0 }, dt, 1).x; if (i > 1) dv = Math.max(dv, Math.abs((x - old) / dt - v)); v = (x - old) / dt; old = x; }
    expect(dv).toBeLessThan(0.6); expect(x).toBeCloseTo(9 + 3 * (399 * dt - 2), 6);
  });
  it('draws the value between two snapshots', () => { cutAll(); const h = new History<'a'>(); h.push(10, () => ({ a: 0 })); h.push(20, () => ({ a: 1 })); expect(h.at('a', 15)).toBeCloseTo(0.5); expect(h.at('a', 25)).toBe(1); expect(h.at('a', 5)).toBe(0); });
  it('keeps an exact distance between the camera and a followed aircraft', () => {
    const r = new CameraRig(), cam = new THREE.PerspectiveCamera(), p = new THREE.Vector3(); r.set({ view: 'follow' }, true); let d0 = 0;
    for (let i = 0; i < 300; i++) { const dt = i % 5 ? 0.016 : 0.034; p.x += 80 * dt; r.follow = p; r.update(dt, cam); if (i === 150) d0 = cam.position.x - p.x; if (i > 150) expect(cam.position.x - p.x).toBeCloseTo(d0, 1); }
  });
});

describe('all moving objects, picture by picture', () => {
  // The largest change of speed between two pictures, in m/s for each unit of the time speed. At high time speed the braking of a landing aircraft is a large change too.
  it.each([[1, 14, 6], [10, 8, 14], [100, 5, 14]])('has no jump at ×%i', (speed, seconds, most) => {
    browser(); const f = film({}, speed, seconds, () => [trafficLayer(), peopleLayer(), servicesLayer(), safetyLayer(), landsideLayer(), cargoLayer()], {});
    const bad: string[] = []; let moved = 0;
    for (let i = 2; i < f.length; i++) {
      const A = f[i - 2]!, B = f[i - 1]!, C = f[i]!, d1 = (B.ms - A.ms) / 1000, d2 = (C.ms - B.ms) / 1000; expect((C.t - B.t) / d2 / speed).toBeGreaterThan(0.85); expect((C.t - B.t) / d2 / speed).toBeLessThan(1.15);
      for (const [id, c] of C.items) {
        const a = A.items.get(id), b = B.items.get(id); if (!a || !b || Math.abs(c.x) > 15_000) continue; // far away a new aircraft comes into the picture
        const dv = Math.hypot((c.x - b.x) / d2 - (b.x - a.x) / d1, (c.y - b.y) / d2 - (b.y - a.y) / d1, (c.z - b.z) / d2 - (b.z - a.z) / d1); if (c.x !== b.x) moved++;
        if (dv > most * speed) bad.push(`${id} picture ${i}: ${dv.toFixed(1)} m/s at ${c.x.toFixed(0)},${c.y.toFixed(0)},${c.z.toFixed(0)}`);
      }
    }
    expect(moved).toBeGreaterThan(1000); expect(bad).toEqual([]);
  });
});
