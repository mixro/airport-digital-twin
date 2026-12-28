import type { Ctx, Module } from '../context';
import { CIRCUITS } from '@/seed/airfield';
import { NAV } from '@/seed/navaids';
import type { AglState } from './agl';
import type { SupplyState } from './supply';
import type { WeatherState } from './weather';

/** Transmitter pair: `tx` is on the air (0 = switched off by the monitor), `ready` means that the other one can take over. */
export interface NavUnit { tx: 0 | 1 | 2; ready: boolean; ok: boolean; dev: number; sig: number; bad: number; ev: number }
/** One condition of a landing category. `for` is the lowest category that needs it. */
export interface Need { k: string; for: 1 | 2; ok: boolean; asset: string; ev?: number | undefined }
export interface NavState { u: Record<string, NavUnit>; cat: Record<'09' | '27', number>; ev: Record<'09' | '27', number>; need: Record<'09' | '27', Need[]>; rvr: number[] }
const MAX = { '09': 2, '27': 1 } as const;

/** Is a circuit able to give its light? In good daylight the lamps may be off. */
function lamp(a: AglState, id: string): boolean { const c = a.c[id]!; return c.able && c.failed < 0.05 && (a.autoStep === 0 || (c.step > 0 && c.amps > 2.4)); }
function lampEv(ctx: Ctx, a: AglState, id: string) { return ctx.faultEvent(`CCR-${id}`) ?? (ctx.powered(`CCR-${id}`) ? ctx.state.ctl[`CCR-${id}.step`]?.by ?? a.c[id]!.ev : ctx.supplyEvent(`CCR-${id}`)); }

