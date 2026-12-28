import type { Ctx, Module } from '../context';
import { AIR_ZONES, AIRZONE, AHU_ZONE, CHILLERS, CRACS, PLANT, type AirZone } from '@/seed/hvac';
import { localHour } from '../time';
import { daylight, type WeatherState } from './weather';
import type { FireState } from './fire';

export interface Chiller { st: 'off' | 'start' | 'run' | 'stop' | 'trip'; t: number; ramp: number; q: number; kw: number; hours: number; ev?: number; man?: boolean }
export interface AirState { t: number; mass: number; co2: number; sat: number; read: number; valve: number; fan: number; damper: number; fresh: number; q: number; gain: number; i: number; people: number; smoke?: boolean; kp: number; ti: number; past: number[] }
export interface HvacState {
  ch: Record<string, Chiller>; ret: number; sup: number; flow: number; cw: number; cop: number; basin: number; make: number; // make-up water in l/s
  z: Record<string, AirState>; srv: { t: number; dx: boolean; ev?: number }; aoc: number; tm: { up: number; down: number }; night: boolean; ev?: number;
  sum: { coil: number; ch: number; comp: number; tower: number }; // kWh since the start
}
const CP = 4.186, AIR = 1.21, KP = 4, TI = 60;
/** Water in the air in g/kg, and the temperature that evaporation can reach. */
export const moisture = (t: number, rh: number) => (622 * 6.112 * Math.exp((17.62 * t) / (243.12 + t)) * (rh / 100)) / 1013;
export const wetBulb = (t: number, rh: number) => t - (1 - rh / 100) * (4.5 + t * 0.19);
const crowd = (ctx: Ctx, z: AirZone): number => {
  const v = (n: string) => ctx.val(n), h = localHour(ctx.t); let gates = 0; if (z.id !== 'HZ-BAG' && z.id !== 'HZ-OFF') for (const p of ['A', 'B']) { if (z.id === 'HZ-AIR' || z.id === `HZ-P${p}`) for (let i = 1; i <= 7; i++) gates += v(`GATE-${p}${i}.waiting`); }
  return z.id === 'HZ-CHK' ? v('BLD-T.landside') + 90 : z.id === 'HZ-AIR' ? Math.max(0, v('BLD-T.airside') - gates) + 160 : z.id === 'HZ-ARR' ? v('BLD-T.arrivals') + 90 : z.id === 'HZ-OFF' ? (h > 7 && h < 18 ? 420 : 90) : z.id === 'HZ-BAG' ? 45 : gates + 45;
};
/** Is the ventilation of this fire zone stopped? The fire panel asks for this proof. */
export const airStopped = (ctx: Ctx, fz: string) => { const s = ctx.state.mods.hvac as HvacState | undefined, z = AIR_ZONES.find((q) => q.fire.includes(fz)); return { ok: !s || !z || s.z[z.id]!.fan < 5, asset: z?.ahu ?? fz }; };
export const serverTooHot = (ctx: Ctx) => ((ctx.state.mods.hvac as HvacState | undefined)?.srv.t ?? 22) > 42;

