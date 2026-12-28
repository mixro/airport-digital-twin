import type { Ctx, Module } from '../context';
import { APPS, AREAS, areaOf, CORES, HOPS, HOSTS } from '@/seed/it';
import { REGISTRY } from '@/seed/registry';
import { STAND } from '@/seed/site';
import { GONE, OUT } from '../flights';
import type { TrafficState } from './traffic';
import { serverTooHot } from './hvac';

export interface Update { id: number; t: number; f: string; no: string; kind: 'gate' | 'time' | 'test'; to: string; pier: string; ev: number; hop: Record<string, number> }
export interface ItState {
  host: Record<string, { up: boolean; since: number; ev?: number | undefined }>; app: Record<string, { st: 'up' | 'move' | 'down'; host: string; t: number; ev?: number | undefined }>;
  sw: Record<string, { up: boolean; path: 0 | 1 | 2; t: number; ev?: number | undefined }>; seen: Record<string, [string, number]>; upd: Update[]; n: number; count: number[]; offset: number; manual: boolean; kw: number; radio: 0 | 1 | 2;
}
const st = (ctx: Ctx) => ctx.state.mods.it as ItState | undefined;
export const appUp = (ctx: Ctx, id: string) => { const s = st(ctx); return !s || s.app[id]!.st === 'up'; };
export const areaUp = (ctx: Ctx, id: string) => { const s = st(ctx); return !s || s.sw[id]!.up; };
export const appEvent = (ctx: Ctx, id: string) => st(ctx)?.app[id]?.ev;
export const areaEvent = (ctx: Ctx, id: string) => st(ctx)?.sw[id]?.ev;
const say = (ev: number | undefined) => (ev === undefined ? {} : { cause: ev });
const etd = (f: { std: number; tobt?: number | undefined }) => (f.tobt !== undefined && f.tobt > f.std + 600 ? f.tobt : f.std);

