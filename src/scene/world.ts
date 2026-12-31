import * as THREE from 'three';
import { REGISTRY } from '@/seed/registry';
import type { AssetDef } from '@/engine/types';
import type { TwinSnapshot } from '@/twin/protocol';
import type { EnergyState } from '@/engine/systems/energy';
import type { WeatherState } from '@/engine/systems/weather';
import { STEP_AMPS, type AglState } from '@/engine/systems/agl';
import { CIRCUITS } from '@/seed/airfield';
import { LEVELS, ROOMS, RUNWAY, type Level } from '@/seed/site';
import { buildGround, type Ground } from './ground';
import { buildBuildings, buildingAt, type Buildings } from './buildings';
import { AirfieldLamps } from './lamps';
import type { LandsideState } from '@/engine/systems/landside';
import { LAND } from '@/seed/landside';
import { Extras } from './extras';
import { Sky } from './sky';
import { CameraRig, type View } from './cameras';
import { Batch, disposeTree } from './batch';
import { LAYERS } from './layers';
import { powerLights } from './flood';
import { cutAll, ease } from './smooth';

/** A moving object that a person can select, follow and label. */
export interface Item { id: string; label: string; x: number; y: number; z: number; yaw: number; size: [number, number, number]; tone?: 'ok' | 'warn' | 'crit'; indoor?: Level; minor?: boolean; quiet?: boolean }
/** `wind` moves smoke softly. `calm` is a clock for smoke and other decoration: it never runs faster than four times. */
export interface Frame { t: number; dt: number; snap: TwinSnapshot; cam: THREE.PerspectiveCamera; view: View; level: Level; day: number; show: Record<string, boolean>; detail: number; selected: string | null; focus: THREE.Vector3; inner: boolean; wind: { x: number; z: number }; calm: number }
/** One system's drawing in the 3D scene. */
export interface SceneLayer { group: THREE.Object3D; update(f: Frame): void; items?(): Item[]; overlay?: string }
export type Label = { id: string; text: string; x: number; y: number; z: number; tone: 'plain' | 'warn' | 'crit' | 'sel'; rank: number };
const LOW_PRIO = new Set(['airzone', 'seczone', 'lightzone', 'fence', 'taxiway', 'firezone', 'fuelfarm', 'hydrantpipe', 'firecrew', 'drainsump', 'terminal', 'pier', 'room', 'runway', 'energycentre', 'cargoterminal', 'hangar', 'firestation', 'waterplant', 'aflsub', 'carpark', 'pond', 'solar', 'gsepark', 'stand', 'remotestand', 'cargostand', 'tower', 'security', 'kiosks', 'passport', 'customs', 'bagsorter', 'bagstore']);
const NAMED = new Set(['terminal', 'pier', 'energycentre', 'cargoterminal', 'hangar', 'firestation', 'waterplant', 'aflsub', 'tower', 'carpark', 'pond', 'solar', 'gsepark', 'fueltank']);
const amps2light = (a: number) => { if (a < 2.4) return 0; const S = STEP_AMPS, L = [0, 0.02, 0.05, 0.12, 0.4, 1]; for (let i = 5; i > 0; i--) if (a >= S[i]! - 0.1) return L[i]!; return 0.01; };

export class World {
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly eye = new THREE.Vector3(); // place of the camera, for the sound
  readonly show: Record<string, boolean> = { status: true, labels: true };
  readonly layers: SceneLayer[];
  labels: Label[] = [];
  selected: string | null = null;
  path: string[] = [];
  quality: 'low' | 'medium' | 'high' = 'medium';
  private ground: Ground = buildGround();
  private build: Buildings = buildBuildings();
  private lamps = new AirfieldLamps();
  private extras = new Extras();
  readonly sky = new Sky();
  private outline: THREE.LineSegments;
  private pathLine: THREE.LineSegments;
  private zones: THREE.Mesh;
  private modeKey = '';
  private env?: THREE.WebGLRenderTarget;
  private envAt = -9;
  private last = performance.now();
  private labelAt = 0;
  private wetness = 0;
  private cuts = -1;
  private followed: string | null = null;
  private wind = { x: 0, z: 0 };
  private calm = 0;
  private assets = [...REGISTRY.assets.values()];

