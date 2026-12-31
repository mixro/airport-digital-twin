/** Tools that keep moving objects free of jumps between two pictures. */
export const turn = (from: number, to: number) => { const d = to - from; return Math.atan2(Math.sin(d), Math.cos(d)); };
/** Share of the way that a soft follower goes in `dt` seconds. It gives the same result at every picture rate. */
export const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
const soft = (u: number) => (u <= 0 ? 1 : u >= 1 ? 0 : 1 - u * u * (3 - 2 * u));

let epoch = 0;
/** After a jump of the clock all objects start at their new place. */
export const cutAll = () => { epoch++; };
export const cutCount = () => epoch;

/** Values that arrive once for each snapshot. The scene draws the value that belongs to its own, slightly older time. */
export class History<K extends string> {
  private h: { t: number; v: Record<K, number> }[] = [];
  private e = -1;
  push(t: number, read: () => Record<K, number>) {
    const h = this.h, l = h[h.length - 1]; if (this.e !== epoch || (l && t < l.t)) { h.length = 0; this.e = epoch; }
    if (h.length && h[h.length - 1]!.t === t) return;
    h.push({ t, v: read() }); if (h.length > 12) h.shift();
  }
  at(k: K, t: number): number {
    const h = this.h; let i = h.length - 1; if (i < 0) return 0;
    while (i > 0 && h[i]!.t > t) i--;
    const a = h[i]!, b = h[i + 1], x = a.v[k] ?? 0; if (!b || t <= a.t) return x;
    return x + ((b.v[k] ?? x) - x) * Math.min(1, (t - a.t) / (b.t - a.t));
  }
}

export interface Place { x: number; y: number; z: number; yaw: number }
type Axis = 'x' | 'y' | 'z';
const AXES: Axis[] = ['x', 'y', 'z'];
interface Slide extends Place {
  key: string; seen: number; e: number;
  raw: Record<Axis, number>; v: Record<Axis, number>; // last place on the way, and drawn speed
  o: Record<Axis, number>; w: Record<Axis, number>; oyaw: number; // difference at the start of the slide: place and speed
  u: number; d: number; fresh: boolean;
}
/**
 * An object that starts a new piece of its way can stand a little beside its drawn place. The difference
 * then goes to zero softly while the object keeps moving, without a jump of the place or of the speed.
 * `key` names the piece of the way.
 */
export class Slides {
  private m = new Map<string | number, Slide>();
  private n = 0;
  constructor(private far = 40) {}
  /** Call once for each picture. */
  begin() { this.n++; if (this.n % 600 === 0) for (const [k, s] of this.m) if (s.seen < this.n - 5) this.m.delete(k); }
  /** `pace` is the usual speed of the object in m/s. `most` is the longest slide in seconds of the twin. */
  put(id: string | number, key: string, p: Place, dt: number, speed: number, pace = 6, most = 2.6): Place {
    let s = this.m.get(id); const zero = () => ({ x: 0, y: 0, z: 0 });
    if (!s || s.e !== epoch || s.seen < this.n - 2) { s = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, key, seen: this.n, e: epoch, raw: { x: p.x, y: p.y, z: p.z }, v: zero(), o: zero(), w: zero(), oyaw: 0, u: 1, d: 1, fresh: false }; this.m.set(id, s); return s; }
    s.seen = this.n; if (dt <= 0) return s;
    if (s.key !== key) {
      s.key = key; for (const a of AXES) { s.o[a] = s[a] + s.v[a] * dt - p[a]; s.w[a] = 0; } s.oyaw = turn(p.yaw, s.yaw);
      const l = Math.hypot(s.o.x, s.o.z), v = Math.max(1, speed);
      s.u = 0; s.d = Math.min(Math.max(2.6, most / v), 0.5 + Math.max(Math.abs(s.oyaw) * 0.8, (l / pace) * 1.5) / v); s.fresh = true; if (l > this.far + 25 * pace * (v - 1)) s.u = 1;
    } else if (s.u < 1) {
      // The speed of the new piece is known one picture later.
      if (s.fresh) { s.fresh = false; for (const a of AXES) { const w = (s.v[a] - (p[a] - s.raw[a]) / dt) * s.d, m = 2.5 * Math.abs(s.o[a]); s.w[a] = Math.max(-m, Math.min(m, w)); } }
      s.u = Math.min(1, s.u + dt / s.d);
    }
    const k = soft(s.u), h = s.u < 1 ? s.u * (1 - s.u) ** 2 : 0;
    for (const a of AXES) { const q = p[a] + s.o[a] * k + s.w[a] * h; s.v[a] = (q - s[a]) / dt; s[a] = q; s.raw[a] = p[a]; }
    s.yaw = p.yaw + s.oyaw * k; return s;
  }
}

/** Gives each id a fixed number, so that an object keeps its place when others leave. */
export class Slots {
  private m = new Map<string | number, { n: number; seen: number }>(); private free: number[] = []; private top = 0; private n = 0;
  begin() { this.n++; }
  of(id: string | number): number { let q = this.m.get(id); if (!q) this.m.set(id, q = { n: this.free.length ? this.free.shift()! : this.top++, seen: 0 }); q.seen = this.n; return q.n; }
  end() { for (const [k, q] of this.m) if (q.seen !== this.n) { this.m.delete(k); this.free.push(q.n); } if (this.free.length > 1) this.free.sort((a, b) => a - b); }
}