function plant(ctx: Ctx, s: HvacState, w: WeatherState, coil: number, dt: number) {
  const t = ctx.t, dead = !ctx.powered('CH-1'), off = !!ctx.fault('CHP-1', 'plant_trip') || !ctx.powered('CHP-1'), sp = ctx.setpoint('CHP-1.chw', 7), can = (id: string) => { const n = id.slice(-1), c = s.ch[id]!; return !ctx.fault(id, 'chiller_trip') && !ctx.fault(`CHWP-${n}`, 'hvac_pump') && !ctx.fault(`CWP-${n}`, 'hvac_pump') && c.man !== false; };
  const on = CHILLERS.filter((id) => ['start', 'run'].includes(s.ch[id]!.st)), run = CHILLERS.filter((id) => s.ch[id]!.st === 'run');
  // How many chillers? One more when the water gets warm or the running ones are full. One less when the others can carry the load.
  const share = on.length ? coil / (on.length * PLANT.kw) : 9, want = on.length;
  s.tm.up = coil > 60 && (share > 0.93 || s.sup > sp + 1.4) ? s.tm.up + dt : 0; s.tm.down = want > 1 && coil < (want - 1) * PLANT.kw * 0.78 && s.sup < sp + 0.8 ? s.tm.down + dt : 0;
  let n = want; if (!want && (coil > 60 || s.sup > sp + 3)) n = 1; else if (s.tm.up > 180 && run.length === on.length) { n = want + 1; s.tm.up = 0; } else if (s.tm.down > 600) { n = want - 1; s.tm.down = 0; }
  n = Math.min(5, Math.max(0, Math.round(ctx.output('CHP-1.stage', n))));
  const order = [...CHILLERS].sort((a, b) => Number(s.ch[b]!.man ?? 0) - Number(s.ch[a]!.man ?? 0) || s.ch[a]!.hours - s.ch[b]!.hours);
  let have = on.length;
  for (const id of CHILLERS) {
    const c = s.ch[id]!, m = id.slice(-1), why = ctx.faultEvent(id, 'chiller_trip') ?? ctx.faultEvent(`CHWP-${m}`) ?? ctx.faultEvent(`CWP-${m}`) ?? ctx.faultEvent('CHP-1'), hot = c.st === 'run' && s.cw > 39;
    if ((off || dead || !can(id) || hot) && (c.st === 'start' || c.st === 'run')) { const trip = !!ctx.fault(id, 'chiller_trip') || hot; c.st = trip ? 'trip' : 'off'; c.t = t; c.ramp = 0; have--; c.ev = ctx.emit(trip ? 'hv_trip' : 'hv_stop', id, undefined, { cause: dead ? ctx.supplyEvent('CH-1') : hot ? s.ev : why }); }
    if (c.st === 'trip' && !ctx.fault(id, 'chiller_trip') && t - c.t > 300 && s.cw < 36) { c.st = 'off'; c.t = t; }
    if (c.st === 'start' && t - c.t >= 75) { c.st = 'run'; c.t = t; c.ev = ctx.emit('hv_run', id, undefined, c.ev === undefined ? {} : { cause: c.ev }); }
    if (c.st === 'stop' && t - c.t >= 60) { c.st = 'off'; c.t = t; }
  }
  if (!off && !dead) {
    for (const id of order) { const c = s.ch[id]!; if (have >= n && !c.man) break; if (c.st === 'off' && can(id) && t - c.t >= 60) { c.st = 'start'; c.t = t; have++; c.ev = ctx.emit('hv_start', id, undefined, s.ev === undefined ? {} : { cause: s.ev }); } }
    for (const id of [...order].reverse()) { const c = s.ch[id]!; if (have <= n) break; if (c.st === 'run' && !c.man) { c.st = 'stop'; c.t = t; c.ramp = 0; have--; ctx.emit('hv_stop', id); } }
  }
  // Chilled water: pumps move it, chillers cool it to the setpoint, coils warm it.
  const act = CHILLERS.filter((id) => s.ch[id]!.st === 'run'), pumps = CHILLERS.filter((id) => ['start', 'run', 'stop'].includes(s.ch[id]!.st)).length; s.flow = pumps * PLANT.flow * (dead ? 0 : 1);
  let q = 0; const ask = s.flow ? (act.length * PLANT.flow * CP * Math.max(0, s.ret - sp)) : 0;
  for (const id of act) { const c = s.ch[id]!; c.ramp = Math.min(1, c.ramp + dt / 180); c.q = Math.min(PLANT.kw * c.ramp * 1.04, ask / act.length); q += c.q; c.hours += dt / 3600; }
  for (const id of CHILLERS) if (s.ch[id]!.st !== 'run') { s.ch[id]!.q = 0; s.ch[id]!.kw = 0; }
  s.cop += (Math.max(2.5, 6.4 - 0.13 * (s.cw - 26)) - s.cop) * 0.05;
  let comp = 0; for (const id of act) { const c = s.ch[id]!; c.kw = c.q / s.cop + 25; comp += c.q / s.cop; }
  s.ret += ((coil - q) * dt) / (PLANT.chw * 1000 * CP); s.sup = s.flow ? s.ret - q / (s.flow * CP) : s.ret; s.ret = Math.min(32, s.ret);
  // Cooling water: the towers give the heat to the outside air. They lose water by evaporation.
  const wb = wetBulb(w.temp, w.rh), fans = CHILLERS.filter((id, i) => ['start', 'run'].includes(s.ch[id]!.st) && !ctx.fault(`CT-${i + 1}`, 'towerfan_fail')).length, tower = s.basin > 3 && s.flow ? Math.max(0, (s.cw - wb) * PLANT.tower * (fans + (act.length - Math.min(act.length, fans)) * 0.12) * Math.min(1, s.basin / 15)) : 0;
  s.cw += ((q + comp - tower) * dt) / (PLANT.cw * 1000 * CP); if (!s.flow) s.cw += (wb + (w.temp - wb) * 0.3 - s.cw) * 0.0006 * dt; // a wet tower basin at rest stays well below the air temperature
  s.make = tower / 2450 * 1.25; // evaporation and drain
  const got = (ctx.state.mods.utility as { cool?: number } | undefined)?.cool ?? 1; s.basin = Math.min(100, Math.max(0, s.basin + ((got - 1) * s.make * dt) / 120 + (got > 0.9 && s.basin < 100 ? 0.02 * dt : 0)));
  s.sum.coil += (coil * dt) / 3600; s.sum.ch += (q * dt) / 3600; s.sum.comp += (comp * dt) / 3600; s.sum.tower += (tower * dt) / 3600;
  CHILLERS.forEach((id, i) => {
    const c = s.ch[id]!, m = i + 1, up = ['start', 'run', 'stop'].includes(c.st); ctx.use(id, c.kw); ctx.use(`CHWP-${m}`, up ? 62 : 0); ctx.use(`CWP-${m}`, up ? 48 : 0); ctx.use(`CT-${m}`, up && !ctx.fault(`CT-${m}`, 'towerfan_fail') ? 30 : 0);
    ctx.setPoint(`${id}.load`, (100 * c.q) / PLANT.kw); ctx.setPoint(`${id}.kw`, c.kw); ctx.setPoint(`${id}.hours`, c.hours); ctx.alarm(id, 'HV_CHILLER', c.st === 'trip', c.ev);
    for (const p of [`CHWP-${m}`, `CWP-${m}`]) ctx.alarm(p, 'HV_PUMP', !!ctx.fault(p, 'hvac_pump'), ctx.faultEvent(p)); ctx.alarm(`CT-${m}`, 'HV_PUMP', !!ctx.fault(`CT-${m}`, 'towerfan_fail'), ctx.faultEvent(`CT-${m}`));
  });
  const cause = off ? (ctx.faultEvent('CHP-1') ?? ctx.supplyEvent('CHP-1')) : dead ? ctx.supplyEvent('CH-1') : (CHILLERS.map((id) => s.ch[id]!).filter((c) => c.st === 'trip').map((c) => c.ev)[0] ?? CHILLERS.map((_, i) => ctx.faultEvent(`CT-${i + 1}`)).find((v) => v !== undefined) ?? ctx.faultEvent('WIN-1'));
  ctx.alarm('CHP-1', 'HV_PLANT', off, cause); ctx.alarm('CHP-1', 'HV_CHW', s.sup > sp + 3, cause ?? w.ev); ctx.alarm('CHP-1', 'HV_CWT', s.cw > 37, cause); ctx.alarm('CHP-1', 'HV_BASIN', s.basin < 50, ctx.faultEvent('WIN-1') ?? ctx.supplyEvent('CHP-1'));
  s.ev = ctx.state.alarms['CHP-1|HV_PLANT']?.ev ?? ctx.state.alarms['CHP-1|HV_CHW']?.ev ?? cause;
  ctx.use('CHP-1', 3); ctx.setPoint('CHP-1.chws', s.sup); ctx.setPoint('CHP-1.chwr', s.ret); ctx.setPoint('CHP-1.cwt', s.cw); ctx.setPoint('CHP-1.cooling', q); ctx.setPoint('CHP-1.chwflow', s.flow); ctx.setPoint('CHP-1.cop', s.cop); ctx.setPoint('CHP-1.basin', s.basin);
}

