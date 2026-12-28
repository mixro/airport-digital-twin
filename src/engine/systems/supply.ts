import type { Ctx, Module } from '../context';
import type { Command, CommandResult } from '../types';
import { REGISTRY } from '@/seed/registry';
import { BASE_KW, BOARDS, GENS, NODES, SWITCH, SWITCHES, UPSS } from '@/seed/power';
import { localHour } from '../time';
import { daylight, type WeatherState } from './weather';

/** A breaker or switch. Boards have their own breaker with the same name as the board. */
export interface Sw { c: boolean; ev: number; trip?: 'fault' | 'overload' | undefined; shed?: boolean | undefined; man?: boolean | undefined; fpi?: boolean | undefined }
export interface Gen { st: 'ready' | 'start' | 'run' | 'cool' | 'fail'; t: number; auto: boolean; fuel: number; hours: number; kw: number; ev: number; want?: boolean | undefined }
export interface Ups { soc: number; by: 'input' | 'battery' | 'bypass' | 'off'; kw: number }
interface Live { root: string; by: string; from: string }
export interface SupplyState {
  sw: Record<string, Sw>; live: Record<string, Live>; order: string[]; gen: Record<string, Gen>; ups: Record<string, Ups>; src: Record<string, { on: boolean; ev: number }>;
  gnd: Record<string, boolean>; auto: boolean; tm: Record<string, number>; kw: Record<string, number>; dip: number; dirty: boolean; next: number; solar: number; solarAt: number;
}
export type SupplyView = Pick<SupplyState, 'sw' | 'live' | 'gen' | 'ups' | 'gnd' | 'auto' | 'kw' | 'solar'> & { hz: number };

const FEED: { id: string; a: string; b: string; board?: boolean }[] = [...SWITCHES.map((s) => ({ id: s.id, a: s.a, b: s.b })), ...BOARDS.map((b) => ({ id: b.id, a: b.from, b: b.id, board: true }))];
const adj: Record<string, { sw: string; to: string }[]> = {};
for (const e of FEED) { (adj[e.a] ??= []).push({ sw: e.id, to: e.b }); (adj[e.b] ??= []).push({ sw: e.id, to: e.a }); }
export const touching = (node: string) => (adj[node] ?? []).map((x) => x.sw);
const KVA = new Map(NODES.filter((n) => n.kva).map((n) => [n.id, n.kva!])), GRID = ['GF-1', 'GF-2'];
const drawOf = new Map<string, { id: string; kw: number }[]>();
for (const a of REGISTRY.assets.values()) if (a.feed && a.kw && !UPSS.some((u) => u.id === a.id)) drawOf.set(a.feed, [...(drawOf.get(a.feed) ?? []), { id: a.id, kw: a.kw }]);
const isGrid = (r: string | undefined) => !!r && r.startsWith('GF');
const isGen = (r: string | undefined) => !!r && r.startsWith('GEN');

/** Opens or closes a switch and writes the event. */
function set(ctx: Ctx, s: SupplyState, id: string, c: boolean, why: string, cause?: number, x: Partial<Sw> = {}) {
  const w = s.sw[id]!; if (w.c === c && !x.trip) return;
  w.c = c; w.shed = x.shed; if (x.trip) w.trip = x.trip; if (x.man !== undefined) w.man = x.man; s.dirty = true;
  w.ev = ctx.emit(x.trip ? 'el_trip' : c ? 'el_close' : 'el_open', id, { why }, cause === undefined ? {} : { cause });
}
/** Has the condition been true for `sec` seconds? */
const held = (ctx: Ctx, s: SupplyState, key: string, on: boolean, sec: number): boolean => { if (!on) { delete s.tm[key]; return false; } s.tm[key] ??= ctx.t; return ctx.t - s.tm[key]! >= sec; };

