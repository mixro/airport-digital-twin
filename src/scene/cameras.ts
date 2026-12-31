import * as THREE from 'three';
import { GLIDE, LEVELS, RUNWAY, TOWER, type Level } from '@/seed/site';

export type View = 'overview' | 'follow' | 'tower' | 'approach' | 'walk' | 'inside' | 'xray' | 'under';
export const VIEWS: View[] = ['overview', 'follow', 'tower', 'approach', 'walk', 'inside', 'xray', 'under'];
export interface CamState { view: View; level: Level; tx: number; ty: number; tz: number; dist: number; yaw: number; pitch: number; look: number; tilt: number; fov: number; nm: number; end: '09' | '27'; wx: number; wy: number; wz: number }
export const START: CamState = { view: 'overview', level: 'L1', tx: 0, ty: 0, tz: 440, dist: 760, yaw: 0.42, pitch: 0.55, look: 0, tilt: -0.05, fov: 50, nm: 3, end: '09', wx: 0, wy: 6, wz: 664 };
/** Named viewpoints. */
export const VIEWPOINTS: Record<string, Partial<CamState>> = {
  site: { view: 'overview', tx: 0, ty: 0, tz: 260, dist: 2700, yaw: 0, pitch: 0.95 },
  apron: { view: 'overview', tx: -60, ty: 0, tz: 430, dist: 420, yaw: -0.5, pitch: 0.45 },
  runway: { view: 'overview', tx: -1650, ty: 0, tz: 0, dist: 420, yaw: -1.45, pitch: 0.28 },
  final: { view: 'overview', tx: -2600, ty: 0, tz: 0, dist: 1500, yaw: -0.9, pitch: 0.3 },
  checkin: { view: 'inside', level: 'L1', tx: 0, ty: 6, tz: 664, dist: 95, yaw: 0.35, pitch: 0.75 },
  security: { view: 'inside', level: 'L1', tx: 0, ty: 6, tz: 640, dist: 75, yaw: -0.4, pitch: 0.8 },
  baggage: { view: 'inside', level: 'B1', tx: 50, ty: -6, tz: 640, dist: 130, yaw: 0.3, pitch: 0.85 },
  energy: { view: 'overview', tx: 285, ty: 0, tz: 660, dist: 170, yaw: 0.5, pitch: 0.5 },
  fuel: { view: 'overview', tx: -930, ty: 0, tz: 480, dist: 190, yaw: 0.5, pitch: 0.4 },
  pond: { view: 'overview', tx: -1290, ty: 0, tz: 480, dist: 330, yaw: 0.7, pitch: 0.42 },
  fire: { view: 'overview', tx: 0, ty: 0, tz: -215, dist: 170, yaw: 0.4, pitch: 0.4 },
};
const ORBIT: View[] = ['overview', 'follow', 'inside', 'xray', 'under'];
const clamp = THREE.MathUtils.clamp;

/** One rig for all camera views, for mouse, keys and touch. */
export class CameraRig {
  s: CamState = { ...START };
  private goal: CamState = { ...START };
  readonly keys = new Set<string>();
  pad = { x: 0, y: 0 };
  /** Position of the followed object. */
  follow: THREE.Vector3 | null = null;
  private held = false;
  private off = new THREE.Vector3();
  readonly focus = new THREE.Vector3();
  private ptr = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private moved = 0;
  /** The camera now follows another object: it glides there. */
  refollow() { this.held = false; }
  onTap: (x: number, y: number) => void = () => {};
  onChange: () => void = () => {};