  constructor() {
    const s = this.scene;
    s.fog = this.sky.fog;
    s.add(this.sky.dome, this.sky.sun, this.sky.sun.target, this.sky.hemi, this.sky.rain, this.ground.group, this.build.group, this.lamps.points, this.extras.group);
    this.layers = LAYERS.map((f) => f());
    for (const l of this.layers) s.add(l.group);
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#5cd6f2', depthTest: false, transparent: true }));
    this.outline.renderOrder = 60; this.outline.visible = false; s.add(this.outline);
    this.pathLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffc94d', depthTest: false, transparent: true, vertexColors: false }));
    this.pathLine.renderOrder = 61; this.pathLine.frustumCulled = false; this.pathLine.visible = false; s.add(this.pathLine);
    // Restricted zones: runway strip and the airside border
    const z = new Batch().rect(-RUNWAY.half - 60, -140, RUNWAY.half + 60, 140, '#e5533f').rect(-405, 322, 435, 599, '#e8a62c').rect(615, 322, 880, 432, '#e8a62c');
    this.zones = new THREE.Mesh(z.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthTest: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.zones.position.y = 0.25; this.zones.visible = false; s.add(this.zones);
  }

  update(snap: TwinSnapshot, t: number, cuts: number, cam: THREE.PerspectiveCamera, gl: THREE.WebGLRenderer, height: number) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (cuts !== this.cuts) { this.cuts = cuts; cutAll(); }
    if (this.selected !== this.followed) { this.followed = this.selected; this.rig.refollow(); }
    let sel = this.item(this.selected);
    // Who follows a person inside a building sees that floor open, like in the inside view.
    const rig = this.rig.state, g = rig.view === 'follow' && sel?.indoor ? { ...rig, view: 'inside' as View, level: sel.indoor } : rig, w = snap.mods.weather as WeatherState, agl = snap.mods.agl as AglState;
    const indoor = g.view === 'inside' || g.view === 'xray' || g.view === 'under', sa = this.selected ? REGISTRY.assets.get(this.selected) : undefined, open = (g.view === 'overview' && !!sa && !LOW_PRIO.has(sa.kind) && !!buildingAt(sa.pos[0], sa.pos[2])) || (g.view === 'overview' && !!sel?.indoor), key = `${g.view}/${g.level}/${open}`;
    if (key !== this.modeKey) {
      this.modeKey = key;
      this.build.mode(g.view === 'inside' ? 'open' : g.view === 'xray' || g.view === 'under' || open ? 'xray' : g.view === 'walk' ? 'glass' : 'solid', g.level, g.view === 'tower');
      this.extras.front.visible = !indoor;
      this.ground.ghost(g.view === 'inside' && g.level === 'B1' ? 0.04 : g.view === 'under' ? 0.14 : g.view === 'xray' ? 0.4 : 1);
      this.lamps.points.visible = !(g.view === 'inside' && g.level === 'B1');
    }
    // The wind of the engine changes in small steps each second.
    { const a = (w.windDir * Math.PI) / 180, k = ease(dt, 0.8); this.wind.x += (-Math.sin(a) * w.windKt * 0.35 - this.wind.x) * k; this.wind.z += (Math.cos(a) * w.windKt * 0.35 - this.wind.z) * k; this.calm += dt * Math.min(4, snap.speed); }
    this.sky.update(t, w, indoor || (g.view === 'walk' && g.wy > 0), snap.speed === 0);
    if (g.view === 'walk' && g.wy !== 0 && g.wz > 335) { this.sky.hemi.color.set('#fff6e6'); this.sky.hemi.groundColor.set('#b3a58c'); this.sky.hemi.intensity = 1.5; }
    this.wetness += (Math.min(1, w.rain / 4) - this.wetness) * Math.min(1, dt * 0.6); this.ground.wet(this.wetness);
    const night = 1 - this.sky.day, dark = Math.max(night, THREE.MathUtils.clamp((w.cloud - 0.8) * 1.5, 0, 0.3));
    this.build.night(dark); { const en = snap.mods.energy as EnergyState | undefined; powerLights((b) => snap.supply[b]?.on !== false, en && ((z) => en.light[z]! / 100), this.sky.day); }
    this.extras.update({ dir: w.windDir, kt: w.windKt }, dark, ((snap.mods.landside as LandsideState | undefined)?.park ?? 600) / LAND.park, now / 1000);
    const lv: Record<string, { light: number; failed: number }> = {};
    for (const c of CIRCUITS) lv[c.id] = { light: amps2light(agl.c[c.id]?.amps ?? 0), failed: agl.c[c.id]?.failed ?? 0 };
    this.lamps.set(lv, w.vis, this.sky.day, height, agl.bars);
    this.zones.visible = !!this.show.zones;
    const frame: Frame = { t, dt, snap, cam, view: g.view, level: g.level, day: this.sky.day, show: this.show, detail: this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.6 : 0.3, selected: this.selected, focus: this.rig.focus, inner: indoor || open || (g.view === 'walk' && g.wz > 335), wind: this.wind, calm: this.calm };
    for (const l of this.layers) l.update(frame);
    // The camera moves after the objects. So it looks at the place of this picture and not of the last one.
    sel = this.item(this.selected); this.rig.follow = sel ? _v.set(sel.x, sel.y, sel.z) : null;
    this.rig.update(dt, cam); this.eye.copy(cam.position);
    // Shadows follow the place that the camera looks at.
    const span = this.rig.orbit ? THREE.MathUtils.clamp(this.rig.s.dist * 0.8, 60, 1400) : g.view === 'walk' ? 90 : 700, f = this.rig.focus, sc = this.sky.sun.shadow.camera, snapTo = (span * 2) / 32;
    const fx = Math.round(f.x / snapTo) * snapTo, fz = Math.round(f.z / snapTo) * snapTo, D = 2600;
    this.sky.sun.target.position.set(fx, 0, fz); const dir = this.sky.dir; this.sky.sun.position.set(fx + dir.x * D, Math.max(dir.y, 0.12) * D, fz + dir.z * D);
    if (sc.right !== span) { sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 100; sc.far = 5200; sc.updateProjectionMatrix(); }
    this.sky.sun.castShadow = this.quality !== 'low' && this.sky.day > 0.12 && w.cloud < 0.95;
    // Reflections of the sky, made again only when the light changes.
    const light = this.sky.day * 4 + w.cloud * 2 + (w.vis < 2000 ? 1 : 0);
    if (Math.abs(light - this.envAt) > 0.35) { this.envAt = light; const pm = new THREE.PMREMGenerator(gl), es = new THREE.Scene(); const d = new THREE.Mesh(this.sky.dome.geometry, this.sky.dome.material); d.frustumCulled = false; es.add(d); const rt = pm.fromScene(es, 0, 0.1, 200); this.scene.environment = rt.texture; this.env?.dispose(); this.env = rt; pm.dispose(); }
    this.scene.environmentIntensity = 0.35 + 0.25 * this.sky.day;
    this.drawSelection(sel);
    if (now - this.labelAt > 200) { this.labelAt = now; this.makeLabels(snap, cam); } else this.moveLabels();
  }