/** Finds everything that a source reaches through closed switches. The grid comes first, then the generators. */
function solve(ctx: Ctx, s: SupplyState) {
  const old = s.live, live: Record<string, Live> = {}, order: string[] = [];
  for (const roots of [GRID.filter((g) => s.src[g]!.on), GENS.filter((g) => s.gen[g.id]!.st === 'run' || s.gen[g.id]!.st === 'cool').map((g) => g.id)]) {
    const queue: string[] = [];
    for (const r of roots) if (!live[r]) { live[r] = { root: r, by: '', from: '' }; order.push(r); queue.push(r); }
    while (queue.length) { const n = queue.shift()!; for (const e of adj[n] ?? []) if (s.sw[e.sw]!.c && !live[e.to]) { live[e.to] = { root: live[n]!.root, by: e.sw, from: n }; order.push(e.to); queue.push(e.to); } }
  }
  s.live = live; s.order = order; s.dirty = false;
  // Causes. A dead node names the switch that opened, or the node before it. A live node names the newest event on its way.
  const done = new Map<string, number>();
  const deadEv = (n: string): number => {
    const before = done.get(n); if (before !== undefined) return before;
    const o = old[n]; if (s.src[n]) return s.src[n]!.ev; if (s.gen[n]) return s.gen[n]!.ev; if (!o) return ctx.state.supply[n]?.ev ?? 1;
    const w = s.sw[o.by]!; const cause = !w.c ? w.ev : live[o.from] ? w.ev : deadEv(o.from), known = ctx.state.supply[n];
    let ev = cause; if (known?.on) { ev = report(ctx, n, false, 'none', cause); } done.set(n, ev); return ev;
  };
  for (const n of Object.keys(old)) if (!live[n] && !s.src[n]) deadEv(n);
  for (const n of order) {
    const L = live[n]!, src = isGrid(L.root) ? 'grid' : 'gen', k = ctx.state.supply[n];
    if (!k || (k.on && k.src === src)) continue;
    let ev = s.src[L.root]?.ev ?? s.gen[L.root]!.ev, q = n; while (live[q]?.by) { ev = Math.max(ev, s.sw[live[q]!.by]!.ev); q = live[q]!.from; }
    if (k.on) { k.src = src; k.ev = ev; } else report(ctx, n, true, src, ev);
  }
}
const TELL = new Set(['MV-A', 'MV-B', 'SS-T', 'SS-AF', 'SS-FU', 'SS-CG', 'LM-1', 'LM-2', ...BOARDS.map((b) => b.id), ...UPSS.map((u) => u.id)]);
function report(ctx: Ctx, id: string, on: boolean, src: 'grid' | 'gen' | 'ups' | 'none', cause: number): number {
  const k = ctx.state.supply[id]!; k.on = on; k.src = src; k.since = ctx.t;
  return (k.ev = TELL.has(id) ? ctx.emit(on ? 'board_on' : 'board_off', id, { src }, { cause }) : cause);
}
/** Protection: the nearest breaker before a short circuit opens. Fault indicators show which way the current took. */
function protect(ctx: Ctx, s: SupplyState) {
  for (const f of ctx.state.faults) {
    if (!f.active || (f.type !== 'cable_fault' && f.type !== 'trafo_fault') || !s.live[f.target]) continue;
    const seen: string[] = []; let n = f.target;
    while (s.live[n]?.by) { const w = s.live[n]!.by; seen.push(w); if (SWITCH.get(w)?.prot) { for (const x of seen) if (SWITCH.get(x)!.kind === 'ringswitch' || x.startsWith('Q-R')) s.sw[x]!.fpi = true; set(ctx, s, w, false, 'fault', f.ev, { trip: 'fault' }); break; } n = s.live[n]!.from; }
  }
}
const loadOf = (s: SupplyState, id: string) => s.kw[id] ?? 0;
const onGen = (s: SupplyState) => GENS.filter((g) => s.gen[g.id]!.st === 'run' && s.sw[`Q-G${g.id.slice(-1)}`]!.c);

