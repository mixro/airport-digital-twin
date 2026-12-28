import type { Module } from '../context';
import { CHARGER_KW, CHARGERS, GRID_CO2, JET_CO2, LIGHTS, NORMAL_MW, PRICE, USERS, type User } from '@/seed/energy';
import { REGISTRY } from '@/seed/registry';
import { localHour } from '../time';
import { daylight, type WeatherState } from './weather';
import type { SupplyState } from './supply';
import type { TrafficState } from './traffic';

export interface EnergyState { light: Record<string, number>; lux: number; stuck?: number; em: number; test?: number; tested?: { t: number; ok: boolean }; need: number; mode: 'smart' | 'now' | 'off'; use: Record<User, number>; mw: number; solar: number; kwh: number; day: number; cost: number; co2: number; hours: number[]; peak: number; apu: { n: number; kg: number; gpu: number; now: number } }
const GROUP: Partial<Record<string, User>> = { hvac: 'cooling', baggage: 'baggage', agl: 'airfield', navaids: 'airfield', weather: 'airfield', stands: 'stands', it: 'it', water: 'water', lifts: 'lifts', pax: 'terminal', fuel: 'fuel', fire: 'terminal', security: 'terminal' };
const groupOf = new Map<string, User>(); for (const a of REGISTRY.assets.values()) if (a.kw !== undefined && a.feed) { const g = a.kind === 'vehiclecharger' ? 'charging' : a.system === 'energy' ? (a.kind === 'lightzone' ? 'light' : 'other') : GROUP[a.system]; if (g) groupOf.set(a.id, g); }