  items(): Item[] { return this.layers.flatMap((l) => l.items?.() ?? []); }
  item(id: string | null): Item | undefined { if (!id) return undefined; for (const l of this.layers) for (const i of l.items?.() ?? []) if (i.id === id) return i; return undefined; }
  private box(a: AssetDef): [number, number, number, number, number, number] { const s = a.size ?? [2, 2, 2]; return [a.pos[0], a.pos[1] + s[1] / 2, a.pos[2], s[0], s[1], s[2]]; }
  private drawSelection(sel?: Item) {
    const a = this.selected ? REGISTRY.assets.get(this.selected) : undefined;
    this.outline.visible = !!(a || sel) && this.rig.state.view !== 'follow';
    if (sel) { this.outline.position.set(sel.x, sel.y + sel.size[1] / 2, sel.z); this.outline.rotation.y = sel.yaw; this.outline.scale.set(...sel.size); }
    else if (a) { const [x, y, z, w, h, d] = this.box(a); this.outline.position.set(x, y, z); this.outline.rotation.y = 0; this.outline.scale.set(w * 1.02 + 0.2, h + 0.3, d * 1.02 + 0.2); }
  }
  /** Draws the chain of supply from asset to asset. */
  setPath(ids: string[]) {
    this.path = ids; this.pathLine.visible = ids.length > 1;
    const p: number[] = [];
    for (let i = 1; i < ids.length; i++) { const a = REGISTRY.assets.get(ids[i - 1]!)!, b = REGISTRY.assets.get(ids[i]!)!, y = Math.max(a.pos[1], b.pos[1]) + 2; p.push(a.pos[0], a.pos[1] + 1, a.pos[2], a.pos[0], y, b.pos[2], a.pos[0], y, b.pos[2], b.pos[0], y, b.pos[2], b.pos[0], y, b.pos[2], b.pos[0], b.pos[1] + 1, b.pos[2]); }
    this.pathLine.geometry.dispose(); this.pathLine.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }
  private visible(a: AssetDef): boolean {
    const g = this.rig.state, l = a.level ?? 'EXT';
    if (g.view === 'xray' || g.view === 'under') return true;
    if (l === 'EXT') return !(g.view === 'inside' && LOW_PRIO.has(a.kind) && a.system === 'core');
    if (l === 'UG') return false;
    return (g.view === 'inside' && g.level === l) || (g.view === 'walk' && g.wy === LEVELS[l as Level]) || (l === 'RF' && g.view !== 'inside');
  }
  pick(ray: THREE.Ray): string | null {
    let best: string | null = null, bd = Infinity;
    const test = (id: string, x: number, y: number, z: number, w: number, h: number, d: number, low: boolean, yaw = 0) => {
      let r = ray;
      if (yaw) { _r.copy(ray); _r.origin.sub(_p.set(x, y, z)).applyAxisAngle(UP, -yaw).add(_p); _r.direction.applyAxisAngle(UP, -yaw); r = _r; }
      const m = 0.3 + (low ? 0 : 0.004 * ray.origin.distanceTo(_p.set(x, y, z)));
      _b.min.set(x - w / 2 - m, y - h / 2 - m, z - d / 2 - m); _b.max.set(x + w / 2 + m, y + h / 2 + m, z + d / 2 + m);
      const hit = r.intersectBox(_b, _p);
      if (hit) { const q = hit.distanceTo(r.origin) + (low ? 1e5 + w * d : 0); if (q < bd) { bd = q; best = id; } }
    };
    for (const i of this.items()) test(i.id, i.x, i.y + i.size[1] / 2, i.z, i.size[0], i.size[1], i.size[2], false, i.yaw);
    for (const a of this.assets) if (this.visible(a)) test(a.id, ...this.box(a), LOW_PRIO.has(a.kind));
    return best;
  }
  /** Labels are chosen five times each second, but they go with their object in every picture. */
  private moveLabels() {
    const m = new Map(this.labels.map((l) => [l.id, l]));
    for (const s of this.layers) for (const i of s.items?.() ?? []) { const l = i.label ? m.get(i.id) : undefined; if (l?.text) { l.x = i.x; l.y = i.y + i.size[1] + 2; l.z = i.z; } }
  }
  private makeLabels(snap: TwinSnapshot, cam: THREE.PerspectiveCamera) {
    const out: Label[] = [], g = this.rig.state, c = cam.position, vis = (snap.mods.weather as WeatherState).vis * 1.2, room = g.view === 'inside' || (g.view === 'walk' && g.wz > 335 && g.wz < 682 && Math.abs(g.wx) < 165);
    const add = (id: string, text: string, x: number, y: number, z: number, tone: Label['tone'], rank: number) => out.push({ id, text, x, y, z, tone, rank });
    if (this.show.status) {
      const seen = new Set<string>();
      for (const al of snap.alarms) if (al.active && !seen.has(al.asset)) { const a = REGISTRY.assets.get(al.asset); if (!a) continue; seen.add(a.id); const b = this.box(a); add(a.id, '', b[0], a.pos[1] + b[4] + 2, b[2], al.prio === 1 ? 'crit' : 'warn', al.prio); }
    }
    if (this.show.labels) {
      for (const i of this.items()) { const d = c.distanceTo(_v.set(i.x, i.y, i.z)); if (d < vis && (!i.quiet || i.id === this.selected) && (i.tone === 'crit' || i.tone === 'warn' || (d < (i.minor ? 160 : 3000) && (!i.indoor || g.view !== 'overview')))) add(i.id, i.label, i.x, i.y + i.size[1] + 2, i.z, i.tone === 'crit' || i.tone === 'warn' ? i.tone : 'plain', 10 + d / 400 + (i.minor ? 10 : 0)); }
      if (room) { for (const r of ROOMS) if (r.level === g.level) add(r.id, '', (r.x0 + r.x1) / 2, LEVELS[r.level] + 3.5, (r.z0 + r.z1) / 2, 'plain', 12); }
      else for (const a of this.assets) if (NAMED.has(a.kind)) { const b = this.box(a), d = c.distanceTo(_v.set(b[0], b[4], b[2])); if (d < Math.min(vis, 2600) && (a.kind !== 'fueltank' || d < 350)) add(a.id, '', b[0], a.pos[1] + b[4] + 3, b[2], 'plain', 14 + d / 300); }
    }
    this.labels = out;
  }
  dispose() { disposeTree(this.scene); this.env?.dispose(); this.sky.sun.shadow.map?.dispose(); this.sky.sun.dispose(); }
}
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _b = new THREE.Box3(), _r = new THREE.Ray(), UP = new THREE.Vector3(0, 1, 0);