function needs(ctx: Ctx, s: NavState, rw: '09' | '27'): Need[] {
  const a = ctx.mod<AglState>('agl'), out: Need[] = [], sup = ctx.mod<SupplyState>('supply');
  const add = (k: string, lvl: 1 | 2, ok: boolean, asset: string, ev?: number) => { if (lvl <= MAX[rw]) out.push({ k, for: lvl, ok, asset, ev: ok ? undefined : ev }); };
  for (const g of ['LOC', 'GP']) { const id = `${g}-${rw}`, u = s.u[id]!; add(g === 'LOC' ? 'loc' : 'gp', 1, u.ok, id, u.ev); add(g === 'LOC' ? 'loc2' : 'gp2', 2, u.ok && u.ready, id, u.ev); }
  const group = (k: string, lvl: 1 | 2, groups: string[], all: boolean) => { const l = CIRCUITS.filter((c) => groups.includes(c.group)), bad = l.filter((c) => !lamp(a, c.id)); add(k, lvl, all ? !bad.length : bad.length < l.length, `CCR-${(bad[0] ?? l[0]!).id}`, bad[0] && lampEv(ctx, a, bad[0].id)); };
  group('approach', 1, rw === '09' ? ['appinner'] : ['app27'], false); group('edge', 1, ['edge'], false); group('threshold', 1, ['threshold'], false);
  group('approach2', 2, ['appinner', 'appouter'], true); group('edge2', 2, ['edge', 'threshold'], true); group('centre', 2, ['centre'], true); group('touchdown', 2, ['touchdown'], true); group('stopbar', 2, ['stopbar'], true);
  add('rvr1', 1, s.u['RVR-1']!.ok || s.u['RVR-2']!.ok || s.u['RVR-3']!.ok, 'RVR-1', s.u['RVR-1']!.ev); add('rvr2', 2, s.u['RVR-1']!.ok && s.u['RVR-2']!.ok, s.u['RVR-1']!.ok ? 'RVR-2' : 'RVR-1', (s.u['RVR-1']!.ok ? s.u['RVR-2']! : s.u['RVR-1']!).ev);
  add('radar', 2, s.u['SMR-1']!.ok, 'SMR-1', s.u['SMR-1']!.ev);
  const ups = sup.ups['UPS-AF']!; add('backup', 2, ups.by === 'input', 'UPS-AF', ctx.state.supply['UPS-AF']!.ev);
  return out;
}
export const navaids: Module<NavState> = {
  id: 'navaids',
  init: () => ({ u: Object.fromEntries(NAV.map((n) => [n.id, { tx: 1, ready: true, ok: true, dev: 0, sig: 100, bad: 0, ev: 0 }])), cat: { '09': 2, '27': 1 }, ev: { '09': 0, '27': 0 }, need: { '09': [], '27': [] }, rvr: [0, 0, 0] }),
  step(ctx, s) {
    const t = ctx.t, w = ctx.mod<WeatherState>('weather');
    for (const n of NAV) {
      const u = s.u[n.id]!, on = ctx.powered(n.id), was = u.ok;
      if (n.pair) {
        const lost = !!ctx.fault(n.id, 'tx_fail'), drift = !!ctx.fault(n.id, 'signal_drift');
        // Transmitter 1 fails: the monitor puts transmitter 2 on the air in about a second. A wrong signal comes from the antenna, so changing does not help and the monitor switches off.
        if (lost && u.tx === 1) { u.tx = 2; u.ready = false; u.ev = ctx.emit('nav_change', n.id, { tx: 2 }, { cause: ctx.faultEvent(n.id, 'tx_fail') }); }
        if (!lost && u.tx === 2 && !drift) { u.tx = 1; u.ready = true; u.ev = ctx.emit('nav_change', n.id, { tx: 1 }, { cause: u.ev }); }
        u.dev = drift && u.tx ? u.dev + (18 - u.dev) * 0.3 : u.dev * 0.8 + ctx.range('nav', -0.35, 0.35);
        u.bad = Math.abs(u.dev) > 10 && u.tx ? u.bad + 1 : 0;
        if (u.bad >= 2) { u.tx = 0; u.ready = false; u.bad = 0; u.ev = ctx.emit('nav_off', n.id, { reason: 'monitor' }, { cause: ctx.faultEvent(n.id, 'signal_drift'), kind: 'safety' }); }
        if (!u.tx && !drift) { u.tx = lost ? 2 : 1; u.ready = !lost; u.dev = 0; u.ev = ctx.emit('nav_on', n.id, undefined, { cause: u.ev }); }
        if (u.tx === 0) u.dev = 0;
        u.ok = on && u.tx > 0;
      } else u.ok = on && !ctx.fault(n.id, 'nav_fail');
      if (was !== u.ok) u.ev = ctx.emit(u.ok ? 'nav_on' : 'nav_off', n.id, u.ok ? undefined : { reason: on ? 'fault' : 'nopower' }, { cause: on ? ctx.faultEvent(n.id) ?? u.ev : ctx.supplyEvent(n.id) });
      u.sig = u.ok ? 100 : Math.max(0, u.sig - 50);
      ctx.alarm(n.id, 'NV_OFF', !u.ok, u.ev); if (n.pair) ctx.alarm(n.id, 'NV_CHANGE', u.ok && !u.ready, u.ev);
    }
    for (const rw of ['09', '27'] as const) {
      const need = (s.need[rw] = needs(ctx, s, rw)), cat = need.some((x) => x.for === 1 && !x.ok) ? 0 : need.some((x) => !x.ok) ? Math.min(1, MAX[rw]) : MAX[rw];
      if (cat !== s.cat[rw]) {
        const first = need.filter((x) => !x.ok).sort((a, b) => a.for - b.for)[0];
        s.ev[rw] = ctx.emit('cat_change', 'RWY-1', { rw, cat: ['none', 'one', 'two'][cat]!, ...(first ? { why: first.k } : {}) }, { cause: first?.ev ?? s.ev[rw], kind: 'safety' }); s.cat[rw] = cat;
      }
    }
    ctx.alarm('LOC-09', 'NV_CAT', s.cat['09'] < 2 && w.vis < 800, s.ev['09']);
    if (t % 5 === 0) {
      for (const n of NAV) { const u = s.u[n.id]!; if (n.kind === 'rvr') { const i = Number(n.id.slice(-1)) - 1, v = Math.min(2000, w.vis * (1 + 0.12 * Math.sin(t / 300 + i * 2.1))); s.rvr[i] = v; ctx.setPoint(`${n.id}.range`, u.ok ? v : 0, u.ok ? 'good' : 'bad'); } else { ctx.setPoint(`${n.id}.signal`, u.sig); if (n.pair) { ctx.setPoint(`${n.id}.deviation`, u.dev); ctx.setPoint(`${n.id}.tx`, u.tx); } } }
    }
  },
  view: (_c, s) => s,
};