function automation(ctx: Ctx, s: SupplyState) {
  const t = ctx.t, L = s.live, w = s.sw, up = [1, 2].map((i) => s.src[`GF-${i}`]!.on && w[`Q-F${i}`]!.c && isGrid(L[`TR-${i}`]?.root)), free = (id: string) => !w[id]!.trip && !w[id]!.man;
  const buses = [{ n: 'MV-A', m: 'Q-M1', g: 'Q-GA', up: up[0]!, o: up[1]! }, { n: 'MV-B', m: 'Q-M2', g: 'Q-GB', up: up[1]!, o: up[0]! }];
  const stuck = !!ctx.fault('Q-BC', 'coupler_stuck'), dead = buses.filter((b) => !L[b.n]), black = dead.length === 2;
  // Generators start as soon as one 11 kV bus is dead.
  const need = held(ctx, s, 'start', dead.length > 0, 1), idle = held(ctx, s, 'stop', !dead.length && !onGen(s).some(() => w['Q-GA']!.c || w['Q-GB']!.c), 60);
  GENS.forEach((g, i) => {
    const G = s.gen[g.id]!, q = `Q-G${i + 1}`;
    const go = G.want || (G.auto && s.auto && need);
    if (G.st === 'ready' && go) { G.st = 'start'; G.t = t; G.ev = ctx.emit('gen_start', g.id, undefined, { cause: G.want ? G.ev : ctx.state.supply[dead[0]?.n ?? 'MV-A']!.ev }); }
    if (G.st === 'start') {
      if (ctx.fault(g.id, 'gen_start_fail')) { if (t - G.t >= 12) { G.st = 'fail'; G.t = t; G.want = undefined; G.ev = ctx.emit('gen_fail', g.id, undefined, { cause: ctx.faultEvent(g.id, 'gen_start_fail') }); } }
      else if (t - G.t >= 9) { G.st = 'run'; G.t = t; G.ev = ctx.emit('gen_run', g.id, undefined, { cause: G.ev }); s.dirty = true; }
    }
    if (G.st === 'fail' && !ctx.fault(g.id, 'gen_start_fail')) { G.st = 'ready'; }
    // The first set feeds the dead generator bus. The others wait until they turn in step with it.
    if (G.st === 'run' && !w[q]!.c && free(q) && !G.want) { const first = !L['MV-G']; if (first ? !GENS.slice(0, i).some((x) => s.gen[x.id]!.st === 'run' && !w[`Q-G${x.id.slice(-1)}`]!.trip) : t - G.t >= 4 + i * 3) set(ctx, s, q, true, first ? 'first' : 'sync', G.ev); }
    if (G.st === 'run' && !G.want && (idle || (G.fuel <= 0))) { G.st = 'cool'; G.t = t; if (w[q]!.c) set(ctx, s, q, false, 'return', G.ev); G.ev = ctx.emit('gen_cool', g.id, undefined, { cause: G.ev }); }
    if (G.st === 'cool' && t - G.t >= 180) { G.st = 'ready'; G.t = t; G.ev = ctx.emit('gen_stop', g.id, undefined, { cause: G.ev }); s.dirty = true; }
  });
  if (!s.auto) return;
  // Main switchboard: undervoltage, coupler, generators, return to the grid.
  buses.forEach((b, i) => {
    if (held(ctx, s, `uv${i}`, !b.up && w[b.m]!.c, 1)) set(ctx, s, b.m, false, 'undervoltage', ctx.state.supply[`TR-${i + 1}`]!.ev);
    if (held(ctx, s, `bc${i}`, !L[b.n] && b.o && !w[b.m]!.c && !w['Q-BC']!.c && free('Q-BC') && !stuck, 3)) set(ctx, s, 'Q-BC', true, 'transfer', ctx.state.supply[b.n]!.ev);
    if (held(ctx, s, `gt${i}`, !!L['MV-G'] && isGen(L['MV-G'].root) && !L[b.n] && !w[b.m]!.c && !w[b.g]!.c && free(b.g) && (!b.o || stuck), 1)) set(ctx, s, b.g, true, 'gen', s.gen[L['MV-G']!.root]!.ev);
    // The grid must be stable before the airport trusts it again. Both supplies run in parallel for a few seconds, so nobody notices the change.
    if (held(ctx, s, `ret${i}`, b.up && !w[b.m]!.c && free(b.m), 90)) set(ctx, s, b.m, true, 'return', s.src[`GF-${i + 1}`]!.ev);
    if (held(ctx, s, `off${i}`, w[b.g]!.c && isGrid(L[b.n]?.root) && w[b.m]!.c, 8)) set(ctx, s, b.g, false, 'return', w[b.m]!.ev);
    if (held(ctx, s, `bcg${i}`, !b.up && b.o && w[b.g]!.c && !w['Q-BC']!.c && free('Q-BC') && !stuck && w[buses[1 - i]!.m]!.c && !w[buses[1 - i]!.g]!.c, 5)) set(ctx, s, 'Q-BC', true, 'transfer', w[buses[1 - i]!.m]!.ev);
    if (held(ctx, s, `gof${i}`, w[b.g]!.c && !w[b.m]!.c && w['Q-BC']!.c && isGrid(L[b.n]?.root), 5)) set(ctx, s, b.g, false, 'return', w['Q-BC']!.ev);
  });
  if (held(ctx, s, 'bco', w['Q-BC']!.c && !w['Q-BC']!.man && w['Q-M1']!.c && w['Q-M2']!.c, 5)) set(ctx, s, 'Q-BC', false, 'return', w['Q-M1']!.ev);
  // After a blackout every board opens, so that the generators start with a small load.
  if (held(ctx, s, 'shed', black, 1)) for (const b of BOARDS) if (w[b.id]!.c) set(ctx, s, b.id, false, 'shed', ctx.state.supply[b.id]!.ev, { shed: true });
  const cap = onGen(s).length * 2000, load = onGen(s).reduce((a, g) => a + s.gen[g.id]!.kw, 0);
  if (held(ctx, s, 'ovl', cap > 0 && load > cap * 1.05, 6)) { const b = BOARDS.filter((x) => w[x.id]!.c && isGen(L[x.id]?.root)).pop(); if (b) { set(ctx, s, b.id, false, 'overload', s.gen['GEN-1']!.ev, { shed: true }); delete s.tm.ovl; s.next = t + 30; } }
  if (t >= s.next) {
    const b = BOARDS.find((x) => w[x.id]!.shed && !w[x.id]!.man && L[x.from] && !(x.gridOnly && isGen(L[x.from]!.root))), root = b && L[b.from]!.root;
    if (b && root) {
      const est = Math.max(loadOf(s, b.id), BASE_KW[b.id]!(facts(ctx)) * 1.3), now = GENS.reduce((a, g) => a + s.gen[g.id]!.kw, 0);
      if (isGrid(root) || (b.cls !== 'normal' && now + est < cap * 0.95) || now + est < cap * 0.8) { set(ctx, s, b.id, true, isGrid(root) ? 'return' : 'step', L[b.from] ? ctx.state.supply[b.from]!.ev : undefined); s.next = t + (b.cls === 'short' ? 1 : isGrid(root) ? 4 : 3); if (isGen(root)) s.dip = Math.min(3, s.dip + est / 700); s.kw[b.id] = est; for (const g of onGen(s)) s.gen[g.id]!.kw += est / onGen(s).length; }
    }
  }
  // Low-voltage main boards of the terminal help each other.
  ([['LM-1', 'K-1', 'TX-T1', 'K-2'], ['LM-2', 'K-2', 'TX-T2', 'K-1']] as const).forEach(([n, k, tx, ok]) => {
    if (held(ctx, s, `lt${n}`, !L[n] && !!L[ok === 'K-1' ? 'LM-1' : 'LM-2'] && !L[tx] && !w['K-LC']!.c && free('K-LC') && !ctx.fault('K-LC', 'coupler_stuck'), 4)) { set(ctx, s, k, false, 'undervoltage', ctx.state.supply[tx]!.ev); set(ctx, s, 'K-LC', true, 'transfer', ctx.state.supply[tx]!.ev); }
    if (held(ctx, s, `lr${n}`, w['K-LC']!.c && !w['K-LC']!.man && !w[k]!.c && free(k) && !!L[tx] && L[tx]!.by !== k, 30)) { set(ctx, s, k, true, 'return', ctx.state.supply[tx]!.ev); set(ctx, s, 'K-LC', false, 'return', w[k]!.ev); }
  });
}
export const facts = (ctx: Ctx) => { const p = ctx.state.mods.pax as { acc?: unknown } | undefined; return { hour: localHour(ctx.t), temp: (ctx.state.mods.weather as WeatherState).temp, people: p ? ctx.val('BLD-T.people') : 0, dark: 1 - daylight(ctx.t) }; };