  get orbit() { return ORBIT.includes(this.goal.view); }
  set(p: Partial<CamState>, snap = false) {
    const v = this.goal.view;
    Object.assign(this.goal, p);
    if (p.view && p.view !== v) {
      if (p.view === 'tower') Object.assign(this.goal, { look: p.look ?? 0, tilt: p.tilt ?? -0.06, fov: p.fov ?? 55 });
      if (p.view === 'approach') Object.assign(this.goal, { look: 0, tilt: 0, fov: 40 });
      if (p.view === 'walk') Object.assign(this.goal, { look: p.look ?? 0, tilt: p.tilt ?? 0, fov: 65 });
      if ((p.view === 'inside' || p.view === 'under') && p.dist === undefined && this.goal.dist > 420) Object.assign(this.goal, { tx: 0, tz: 620, dist: p.view === 'under' ? 420 : 230, pitch: 0.8 });
      if (p.view === 'follow' && this.goal.dist > 160) Object.assign(this.goal, { dist: 110, pitch: 0.3 });
      if (ORBIT.includes(p.view) !== ORBIT.includes(v)) snap = true;
    }
    if (p.level || p.view === 'inside') this.goal.ty = LEVELS[this.goal.level];
    if (p.level) this.goal.wy = LEVELS[this.goal.level];
    if (this.goal.view === 'overview' && v !== 'overview' && p.ty === undefined) this.goal.ty = 0;
    if (snap) this.s = { ...this.goal };
    this.onChange();
  }
  get state(): CamState { return this.goal; }
  flyTo(x: number, y: number, z: number, size: number) { const v = this.goal.view; this.set({ ...(ORBIT.includes(v) && v !== 'follow' ? {} : { view: 'overview' as View }), tx: x, ty: y, tz: z, dist: clamp(size * 2.4, 22, 900), pitch: clamp(this.goal.pitch, 0.35, 1) }); }