/** One air zone: people, sun and machines warm it, the air handling unit cools it. Returns the heat that goes into the chilled water. */
function zone(ctx: Ctx, s: HvacState, d: AirZone, w: WeatherState, dt: number): number {
  const z = s.z[d.id]!, h = localHour(ctx.t), on = ctx.powered(d.ahu), fire = ctx.state.mods.fire as FireState | undefined, day = daylight(ctx.t) * (1 - 0.72 * w.cloud);
  z.people = crowd(ctx, d); z.smoke = !!fire && d.fire.some((f) => ['alarm', 'safe'].includes(fire.z[f]?.st ?? ''));
  z.read = z.t - 3.5 * ctx.fault(d.id, 'temp_drift'); const sp = ctx.setpoint(`${d.id}.temp`, d.id === 'HZ-BAG' ? 26 : 24), quiet = s.night && (h >= 23.5 || h < 4) && z.people < 260, goal = sp + (quiet ? 2 : 0), err = z.read - goal;
  const fan0 = ctx.output(`${d.ahu}.fan`, Math.min(100, Math.max(quiet ? 40 : 55, 58 + 42 * (err / 1.2)))), belt = ctx.fault(d.ahu, 'ahu_belt'), dirty = ctx.fault(d.ahu, 'filter_dirty'), fan = !on || z.smoke ? 0 : belt ? fan0 * 0.12 : fan0; z.fan += (fan - z.fan) * Math.min(1, dt / 12); if (z.fan < 0.5) z.fan = 0;
  const V = (d.air * z.fan * (dirty ? 0.62 : 1)) / 100, free = w.temp < z.t - 3 && err > -0.5; z.damper = ctx.output(`${d.ahu}.damper`, free ? 100 : Math.min(100, Math.max(18, 18 + (z.co2 - 850) * 0.22))); z.fresh = (V * Math.max(5, z.damper)) / 100;
  const mix = V > 0.1 ? (z.fresh * w.temp + (V - z.fresh) * z.t) / V : z.t;
  // The zone loop asks for a supply air temperature. The valve loop makes it. Its tuning can be changed by the student.
  z.i = Math.min(22, Math.max(13, z.i - err * dt * 0.0022)); const ask = Math.min(22, Math.max(13, z.i - err * 2.4)), c = (ctx.state.ctl[`${d.ahu}.valve`] ??= { mode: 'auto', out: 40, i: 40 }), e = z.past[0]! - ask; // the air needs 15 s to reach the sensor in the duct
  if (c.mode === 'auto') { c.i = Math.min(100, Math.max(0, (c.i ?? 40) + (z.kp * e * dt) / z.ti)); c.out = V > 0.1 ? Math.min(100, Math.max(0, c.i + z.kp * e)) : 0; if (V <= 0.1) c.i = 0; } else c.i = c.out;
  if (!ctx.fault(d.ahu, 'valve_stuck')) z.valve = Math.min(100, Math.max(0, z.valve + Math.max(-1.4 * dt, Math.min(1.4 * dt, c.out - z.valve)))); // the motor of the valve needs 70 s from end to end
  const eff = s.flow > 0 || s.sup < 14 ? 0.88 * (z.valve / 100) ** 0.75 * (s.flow > 0 ? 1 : 0.25) : 0, cold = V > 0.1 ? mix - eff * Math.max(0, mix - s.sup - 1) : z.t; z.sat += (cold - z.sat) * Math.min(1, dt / 30); z.past = [z.past[1]!, z.past[2]!, z.sat];
  const wet = Math.max(0, moisture(w.temp, w.rh) - 9.5) * 3.0 * z.fresh * Math.min(1, eff / 0.5); z.q = V > 0.1 ? Math.max(0, AIR * V * (mix - z.sat)) + wet : 0;
  const kit = d.kit * (0.45 + 0.55 * (h > 4.5 && h < 23.5 ? 1 : 0)) * (ctx.powered(d.ahu) ? 1 : 0.35); z.gain = z.people * 0.085 + d.sun * day + d.ua * (w.temp - z.t) + kit;
  const store = d.vol * 1.2 * 3.4, link = d.ua * 9; // air with furniture, and the heavy floor and walls behind it
  z.t += ((z.gain - AIR * V * (z.t - z.sat) - link * (z.t - z.mass)) * dt) / store; z.mass += (link * (z.t - z.mass) * dt) / (store * 7);
  z.co2 = Math.max(420, z.co2 + ((z.people * 5.4 - (z.fresh + d.vol / 14_000) * (z.co2 - 420)) * dt) / d.vol);
  const cause = z.smoke ? fire!.z[d.fire[0]!]!.ev : !on ? ctx.supplyEvent(d.ahu) : ctx.faultEvent(d.ahu) ?? s.ev;
  ctx.use(d.ahu, d.air * 1.15 * (z.fan / 100) ** 2.6); ctx.setPoint(`${d.id}.temp`, z.read); ctx.setPoint(`${d.id}.co2`, z.co2); ctx.setPoint(`${d.id}.heatin`, z.gain); ctx.setPoint(`${d.ahu}.sat`, z.sat); ctx.setPoint(`${d.ahu}.fanpct`, z.fan); ctx.setPoint(`${d.ahu}.valvepos`, z.valve); ctx.setPoint(`${d.ahu}.filter`, dirty ? 380 : 90 * (z.fan / 100) ** 2 + 20);
  ctx.alarm(d.id, 'HV_HOT', z.read > sp + 2.5, cause); ctx.alarm(d.id, 'HV_CO2', z.co2 > 1400, cause); ctx.alarm(d.ahu, 'HV_AHU', !!belt || (!on && !z.smoke), cause); ctx.alarm(d.ahu, 'HV_FILTER', !!dirty, ctx.faultEvent(d.ahu, 'filter_dirty'));
  return z.q;
}
/** The server room and the operations room have their own machines. */
function rooms(ctx: Ctx, s: HvacState, dt: number): number {
  const it = (ctx.state.mods.it as { kw?: number } | undefined)?.kw ?? 80, ok = (id: string) => ctx.powered(id) && !ctx.fault(id, 'crac_fail'), chw = s.sup < 15 && s.flow > 0, wet = CRACS.filter((c) => !c.dx && ok(c.id) && chw);
  const want = !wet.length || s.srv.t > 27 || (s.srv.dx && s.srv.t > 23.5), dx = want && ok('CRAC-3');
  if (dx !== s.srv.dx) { s.srv.dx = dx; s.srv.ev = ctx.emit(dx ? 'hv_spare_on' : 'hv_spare_off', 'CRAC-3', undefined, { cause: ctx.faultEvent('CRAC-1') ?? ctx.faultEvent('CRAC-2') ?? s.ev ?? ctx.supplyEvent('CRAC-3') }); }
  const wetq = wet.length * 75 * Math.min(1, Math.max(0, (s.srv.t - 20) / 3)), dxq = dx ? 125 * Math.min(1, Math.max(0, (s.srv.t - 21) / 2)) : 0; s.srv.t += ((it + 6 - wetq - dxq - 0.8 * (s.srv.t - 24)) * dt) / 2600;
  const split = ok('SPL-1'); s.aoc += ((16 - (split ? 34 * Math.min(1, Math.max(0, s.aoc - 22.2)) : 0) - 0.9 * (s.aoc - 24)) * dt) / 2300;
  for (const c of CRACS) { const r = c.dx ? dx : wet.some((x) => x.id === c.id); ctx.use(c.id, r ? (c.dx ? 36 : 8) : 0); ctx.setPoint(`${c.id}.run`, r ? 1 : 0); ctx.alarm(c.id, 'HV_SPARE', !ok(c.id), ctx.faultEvent(c.id) ?? ctx.supplyEvent(c.id)); }
  ctx.use('SPL-1', split ? 11 : 0); ctx.setPoint('SPL-1.run', split ? 1 : 0); ctx.alarm('SPL-1', 'HV_SPARE', !split, ctx.faultEvent('SPL-1') ?? ctx.supplyEvent('SPL-1'));
  ctx.setPoint('HZ-SRV.temp', s.srv.t); ctx.setPoint('HZ-AOC.temp', s.aoc); ctx.alarm('HZ-SRV', 'HV_SERVER', s.srv.t > 32, ctx.faultEvent('CRAC-3') ?? s.srv.ev ?? s.ev); ctx.alarm('HZ-AOC', 'HV_HOT', s.aoc > 28, ctx.faultEvent('SPL-1') ?? ctx.supplyEvent('SPL-1'));
  return wetq;
}
export const hvac: Module<HvacState> = {
  id: 'hvac',
  init(ctx) {
    const w = ctx.mod<WeatherState>('weather'), n = localHour(ctx.t) > 8 && localHour(ctx.t) < 21 ? 3 : 2;
    return {
      ch: Object.fromEntries(CHILLERS.map((id, i) => [id, { st: i < n ? 'run' : 'off', t: ctx.t - 600, ramp: i < n ? 1 : 0, q: 0, kw: 0, hours: 9000 + i * 160 }])), ret: 11.5, sup: 7, flow: n * PLANT.flow, cw: wetBulb(w.temp, w.rh) + 4, cop: 5.4, basin: 100, make: 3,
      z: Object.fromEntries(AIR_ZONES.map((d) => { const t = d.id === 'HZ-BAG' ? 26 : 24; return [d.id, { t, mass: t, co2: 650, sat: 15, read: t, valve: 45, fan: 60, damper: 25, fresh: 10, q: 0, gain: 0, i: 16, people: 100, kp: KP, ti: TI, past: [15, 15, 15] }]; })), srv: { t: 22, dx: false }, aoc: 23, tm: { up: 0, down: 0 }, night: true, sum: { coil: 0, ch: 0, comp: 0, tower: 0 },
    };
  },
  slow(ctx, s, dt) { const w = ctx.mod<WeatherState>('weather'); let q = rooms(ctx, s, dt); for (const d of AIR_ZONES) q += zone(ctx, s, d, w, dt); plant(ctx, s, w, q, dt); },
  commands: {
    'hvac.chiller': (_c, s, c) => { const x = s.ch[c.target ?? '']; if (!x) return { ok: false, reason: 'not_found' }; if (c.args?.auto) delete x.man; else x.man = Boolean(c.args?.on); return { ok: true }; },
    'hvac.tune': (_c, s, c) => { const d = AHU_ZONE.get(c.target ?? ''), z = d && s.z[d.id]; if (!z) return { ok: false, reason: 'not_found' }; if (c.args?.auto) { z.kp = KP; z.ti = TI; return { ok: true }; } z.kp = Math.min(40, Math.max(0.2, Number(c.args?.kp ?? z.kp))); z.ti = Math.min(900, Math.max(5, Number(c.args?.ti ?? z.ti))); return { ok: true }; },
    'hvac.filter': (ctx, _s, c) => { if (!ctx.fault(c.target ?? '', 'filter_dirty')) return { ok: false, reason: 'no_change' }; ctx.endFault(c.target!, 'filter_dirty'); return { ok: true }; },
    'hvac.night': (_c, s, c) => { s.night = Boolean(c.args?.on); return { ok: true }; },
  },
  view: (_c, s) => s,
};
export { AIRZONE };