/** Adds the loads from the machines up to the sources. */
function flow(ctx: Ctx, s: SupplyState, dt: number) {
  const f = facts(ctx), kw: Record<string, number> = {}, drawn = (board: string) => (drawOf.get(board) ?? []).reduce((a, x) => a + (ctx.state.draw[x.id] ?? x.kw * 0.6), 0);
  for (const u of UPSS) {
    const U = s.ups[u.id]!; U.kw = ctx.state.supply[u.id]!.on ? drawn(u.id) : 0;
    const cap = (u.kw * 15) / 60 / (ctx.fault(u.id, 'battery_weak') ? 6 : 1);
    if (U.by === 'battery') U.soc = Math.max(0, U.soc - (100 * U.kw * dt) / 3600 / cap); else if (U.by !== 'off') U.soc = Math.min(100, U.soc + (100 * dt) / 3600 / 2);
    kw[u.id] = U.kw; ctx.setPoint(`${u.id}.kw`, U.kw); ctx.setPoint(`${u.id}.charge`, U.soc); ctx.setPoint(`${u.id}.left`, Math.min(240, U.kw > 0.5 ? (U.soc / 100) * cap / U.kw * 60 : 240));
  }
  for (const b of BOARDS) {
    let x = s.live[b.id] ? BASE_KW[b.id]!(f) + drawn(b.id) : 0;
    if (x) for (const u of UPSS) if (u.from === b.id && s.ups[u.id]!.by !== 'battery') x += s.ups[u.id]!.kw * 1.06 + (s.ups[u.id]!.soc < 99.5 ? u.kw * 0.12 : 0);
    kw[b.id] = x;
  }
  // The solar field feeds bus B. It must stop when the grid is away and waits five minutes after the return.
  const w = ctx.state.mods.weather as WeatherState, grid = isGrid(s.live['MV-B']?.root) && ctx.powered('SOL-1'); if (!grid) s.solarAt = ctx.t + 300;
  s.solar = ctx.t >= s.solarAt ? 1500 * daylight(ctx.t) * (1 - 0.8 * w.cloud) : 0; ctx.setPoint('SOL-1.kw', s.solar);
  for (let i = s.order.length - 1; i >= 0; i--) { const n = s.order[i]!, L = s.live[n]!; kw[n] = (kw[n] ?? 0) - (n === 'MV-B' ? s.solar : 0); if (L.from) kw[L.from] = (kw[L.from] ?? 0) + kw[n]! * (KVA.has(n) ? 1.01 : 1); }
  s.kw = kw;
  const sets = onGen(s), total = ['MV-A', 'MV-B'].reduce((a, n) => a + (isGen(s.live[n]?.root) ? Math.max(0, kw[n] ?? 0) : 0), 0);
  s.dip *= 0.35;
  GENS.forEach((g) => {
    const G = s.gen[g.id]!, on = sets.includes(g); G.kw = on ? total / sets.length : 0;
    if (G.st === 'run' || G.st === 'cool') { G.fuel = Math.max(0, G.fuel - ((40 + 0.24 * G.kw) * dt) / 3600 / 60); G.hours += dt / 3600; }
    const run = G.st === 'run' || G.st === 'cool', hz = run ? 50.5 - (G.kw / g.kw) * 0.8 - s.dip : G.st === 'start' ? Math.min(50, (ctx.t - G.t) * 5.5) : 0;
    ctx.setPoint(`${g.id}.kw`, G.kw); ctx.setPoint(`${g.id}.hz`, hz); ctx.setPoint(`${g.id}.rpm`, hz * 30); ctx.setPoint(`${g.id}.fuel`, G.fuel); ctx.setPoint(`${g.id}.hours`, G.hours);
    ctx.alarm(g.id, 'EL_GEN_FUEL', G.fuel < 20, G.ev);
  });
  for (const n of NODES) {
    const v = Math.max(0, kw[n.id] ?? 0), L = s.live[n.id]; ctx.setPoint(`${n.id}.kw`, v);
    if (n.kva) {
      const pct = (100 * v) / 0.93 / n.kva; ctx.setPoint(`${n.id}.loadpct`, pct); ctx.alarm(n.id, 'EL_OVERLOAD', pct > 105);
      if (held(ctx, s, `ol${n.id}`, pct > 115, 60) && s.auto) { const under = BOARDS.filter((b) => s.sw[b.id]!.c && b.cls === 'normal' && path(s, b.id).includes(n.id)).pop(); if (under) { set(ctx, s, under.id, false, 'overload', ctx.state.alarms[`${n.id}|EL_OVERLOAD`]?.ev, { shed: true }); s.next = ctx.t + 1800; delete s.tm[`ol${n.id}`]; } }
      if (held(ctx, s, `ot${n.id}`, pct > 140, 120) && L?.by) set(ctx, s, L.by, false, 'overload', ctx.state.alarms[`${n.id}|EL_OVERLOAD`]?.ev, { trip: 'overload' });
    }
    if (n.kind === 'mvboard') { const g = isGen(L?.root); ctx.setPoint(`${n.id}.kv`, L ? 11.1 - (v / 10000) * 0.35 - (g ? s.dip * 0.15 : 0) : 0); ctx.setPoint(`${n.id}.hz`, L ? (g ? ctx.val(`${L.root}.hz`) : 50 + ctx.range('grid', -0.02, 0.02)) : 0); }
  }
  for (const b of BOARDS) ctx.setPoint(`${b.id}.kw`, kw[b.id] ?? 0);
}
export const path = (s: Pick<SupplyState, 'live'>, id: string): string[] => { const out = [id]; let n = id; while (s.live[n]?.from) { n = s.live[n]!.from; out.push(n); } return out; };