export const it: Module<ItState> = {
  id: 'it',
  init: () => ({ host: Object.fromEntries(HOSTS.map((h) => [h, { up: true, since: 0 }])), app: Object.fromEntries(APPS.map((a, i) => [a.id, { st: 'up', host: HOSTS[i % 2]!, t: 0 }])), sw: Object.fromEntries([...CORES, ...AREAS.map((a) => a.id)].map((k, i) => [k, { up: true, path: ((i % 2) + 1) as 1 | 2, t: 0 }])), seen: {}, upd: [], n: 1, count: [], offset: 0, manual: false, kw: 62, radio: 1 }),
  step(ctx, s) {
    const t = ctx.t, hot = serverTooHot(ctx), bad = (id: string, f: string) => !!ctx.fault(id, f) || !ctx.powered(id), why = (id: string) => ctx.faultEvent(id) ?? (ctx.powered(id) ? undefined : ctx.supplyEvent(id));
    // Servers switch themselves off when the room is too hot. They need three minutes to start again.
    for (const h of HOSTS) { const H = s.host[h]!, stop = bad(h, 'server_fail') || hot; if (stop && H.up) { H.up = false; H.ev = ctx.emit('it_server_off', h, undefined, say(why(h) ?? (hot ? ctx.state.alarms['HZ-SRV|HV_SERVER']?.ev : undefined))); } if (stop) H.since = t; else if (!H.up && t - H.since >= 180) { H.up = true; H.ev = ctx.emit('it_server_on', h, undefined, say(H.ev)); } ctx.alarm(h, 'IT_SERVER', !H.up, H.ev); }
    const disk = !bad('SAN-1', 'server_fail'); ctx.alarm('SAN-1', 'IT_SERVER', !disk, why('SAN-1'));
    // Network
    for (const c of CORES) { const x = s.sw[c]!, up = !bad(c, 'switch_fail'); if (up !== x.up) { x.up = up; x.t = t; x.ev = ctx.emit(up ? 'it_core_on' : 'it_core_off', c, undefined, say(why(c) ?? x.ev)); } ctx.alarm(c, 'IT_CORE', !up, x.ev); }
    let changed = false;
    for (const a of AREAS) {
      const x = s.sw[a.id]!, own = !bad(a.id, 'switch_fail'), ok = (p: 1 | 2) => s.sw[`SW-C${p}`]!.up && !(p === 1 && ctx.fault(a.id, 'fibre_cut')), path = !own ? 0 : x.path && ok(x.path) ? x.path : ok(1) ? 1 : ok(2) ? 2 : 0;
      if (path !== x.path) { const was = x.path; x.path = path; x.t = t; if (own && path && was) x.ev = ctx.emit('it_path', a.id, { n: path }, say(why(a.id) ?? s.sw[`SW-C${was}`]!.ev)); }
      const up = !!path && t - x.t >= (x.t ? 3 : 0); if (up !== x.up) { x.up = up; changed = true; if (up || t - x.t > 3 || !path) x.ev = ctx.emit(up ? 'it_area_on' : 'it_area_off', a.id, undefined, say(why(a.id) ?? x.ev ?? s.sw['SW-C1']!.ev)); }
      ctx.alarm(a.id, 'IT_AREA', !up && !path, x.ev); ctx.alarm(a.id, 'IT_PATH', up && [1, 2].some((p) => !ok(p as 1)), why(a.id) ?? CORES.map((c) => (s.sw[c]!.up ? undefined : s.sw[c]!.ev)).find((v) => v !== undefined));
    }
    // Readings behind a dead switch stay on the screen as old values.
    if (changed) { const dark: Record<string, true> = {}; for (const a of REGISTRY.assets.values()) { const k = a.system === 'it' ? undefined : areaOf(a); if (k && !s.sw[k]!.up) dark[a.id] = true; } ctx.state.dark = dark; }
    // Programs move to the other server in 45 seconds.
    const net = CORES.some((c) => s.sw[c]!.up);
    for (const a of APPS) {
      const A = s.app[a.id]!, sick = !!ctx.fault(a.id, 'program_fail'), can = disk && !sick && net, set = (x: 'up' | 'move' | 'down', type: string, ev: number | undefined) => { A.st = x; A.t = t; A.ev = ctx.emit(type, a.id, undefined, say(ev)); };
      if (A.st === 'up' && (!can || !s.host[A.host]!.up)) set(!can || !HOSTS.some((h) => s.host[h]!.up) ? 'down' : 'move', 'it_app_off', sick ? ctx.faultEvent(a.id) : !disk ? why('SAN-1') : !net ? s.sw['SW-C1']!.ev : s.host[A.host]!.ev);
      const free = HOSTS.find((h) => s.host[h]!.up); if (A.st === 'down' && can && free) { A.st = 'move'; A.t = t; } if (A.st === 'move' && (!can || !free)) A.st = 'down';
      if (A.st === 'move' && free && t - A.t >= 45) { A.host = free; set('up', 'it_app_on', A.ev); }
      ctx.alarm(a.id, 'IT_APP', A.st !== 'up', A.ev);
    }
    // Time, radio and small devices
    s.offset = bad('NTP-1', 'device_fail') ? s.offset + 0.0025 : Math.max(0, s.offset - 0.5); ctx.alarm('NTP-1', 'IT_TIME', s.offset > 2, why('NTP-1')); for (const d of ['WLC-1', 'TEL-1', 'NTP-1']) ctx.alarm(d, 'IT_DEVICE', bad(d, 'device_fail'), why(d));
    const r1 = !bad('RAD-1', 'device_fail'), r = r1 ? 1 : !bad('RAD-2', 'device_fail') ? 2 : 0; if (r !== s.radio) { s.radio = r; ctx.emit(r === 1 ? 'it_radio_main' : r ? 'it_radio_spare' : 'it_radio_none', r === 2 ? 'RAD-2' : 'RAD-1', undefined, say(why('RAD-1'))); } ctx.alarm('RAD-1', 'IT_RADIO', !r1, why('RAD-1')); ctx.alarm('RAD-2', 'IT_DEVICE', bad('RAD-2', 'device_fail'), why('RAD-2'));
    updates(ctx, s);
    if (t % 5) return;
    const on = (id: string, kw: number) => { const v = ctx.powered(id) ? kw : 0; ctx.use(id, v); return v; }; let kw = 0; const people = ctx.val('BLD-T.people');
    for (const h of HOSTS) { const n = APPS.filter((a) => s.app[a.id]!.st === 'up' && s.app[a.id]!.host === h).length, cpu = s.host[h]!.up ? 12 + n * 13 + people / 500 : 0; ctx.setPoint(`${h}.cpu`, cpu); ctx.setPoint(`${h}.inlet`, ctx.val('HZ-SRV.temp')); kw += on(h, s.host[h]!.up ? 11 + cpu * 0.07 : 0.4); }
    kw += on('SAN-1', disk ? 8 : 0); for (const c of CORES) kw += on(c, s.sw[c]!.up ? 2.4 : 0); kw += on('NTP-1', 0.2) + on('WLC-1', 3) + on('TEL-1', 1.6); s.kw = kw + 16; // losses of the UPS and light
    let sum = [0, 0]; for (const a of AREAS) { const x = s.sw[a.id]!, v = x.up ? (a.id === 'SW-T' ? 260 : 60) + people * (a.id === 'SW-T' ? 0.12 : 0.02) + ctx.range('it', 0, 12) : 0; if (x.path) sum[x.path - 1]! += v; ctx.setPoint(`${a.id}.traffic`, v); ctx.setPoint(`${a.id}.paths`, x.up ? 1 + (s.sw[`SW-C${3 - (x.path || 1)}`]!.up && !(ctx.fault(a.id, 'fibre_cut') && x.path === 2) ? 1 : 0) : 0); on(a.id, 0.6); }
    CORES.forEach((c, i) => { ctx.setPoint(`${c}.traffic`, sum[i]!); ctx.setPoint(`${c}.paths`, AREAS.filter((a) => s.sw[a.id]!.path === i + 1).length); }); sum = [0, 0];
    for (const a of APPS) { const A = s.app[a.id]!; ctx.setPoint(`${a.id}.answer`, A.st === 'up' ? 24 + people / 90 + ctx.range('it', 0, 6) : 0, A.st === 'up' ? 'good' : 'bad'); }
    while (s.count.length && s.count[0]! < t - 3600) s.count.shift(); ctx.setPoint('AODB-1.updates', s.count.length); ctx.setPoint('NTP-1.offset', s.offset); ctx.setPoint('WLC-1.users', bad('WLC-1', 'device_fail') || !s.sw['SW-T']!.up ? 0 : people * 0.62); const tr = ctx.mod<TrafficState>('traffic'); on('RAD-1', 1.4); on('RAD-2', 0.6); ctx.setPoint('RAD-1.airtime', r1 ? Math.min(95, Object.values(tr.flights).filter((f) => f.m).length * 5 + 4) : 0);
  },
  commands: {
    'it.test': (ctx, s) => { const f = Object.values(ctx.mod<TrafficState>('traffic').flights).filter((x) => !x.cargo && x.std > ctx.t + 1800).sort((a, b) => a.std - b.std)[0]; add(ctx, s, f?.id ?? '', 'test', '', f ? STAND.get(f.stand)!.pier ?? 'A' : 'A', ctx.cause); return { ok: true }; },
    'it.manual': (_c, s, c) => { s.manual = Boolean(c.args?.on); return { ok: true }; },
    'it.restart': (ctx, s, c) => { const id = c.target ?? '', A = s.app[id]; if (!A) return { ok: false, reason: 'not_found' }; ctx.endFault(id, 'program_fail'); A.st = 'move'; A.t = ctx.t; A.ev = ctx.emit('it_restart', id); return { ok: true }; },
  },
  view: (_c, s) => ({ host: s.host, app: s.app, sw: s.sw, upd: s.upd, manual: s.manual, radio: s.radio, offset: s.offset }),
};
function add(ctx: Ctx, s: ItState, f: string, kind: Update['kind'], to: string, pier: string, cause?: number) {
  s.count.push(ctx.t); const id = s.n++, no = ctx.mod<TrafficState>('traffic').flights[f]?.depNo ?? '–', ev = ctx.emit('it_update', 'AODB-1', { fl: no, kind }, say(cause)); s.upd.unshift({ id, t: ctx.t, f, no, kind, to, pier, ev, hop: {} }); if (s.upd.length > 8) s.upd.pop();
}
/** Looks for new gates and new times, and sends each change to every receiver. A receiver that cannot be reached gets it later. */
function updates(ctx: Ctx, s: ItState) {
  const t = ctx.t;
  if (t % 5 === 0) {
    const fl = ctx.mod<TrafficState>('traffic').flights; for (const id in s.seen) { const f = fl[id]; if (!f || GONE.includes(f.st) || OUT.includes(f.st)) delete s.seen[id]; }
    for (const f of Object.values(fl)) { if (f.cargo || GONE.includes(f.st) || OUT.includes(f.st) || f.std - t > 10_800) continue; const o = s.seen[f.id], e = etd(f); if (!o) { s.seen[f.id] = [f.stand, e]; continue; } const pier = STAND.get(f.stand)!.pier ?? 'A'; if (o[0] !== f.stand) { o[0] = f.stand; add(ctx, s, f.id, 'gate', f.stand, pier, f.ev); } else if (Math.abs(e - o[1]) >= 240) { o[1] = e; add(ctx, s, f.id, 'time', String(e), pier, f.ev); } }
  }
  for (const u of s.upd) for (const h of HOPS) {
    if (u.hop[h.k] !== undefined) continue; const from = h.k === 'aodb' ? u.t : u.hop.aodb; if (from === undefined || t - from < h.s) continue;
    const area = h.area === 'pier' ? `SW-P${u.pier}` : h.area; if ((h.app && s.app[h.app]!.st !== 'up') || (area && !s.sw[area]!.up) || (h.k !== 'aodb' && s.app['AODB-1']!.st !== 'up') || (h.k !== 'aodb' && (ctx.fault('LNK-AODB', 'link_down') > 0 || !ctx.powered('LNK-AODB')))) continue; u.hop[h.k] = t;
  }
}