/** Lighting, vehicle charging and the energy account of the whole airport. */
export const energy: Module<EnergyState> = {
  id: 'energy',
  init: (ctx) => ({ light: Object.fromEntries(LIGHTS.map((z) => [z.id, 60])), lux: 0, em: 100, need: 220, mode: 'smart', use: Object.fromEntries(USERS.map((u) => [u, 0])) as Record<User, number>, mw: 0, solar: 0, kwh: 0, day: Math.floor((ctx.t + 10800) / 86400), cost: 0, co2: 0, hours: [], peak: 0, apu: { n: 0, kg: 0, gpu: 0, now: 0 } }),
  slow(ctx, s, dt) {
    const t = ctx.t, h = localHour(t), w = ctx.mod<WeatherState>('weather'), real = 95_000 * daylight(t) ** 1.6 * (1 - 0.85 * w.cloud) + 2; if (ctx.fault('LUX-1', 'lux_stuck')) s.stuck ??= s.lux; else delete s.stuck; s.lux = s.stuck ?? real;
    const sun = Math.min(1, s.lux / 22_000), people = { 'LZ-CHK': 'HZ-CHK', 'LZ-AIR': 'HZ-AIR', 'LZ-ARR': 'HZ-ARR', 'LZ-PA': 'HZ-PA', 'LZ-PB': 'HZ-PB' } as Record<string, string>, hv = ctx.state.mods.hvac as { z: Record<string, { people: number }> } | undefined;
    for (const z of LIGHTS) {
      const on = ctx.powered(z.id), bad = ctx.fault(z.id, 'lights_off'), full = hv?.z[people[z.id] ?? '']?.people ?? 200, open = z.clock === 'office' ? (h > 6.5 && h < 19 ? 1 : 0.25) : z.clock === 'open' ? (full < 90 && (h > 23.5 || h < 4) ? 0.55 : 1) : 1;
      const auto = z.clock === 'night' ? (s.lux < 60 ? 100 : 0) : Math.max(z.min, 100 * open * (1 - z.day * sun)), want = ctx.output(`${z.id}.level`, Math.round(auto)), back = z.back && ctx.powered(z.back) && !on ? 22 : 0, got = bad ? 0 : on ? want : back;
      s.light[z.id]! += (got - s.light[z.id]!) * (on && !bad ? 0.35 : 1); if (Math.abs(got - s.light[z.id]!) < 0.4) s.light[z.id] = got; ctx.use(z.id, on && !bad ? (z.kw * s.light[z.id]!) / 100 : 0); ctx.setPoint(`${z.id}.light`, s.light[z.id]!); ctx.alarm(z.id, 'EN_LAMPS', !!bad, ctx.faultEvent(z.id));
    }
    ctx.setPoint('LUX-1.lux', s.lux); ctx.alarm('LUX-1', 'EN_SENSOR', s.stuck !== undefined && Math.abs(real - s.lux) > 8000, ctx.faultEvent('LUX-1'));
    // Emergency lights work from a battery for about one hour. A test shows if the battery is still good.
    const weak = !!ctx.fault('EML-1', 'emergency_battery'), dead = !ctx.powered('EML-1') || (s.test !== undefined && t < s.test); s.em = Math.min(100, Math.max(0, s.em + (dead ? -(100 / (weak ? 6 : 65) / 60) * dt : 0.012 * dt))); if (s.test !== undefined && t >= s.test) { s.tested = { t, ok: s.em > 60 }; delete s.test; ctx.emit('en_tested', 'EML-1', { pct: Math.round(s.em) }, ctx.faultEvent('EML-1') === undefined ? {} : { cause: ctx.faultEvent('EML-1')! }); } ctx.setPoint('EML-1.charge', s.em); ctx.alarm('EML-1', 'EN_EMERGENCY', s.em < 55, ctx.faultEvent('EML-1') ?? ctx.supplyEvent('EML-1'));
    // Vehicle charging: the smart plan waits for cheap power or for the sun.
    const tr = ctx.mod<TrafficState>('traffic'), moves = Object.values(tr.flights).filter((f) => f.st === 'onstand').length, sup = ctx.mod<SupplyState>('supply'), cheap = PRICE(h) < 0.1 || sup.solar > 700, go = s.mode === 'now' || (s.mode === 'smart' && (cheap || s.need > 1900)), kw = ctx.powered('EVC-1') && go ? Math.min(CHARGERS * CHARGER_KW, s.need * 2) : 0;
    s.need = Math.min(2600, Math.max(0, s.need + ((moves * 9 - kw * 0.92) * dt) / 3600)); ctx.use('EVC-1', kw); ctx.setPoint('EVC-1.kw', kw); ctx.setPoint('EVC-1.charge', 100 - (s.need / 2600) * 100);
    // Energy account
    const use = Object.fromEntries(USERS.map((u) => [u, 0])) as Record<User, number>; let known = 0; for (const [id, g] of groupOf) if (ctx.powered(id)) { const v = ctx.state.draw[id] ?? REGISTRY.assets.get(id)!.kw! * 0.6; use[g] += v; known += v; }
    const boards = sup.kw, bus = Math.max(0, boards['MV-A'] ?? 0) + (boards['MV-B'] ?? 0) + sup.solar; use.other = Math.max(0, bus - known); for (const u of USERS) s.use[u] += (use[u] - s.use[u]) * 0.3;
    const d = Math.floor((t + 10800) / 86400); if (d !== s.day) { s.day = d; s.kwh = 0; s.cost = 0; s.co2 = 0; s.hours = []; s.peak = 0; s.apu.kg = 0; s.apu.gpu = 0; }
    s.mw = bus / 1000; s.solar = sup.solar; const net = Math.max(0, bus - sup.solar), i = Math.floor(h); s.kwh += (bus * dt) / 3600; s.cost += (net * dt * PRICE(h)) / 3600; s.co2 += (net * dt * GRID_CO2) / 3.6e6; s.peak = Math.max(s.peak, s.mw); while (s.hours.length < i) s.hours.push(-1); const f = (h % 1) * 720; s.hours[i] = s.hours[i] === undefined || s.hours[i]! < 0 ? s.mw : s.hours[i]! + (s.mw - s.hours[i]!) / Math.max(1, f);
    // Ground power compared with the auxiliary power unit
    let n = 0, kg = 0; for (const x of Object.values(tr.flights)) if (x.st === 'onstand' && x.tasks && x.tasks.find((q) => q.k === 'gpu')?.st !== 2) { n++; kg += 110; } s.apu.n = n; s.apu.now = use.stands; s.apu.kg += (kg * dt) / 3600; s.apu.gpu += (use.stands * dt) / 3600;
    const usual = NORMAL_MW[i]! + (NORMAL_MW[(i + 1) % 24]! - NORMAL_MW[i]!) * (h % 1); ctx.setPoint('EMS-1.mw', s.mw); ctx.setPoint('EMS-1.price', net * PRICE(h)); ctx.setPoint('EMS-1.carbon', (net * GRID_CO2) / 1000 + kg * JET_CO2); ctx.setPoint('EMS-1.today', s.kwh / 1000); ctx.setPoint('EMS-1.normal', (100 * s.mw) / usual); ctx.alarm('EMS-1', 'EN_PEAK', s.mw > usual * 1.25, w.ev);
  },
  commands: {
    'energy.charge': (_c, s, c) => { const m = String(c.args?.mode ?? ''); if (!['smart', 'now', 'off'].includes(m)) return { ok: false, reason: 'not_found' }; s.mode = m as 'smart'; return { ok: true }; },
    'light.test': (ctx, s) => { if (s.test !== undefined) return { ok: false, reason: 'already' }; if (s.em < 90) return { ok: false, reason: 'battery_low' }; s.test = ctx.t + 180; return { ok: true }; },
    'light.reset': (ctx, _s, c) => { const z = c.target ?? ''; if (!ctx.fault(z, 'lights_off')) return { ok: false, reason: 'no_change' }; ctx.endFault(z, 'lights_off'); return { ok: true }; },
  },
  view: (_c, s) => s,
};