const no = (reason: string): CommandResult => ({ ok: false, reason });
export const supply: Module<SupplyState> = {
  id: 'supply',
  init(ctx) {
    const s: SupplyState = {
      sw: Object.fromEntries(FEED.map((e) => [e.id, { c: e.board ? true : SWITCH.get(e.id)!.closed, ev: 1 }])), live: {}, order: [], src: { 'GF-1': { on: true, ev: 1 }, 'GF-2': { on: true, ev: 1 } }, gnd: {}, auto: true, tm: {}, kw: {}, dip: 0, dirty: true, next: 0, solar: 0, solarAt: 0,
      gen: Object.fromEntries(GENS.map((g, i) => [g.id, { st: 'ready', t: ctx.t, auto: true, fuel: 92 - i * 3, hours: 310 + i * 42, kw: 0, ev: 1 }])), ups: Object.fromEntries(UPSS.map((u) => [u.id, { soc: 100, by: 'input', kw: 0 }])),
    };
    for (const n of [...NODES, ...BOARDS, ...UPSS]) ctx.state.supply[n.id] = { on: true, src: 'grid', ev: 1, since: ctx.t };
    for (const g of GENS) ctx.state.supply[g.id] = { on: true, src: 'gen', ev: 1, since: ctx.t };
    solve(ctx, s); for (const n of ['MV-G']) ctx.state.supply[n] = { on: false, src: 'none', ev: 1, since: ctx.t };
    return s;
  },
  step(ctx, s) {
    for (const g of GRID) { const S = s.src[g]!, on = !ctx.fault(g, 'grid_loss'); if (on !== S.on) { S.on = on; S.ev = ctx.emit(on ? 'grid_back' : 'grid_lost', g, undefined, { cause: ctx.faultEvent(g, 'grid_loss') ?? S.ev }); s.dirty = true; } ctx.alarm(g, 'EL_GRID', !on, S.ev); }
    for (const b of BOARDS) { const w = s.sw[b.id]!, bad = !!ctx.fault(b.id, 'board_trip'); if (bad && w.trip !== 'fault') { w.c = false; w.trip = 'fault'; w.shed = undefined; w.ev = ctx.faultEvent(b.id, 'board_trip')!; s.dirty = true; } else if (!bad && w.trip === 'fault') { w.trip = undefined; set(ctx, s, b.id, true, 'repaired', w.ev); } }
    automation(ctx, s);
    if (s.dirty) solve(ctx, s);
    for (let i = 0; i < 3; i++) { protect(ctx, s); if (!s.dirty) break; solve(ctx, s); }
    for (const u of UPSS) {
      const U = s.ups[u.id]!, k = ctx.state.supply[u.id]!, input = !!s.live[u.from], bad = ctx.fault(u.id, 'ups_fail'), by = bad ? (input ? 'bypass' : 'off') : input ? 'input' : U.soc > 0.01 ? 'battery' : 'off';
      if (by !== U.by) { U.by = by; const cause = bad ? ctx.faultEvent(u.id, 'ups_fail')! : ctx.state.supply[u.from]!.ev, on = by !== 'off'; if (on !== k.on) report(ctx, u.id, on, by === 'battery' ? 'ups' : ctx.state.supply[u.from]!.src, cause); else { k.src = by === 'battery' ? 'ups' : ctx.state.supply[u.from]!.src; k.ev = ctx.emit(by === 'battery' ? 'ups_battery' : by === 'bypass' ? 'ups_bypass' : 'ups_input', u.id, undefined, { cause }); } }
      ctx.alarm(u.id, 'EL_BATTERY', by === 'battery', k.ev); ctx.alarm(u.id, 'EL_BATTERY_LOW', by === 'battery' && U.soc < 30, k.ev); ctx.alarm(u.id, 'EL_UPS_FAULT', !!bad, ctx.faultEvent(u.id, 'ups_fail')); ctx.alarm(u.id, 'EL_BOARD_DEAD', !k.on, k.ev);
    }
    for (const b of BOARDS) { const k = ctx.state.supply[b.id]!; ctx.alarm(b.id, 'EL_BOARD_DEAD', !k.on, k.ev); }
    for (const x of SWITCHES) if (x.prot) ctx.alarm(x.id, 'EL_TRIP', !!s.sw[x.id]!.trip, s.sw[x.id]!.ev);
    for (const g of GENS) { const G = s.gen[g.id]!; ctx.alarm(g.id, 'EL_GEN_FAIL', G.st === 'fail', G.ev); ctx.alarm(g.id, 'EL_GEN_RUN', G.st === 'run' && G.kw > 10, G.ev); }
  },
  slow: (ctx, s, dt) => flow(ctx, s, dt),
  commands: {
    'el.switch': (ctx, s, c) => {
      const id = c.target ?? '', w = s.sw[id], e = FEED.find((x) => x.id === id), on = Boolean(c.args?.on); if (!w || !e) return no('not_found'); if (w.c === on) return no('no_change');
      if (on) {
        if (w.trip) return no('reset_prot'); if (s.gnd[e.a] || s.gnd[e.b]) return no('grounded');
        const A = s.live[e.a], B = s.live[e.b], c3 = (a: string, b: string, k: string) => (id === k && s.sw[a]!.c && s.sw[b]!.c) || (id === a && s.sw[b]!.c && s.sw[k]!.c) || (id === b && s.sw[a]!.c && s.sw[k]!.c);
        if (c3('Q-M1', 'Q-M2', 'Q-BC') || c3('K-1', 'K-2', 'K-LC')) return no('interlock');
        if (A && B && A.root !== B.root) return no(isGen(A.root) !== isGen(B.root) || id.startsWith('Q-G') ? 'not_synced' : 'interlock');
        if (id === 'Q-BC' || id === 'K-LC') if (ctx.fault(id, 'coupler_stuck')) return no('stuck');
      }
      set(ctx, s, id, on, 'person', ctx.cause, { man: true }); return { ok: true };
    },
    'el.reset': (_c, s, c) => { const w = s.sw[c.target ?? '']; if (!w) return no('not_found'); if (!w.trip) return no('no_change'); w.trip = undefined; for (const x of SWITCHES) s.sw[x.id]!.fpi = undefined; return { ok: true }; },
    'el.ground': (ctx, s, c) => {
      const id = c.target ?? ''; if (!adj[id] || !NODES.some((n) => n.id === id)) return no('not_found'); const on = Boolean(c.args?.on);
      if (on) { if (s.live[id]) return no('still_live'); if (adj[id]!.some((x) => s.sw[x.sw]!.c)) return no('open_first'); s.gnd[id] = true; } else delete s.gnd[id];
      ctx.emit(on ? 'el_ground' : 'el_unground', id); return { ok: true };
    },
    'el.auto': (_c, s, c) => { s.auto = Boolean(c.args?.on); if (s.auto) for (const w of Object.values(s.sw)) w.man = undefined; return { ok: true }; },
    'gen.start': (ctx, s, c) => gen(ctx, s, c, true), 'gen.stop': (ctx, s, c) => gen(ctx, s, c, false),
    'gen.auto': (_c, s, c) => { const G = s.gen[c.target ?? '']; if (!G) return no('not_found'); G.auto = Boolean(c.args?.on); return { ok: true }; },
  },
  view: (_c, s) => ({ sw: s.sw, live: s.live, gen: s.gen, ups: s.ups, gnd: s.gnd, auto: s.auto, kw: s.kw, solar: s.solar }),
};
/** A test run by hand: the set turns without load. */
function gen(ctx: Ctx, s: SupplyState, c: Command, on: boolean): CommandResult {
  const G = s.gen[c.target ?? '']; if (!G) return no('not_found');
  if (on) { if (G.st !== 'ready') return no('no_change'); G.want = true; G.ev = ctx.cause ?? G.ev; return { ok: true }; }
  if (G.st !== 'run') return no('no_change'); if (s.sw[`Q-G${c.target!.slice(-1)}`]!.c) return no('carries_load'); G.want = undefined; G.st = 'cool'; G.t = ctx.t; G.ev = ctx.emit('gen_cool', c.target); return { ok: true };
}
