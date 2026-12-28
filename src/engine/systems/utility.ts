import type { Ctx, Module } from '../context';
import type { FireState } from './fire';
import type { HvacState } from './hvac';
import type { TrafficState } from './traffic';
import type { WeatherState } from './weather';
import { BLOWERS, BOOSTERS, SEWAGE, WATER } from '@/seed/utility';
import { localHour } from '../time';

export interface UtilityState {
  tank: number; fill: boolean; inq: number; today: number; day: number; bar: number; use: Record<'toilets' | 'cooling' | 'kitchen' | 'aircraft' | 'leak' | 'fire', number>; cool: number;
  pumps: Record<string, { on: boolean; man?: boolean }>; hot: number;
  sump: number; insew: number; spill: number; o2: number; qual: number; basin: number; treated: number; reuse: number; irr: number; irrMan?: boolean; toPond: number;
  aws: number; bins: [number, number]; pick: [number, number];
  sum: { in: number; used: number; sewage: number; treated: number; irrigated: number; pond: number }; ev?: number;
}
const no = (reason: string) => ({ ok: false, reason });
/** Is there enough pressure for toilets and kitchens? */
export const waterOk = (ctx: Ctx) => ((ctx.state.mods.utility as UtilityState | undefined)?.bar ?? 4) > 1.2;