  attach(el: HTMLElement): () => void {
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.ptr.size === 1) this.moved = 0; else { this.moved = 99; this.pinch = 0; } };
    const move = (e: PointerEvent) => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, h = el.clientHeight;
      if (this.ptr.size === 2) {
        const [a, b] = [...this.ptr.values()] as [{ x: number; y: number }, { x: number; y: number }];
        p.x = e.clientX; p.y = e.clientY;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoom(this.pinch / d);
        this.pinch = d;
        if (this.orbit) this.turn(dx / 2, dy / 2, h); else this.lookBy(dx / 2, dy / 2, h);
        return;
      }
      p.x = e.clientX; p.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
      if (!this.orbit) this.lookBy(dx, dy, h);
      else if (e.buttons & 2 || e.buttons & 4 || e.shiftKey || this.goal.view === 'follow') this.turn(dx, dy, h);
      else this.pan(dx, dy, h);
    };
    const up = (e: PointerEvent) => { if (this.ptr.delete(e.pointerId) && this.ptr.size === 0) { if (this.moved < 7 && e.type === 'pointerup' && e.button === 0) this.onTap(e.clientX, e.clientY); else this.onChange(); } };
    const wheel = (e: WheelEvent) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014)); this.onChange(); };
    const menu = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest?.('input,select,textarea,dialog')) return; this.keys.add(e.key.toLowerCase()); };
    const ku = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const blur = () => this.keys.clear();
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', menu);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', menu); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); };
  }
  private pan(dx: number, dy: number, h: number) {
    const g = this.goal, k = (2 * g.dist * Math.tan((g.fov * Math.PI) / 360)) / h, ky = k / Math.max(0.35, Math.sin(g.pitch)), c = Math.cos(g.yaw), s = Math.sin(g.yaw);
    g.tx = clamp(g.tx - dx * k * c - dy * ky * s, -4000, 4000); g.tz = clamp(g.tz + dx * k * s - dy * ky * c, -2500, 2500);
    this.s.tx = g.tx; this.s.tz = g.tz;
  }
  private turn(dx: number, dy: number, h: number) { const g = this.goal; g.yaw -= (dx / h) * 3.2; g.pitch = clamp(g.pitch + (dy / h) * 2.4, g.view === 'under' ? -0.5 : 0.06, 1.55); this.s.yaw = g.yaw; this.s.pitch = g.pitch; }
  private lookBy(dx: number, dy: number, h: number) { const g = this.goal, k = ((g.fov * Math.PI) / 180 / h) * 1.2; g.look += dx * k; g.tilt = clamp(g.tilt + dy * k, -1.4, 1.2); this.s.look = g.look; this.s.tilt = g.tilt; }
  zoom(f: number) { const g = this.goal; if (this.orbit) g.dist = clamp(g.dist * f, 8, 5200); else g.fov = clamp(g.fov * f, 5, 75); }

  update(dt: number, cam: THREE.PerspectiveCamera) {
    const g = this.goal, s = this.s, k = 1 - Math.exp(-dt * 7);
    const K = this.keys, on = (...n: string[]) => (n.some((x) => K.has(x)) ? 1 : 0);
    const mx = on('d', 'arrowright') - on('a', 'arrowleft') + this.pad.x, my = on('w', 'arrowup') - on('s', 'arrowdown') + this.pad.y;
    if (g.view === 'walk') {
      const v = (on('shift') ? 9 : 3.2) * (g.wy === 0 && Math.abs(g.wx) > 220 ? 2 : 1) * dt, c = Math.cos(g.look), n = Math.sin(g.look);
      if (mx || my) { g.wx = clamp(g.wx + (mx * c - my * n) * v, -2200, 2200); g.wz = clamp(g.wz + (-mx * n - my * c) * v, -300, 950); }
      if (g.wy !== 0 && !onFloor(g.wx, g.wz)) { g.wz = clamp(g.wz, 601, 681); g.wx = clamp(g.wx, -164, 164); }
    } else if (this.orbit && g.view !== 'follow' && (mx || my)) this.pan(-mx * dt * 420, my * dt * 420, 700);
    if (on('q')) { g.yaw -= dt; g.look += dt * 0.6; } if (on('e')) { g.yaw += dt; g.look -= dt * 0.6; }
    // The camera keeps an exact distance to the object. Only the way to a new object is soft. A soft follower would shake with every change of the picture rate.
    const fo = g.view === 'follow' ? this.follow : null;
    if (fo) {
      g.tx = fo.x; g.ty = fo.y + 3; g.tz = fo.z; if (!this.held) { this.held = true; this.off.set(s.tx - g.tx, s.ty - g.ty, s.tz - g.tz); }
      this.off.multiplyScalar(1 - k); s.tx = g.tx + this.off.x; s.ty = g.ty + this.off.y; s.tz = g.tz + this.off.z;
    } else this.held = false;
    for (const key of ['tx', 'ty', 'tz', 'dist', 'yaw', 'pitch', 'look', 'tilt', 'fov', 'nm', 'wx', 'wy', 'wz'] as const) if (!(fo && key[0] === 't' && key !== 'tilt')) s[key] += (g[key] - s[key]) * (key[0] === 'w' ? 1 : k);
    s.view = g.view; s.level = g.level; s.end = g.end;
    if (this.orbit) {
      const cp = Math.cos(s.pitch);
      cam.position.set(s.tx + Math.sin(s.yaw) * cp * s.dist, s.ty + Math.sin(s.pitch) * s.dist, s.tz + Math.cos(s.yaw) * cp * s.dist);
      if (g.view !== 'under') cam.position.y = Math.max(cam.position.y, g.view === 'inside' && s.level === 'B1' ? -4 : 1.6);
      this.focus.set(s.tx, s.ty, s.tz); cam.lookAt(this.focus);
      cam.fov = cam.aspect < 1 ? Math.min(70, 45 / cam.aspect ** 0.6) : 45; cam.near = clamp(s.dist * 0.02, 0.4, 12);
    } else {
      let yaw = s.look, tilt = s.tilt;
      if (g.view === 'tower') { cam.position.set(TOWER.x + 1, TOWER.eye + 1.4, TOWER.z - 4); cam.near = 6; }
      else if (g.view === 'approach') {
        const side = s.end === '09' ? -1 : 1, d = s.nm * 1852;
        cam.position.set(side * (RUNWAY.half + d), 15 + (d + 0) * Math.tan(GLIDE), 0); cam.near = 2;
        yaw += side < 0 ? -Math.PI / 2 : Math.PI / 2; tilt -= GLIDE;
      } else { cam.position.set(s.wx, s.wy + 1.7, s.wz); cam.near = 0.15; }
      cam.rotation.set(tilt, yaw, 0, 'YXZ'); cam.fov = s.fov;
      cam.getWorldDirection(this.focus).multiplyScalar(g.view === 'walk' ? 60 : 500).add(cam.position); this.focus.y = 0;
    }
    cam.far = 16000;
    cam.updateProjectionMatrix();
  }
}
const onFloor = (x: number, z: number) => (z >= 600 && z <= 682 && Math.abs(x) <= 165) || (z >= 335 && z <= 600 && Math.abs(x) <= 165 && Math.abs(x) >= 135);