/** Drinking water, hot water, sewage, treatment, reuse and solid waste. All volumes in m³, flows in m³/h. */
export const utility: Module<UtilityState> = {
  id: 'utility',
  init: () => ({ tank: 1040, fill: false, inq: 0, today: 0, day: 0, bar: 4.5, use: { toilets: 0, cooling: 0, kitchen: 0, aircraft: 0, leak: 0, fire: 0 }, cool: 1, pumps: Object.fromEntries([...BOOSTERS, ...SEWAGE, ...BLOWERS].map((id) => [id, { on: false }])), hot: 60, sump: 14, insew: 0, spill: 0, o2: 2.2, qual: 96, basin: 540, treated: 0, reuse: 250, irr: 0, toPond: 0, aws: 30, bins: [35, 25], pick: [0, 0], sum: { in: 0, used: 0, sewage: 0, treated: 0, irrigated: 0, pond: 0 } }),
  slow(ctx, s, dt) {
    const h = dt / 3600, hour = localHour(ctx.t), people = ctx.val('BLD-T.people') + 700, w = ctx.mod<WeatherState>('weather'), fire = ctx.state.mods.fire as FireState | undefined, hv = ctx.state.mods.hvac as HvacState | undefined, tr = ctx.mod<TrafficState>('traffic');
    if (Math.floor(ctx.t / 86400) !== s.day) { s.day = Math.floor(ctx.t / 86400); s.today = 0; }
    const ok = (id: string) => !ctx.fault(id, 'water_pump') && ctx.powered(id), stay = (id: string, auto: boolean) => { const p = s.pumps[id]!; p.on = ok(id) && (p.man ?? auto); return p.on; };
    // Users
    const parked = Object.values(tr.flights).filter((f) => f.st === 'onstand' && f.tasks?.some((x) => (x.k === 'toilet' || x.k === 'clean') && x.st === 1)).length, meal = hour > 5 && hour < 22 ? 1 : 0.25, leak = ctx.fault('WT-1', 'pipe_leak') || ctx.fault('WT-2', 'pipe_leak');
    const want = { toilets: people * 0.0085, cooling: hv ? hv.make * 3.6 + (hv.basin < 99 ? 14 : 0) : 0, kitchen: people * 0.0035 * meal, aircraft: parked * 2.2, leak: leak ? 12 + 34 * leak : 0, fire: fire && fire.tank < 99.5 ? 25 : 0 };
    // Treated water serves the cooling towers first. The city water helps when it is short.
    const grey = Math.min(want.cooling, s.reuse > 60 && s.qual > 80 ? 30 : 0), total = want.toilets + want.cooling - grey + want.kitchen + want.aircraft + want.leak + want.fire;
    let q = 0; BOOSTERS.forEach((id, i) => { const p = s.pumps[id]!; if (stay(id, (i === 0 || total > WATER.booster * (p.on ? 0.75 : 0.92) * i || (s.bar < 3.2 && !BOOSTERS.slice(0, i).some((k) => ok(k)))) && s.tank > 8)) q += WATER.booster; ctx.use(id, p.on ? 9 + 13 * Math.min(1, total / Math.max(1, q)) : 0); ctx.alarm(id, 'WS_PUMP', !!ctx.fault(id, 'water_pump'), ctx.faultEvent(id)); });
    const n = q / WATER.booster, goal = n ? Math.max(0, 4.6 - Math.max(0, total / q - 0.95) * 6) : 0; s.bar += (goal - s.bar) * 0.12;
    const got = Math.min(1, s.bar / 2.5) * (n ? 1 : s.bar > 0.3 ? 0.5 : 0); for (const k of Object.keys(want) as (keyof typeof want)[]) s.use[k] = (k === 'cooling' ? (want.cooling - grey) * got + grey : want[k] * got); s.cool = want.cooling > 0.01 ? s.use.cooling / want.cooling : 1;
    const drawn = Object.values(s.use).reduce((x, y) => x + y, 0) - grey, out = Math.min(drawn, s.tank / h);
    // City water fills the tanks between two levels.
    const lost = !!ctx.fault('WIN-1', 'city_water'), f = s.tank / (2 * WATER.tank); if (f < 0.8) s.fill = true; else if (f > 0.96) s.fill = false; s.inq = lost ? 0 : s.fill ? Math.min(190, out + 60) : 0;
    s.tank = Math.min(2 * WATER.tank, s.tank + (s.inq - out) * h); s.today += s.inq * h; s.sum.in += s.inq * h; s.sum.used += out * h;
    s.ev = ctx.faultEvent('WIN-1') ?? BOOSTERS.map((id) => ctx.faultEvent(id)).find((x) => x !== undefined) ?? ctx.supplyEvent('P-W1');
    // Hot water stays above 55 °C, so that no bacteria grow.
    const heat = ok('HWT-1') && !ctx.fault('HWT-1', 'heater_fail') && s.hot < 61 ? 90 : 0; s.hot += ((heat - (want.kitchen * got * 0.2 * 1.163 + 0.12) * (s.hot - 24)) * h) / (WATER.hot * 1.163); ctx.use('HWT-1', heat);
    // Sewage
    s.insew = (s.use.toilets + s.use.kitchen) * 0.92; const lvl = s.sump / WATER.sump; let sq = 0; SEWAGE.forEach((id, i) => { const p = s.pumps[id]!, on = stay(id, p.on ? lvl > 0.12 + i * 0.1 : lvl > 0.45 + i * 0.25 || (lvl > 0.5 && i === 1 && !s.pumps['P-S1']!.on)); if (on) sq += WATER.sewage; ctx.use(id, on ? 16 : 0); ctx.alarm(id, 'WS_PUMP', !!ctx.fault(id, 'water_pump'), ctx.faultEvent(id)); }); const mv = Math.min(sq, s.sump / h);
    s.sump += (s.insew - mv) * h; if (s.sump > WATER.sump) { s.spill += s.sump - WATER.sump; s.sump = WATER.sump; } s.sum.sewage += s.insew * h;
    // Treatment: bacteria need air. Without air the water stays dirty and may not be used again.
    const plant = ctx.powered('WWT-1'); let air = 0; BLOWERS.forEach((id, i) => { const on = stay(id, i === 0 || !ok('BL-1') || s.o2 < 1.2); if (on) air += 1; ctx.use(id, on ? 24 : 0); ctx.alarm(id, 'WS_PUMP', !!ctx.fault(id, 'water_pump'), ctx.faultEvent(id)); }); s.o2 += ((air ? 1.9 + air * 0.5 : 0) - s.o2) * 0.012; s.qual += ((s.o2 > 1 ? 97 : 42) - s.qual) * 0.0028;
    s.basin += mv * h; s.treated = plant ? Math.min(WATER.reactor, Math.max(0, s.basin - 520) * 1.5) : 0; const dump = s.aws > 90 ? 10 : 0; s.aws = Math.min(100, Math.max(0, s.aws + (parked * 0.9 - (dump || s.aws > 25 ? 8 : 0)) * h)); s.basin = Math.min(WATER.basin, s.basin - s.treated * h); s.sum.treated += s.treated * h;
    const good = s.qual > 80; s.reuse += (good ? s.treated : 0) * h - Math.min(s.reuse, grey * h);
    const dry = w.rain < 0.5, night = hour >= 22 || hour < 4, irr = ok('IRR-1') && (s.irrMan ?? (night && dry && s.reuse > 120)) && s.reuse > 20; s.irr = irr ? 38 : 0; s.reuse -= s.irr * h; s.sum.irrigated += s.irr * h; ctx.use('IRR-1', irr ? 13 : 0); ctx.alarm('IRR-1', 'WS_PUMP', !!ctx.fault('IRR-1', 'water_pump'), ctx.faultEvent('IRR-1'));
    const over = Math.max(0, s.reuse - WATER.reuse) + (good ? 0 : s.treated * h); s.reuse = Math.min(WATER.reuse, s.reuse); s.toPond = over / h; s.sum.pond += over; ctx.use('WWT-1', plant ? 9 : 0);
    // Solid waste: about 0.2 kg from each passenger in the terminal and 0.8 kg from each seat of an aircraft.
    s.bins[0] += (people * 0.0045 * h * 100) / 60; s.bins[1] += (parked * 1.7 * h * 100) / 22;
    ([0, 1] as const).forEach((i) => { const id = `SWC-${i + 1}`, jam = ctx.fault(id, 'compactor_jam'); if (jam) s.bins[i] += (s.bins[i] > 0 ? 9 : 0) * h; if (s.bins[i] > 88 && !s.pick[i]) s.pick[i] = ctx.t + 1500; if (s.pick[i] && ctx.t >= s.pick[i]) { if (!jam) { s.bins[i] = 4; ctx.emit('ws_collect', id); } s.pick[i] = 0; } s.bins[i] = Math.min(100, s.bins[i]); ctx.use(id, !jam && ctx.powered(id) && ctx.t % 600 < 60 ? 9 : 0); ctx.alarm(id, 'WS_WASTE', !!jam || s.bins[i] > 97, ctx.faultEvent(id)); ctx.setPoint(`${id}.level`, s.bins[i]); });
    ctx.alarm('WIN-1', 'WS_INTAKE', lost, ctx.faultEvent('WIN-1')); ctx.alarm('WT-1', 'WS_LOW', f < 0.4, s.ev); ctx.alarm('P-W1', 'WS_PRESSURE', s.bar < 2, s.ev); ctx.alarm('WT-1', 'WS_LEAK', !!leak && s.use.leak > 4, ctx.faultEvent('WT-1') ?? ctx.faultEvent('WT-2')); ctx.alarm('HWT-1', 'WS_HOT', s.hot < 52, ctx.faultEvent('HWT-1') ?? ctx.supplyEvent('HWT-1')); ctx.alarm('SPS-1', 'WS_SEWAGE', s.sump > WATER.sump * 0.92, ctx.faultEvent('P-S1') ?? ctx.faultEvent('P-S2') ?? ctx.supplyEvent('P-S1')); ctx.alarm('WWT-1', 'WS_QUALITY', !good, ctx.faultEvent('BL-1') ?? ctx.faultEvent('BL-2') ?? ctx.supplyEvent('BL-1'));
    const P = (k: string, v: number) => ctx.setPoint(k, v); P('WIN-1.flow', s.inq); P('WIN-1.today', s.today); P('WT-1.level', f * 100); P('WT-2.level', f * 100); P('P-W1.bar', s.bar); P('P-W1.demand', drawn); P('HWT-1.temp', s.hot); P('HWT-1.level', n ? 95 : 70); P('SPS-1.level', (s.sump / WATER.sump) * 100); P('SPS-1.inflow', s.insew); P('WWT-1.oxygen', s.o2); P('WWT-1.quality', s.qual); P('WWT-1.flow', s.treated); P('RWT-1.level', (s.reuse / WATER.reuse) * 100); P('IRR-1.flow', s.irr); P('AWS-1.level', s.aws); ctx.use('AWS-1', parked ? 9 : 0);
  },
  commands: {
    'water.pump': (_c, s, c) => { const p = s.pumps[c.target ?? '']; if (!p) return no('not_found'); if (c.args?.auto) delete p.man; else p.man = Boolean(c.args?.on); return { ok: true }; },
    'water.irrigate': (_c, s, c) => { if (c.args?.auto) delete s.irrMan; else s.irrMan = Boolean(c.args?.on); return { ok: true }; },
    'waste.collect': (ctx, s, c) => { const i = c.target === 'SWC-1' ? 0 : c.target === 'SWC-2' ? 1 : -1; if (i < 0) return no('not_found'); if (s.pick[i as 0]) return no('already'); s.pick[i as 0] = ctx.t + 600; return { ok: true }; },
  },
  view: (_c, s) => s,
};
