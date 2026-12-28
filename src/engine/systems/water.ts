import type { Ctx, Module } from '../context';
import { DRAIN, DRAIN_PUMPS } from '@/seed/water';
import type { WeatherState } from './weather';

export interface WaterState {
  vol: number; // water in the sump and on the ground, m³
  depth: number; // water on the taxiway, mm
  flooded: string[]; ev?: number;
  pumps: Record<string, { on: boolean; man?: boolean }>;
  inflow: number; out: number;
  oilIn: number; oilEv?: number; // litres of fuel on the way to the separator
  sep: number; // litres held in the separator
  pond: number; pondOil: number; // m³ and litres
  gate: boolean; man?: boolean; gateEv?: number; offsite: number;
}
/** Fuel that runs into the drains. The fuel model calls this for every spill. */
export function oilToDrain(ctx: Ctx, litres: number, ev: number) { const s = ctx.state.mods.water as WaterState | undefined; if (s) { s.oilIn += litres; s.oilEv = ev; } }

export const water: Module<WaterState> = {
  id: 'water',
  init: () => ({ vol: 30, depth: 0, flooded: [], pumps: Object.fromEntries(DRAIN_PUMPS.map((id) => [id, { on: false }])), inflow: 0, out: 0, oilIn: 0, sep: 0, pond: DRAIN.pond * 0.35, pondOil: 0, gate: true, offsite: 0 }),
  slow(ctx, s, dt) {
    const w = ctx.mod<WeatherState>('weather'), h = dt / 3600;
    s.inflow = (w.rain / 1000) * DRAIN.area * DRAIN.runoff + 6;
    // Pumps start one by one with the water level.
    const fill = s.vol / DRAIN.store; let q = 0;
    DRAIN_PUMPS.forEach((id, i) => {
      const p = s.pumps[id]!, bad = ctx.fault(id, 'drain_pump'), ok = !bad && ctx.powered(id), auto = p.on ? fill > 0.05 + i * 0.04 : fill > 0.2 + i * 0.12;
      p.on = ok && (p.man ?? auto) && s.vol > 1; const f = p.on ? Math.min(DRAIN.pump, s.vol / h / 3) : 0; q += f;
      ctx.setPoint(`${id}.flow`, f); ctx.use(id, p.on ? 48 : 0); ctx.alarm(id, 'WA_PUMP', !!bad, ctx.faultEvent(id));
    });
    s.out = q; s.vol = Math.max(0, s.vol + (s.inflow - q) * h);
    const over = Math.max(0, s.vol - DRAIN.store); s.depth = (over / 9000) * 1000; // the water spreads over 9,000 m² around the taxiway
    const wet = s.flooded.length > 0, why = DRAIN_PUMPS.map((id) => ctx.faultEvent(id)).find((x) => x !== undefined) ?? (ctx.powered('P-D1') ? w.ev : ctx.supplyEvent('P-D1'));
    if (!wet && s.depth > 30) { s.flooded = [DRAIN.edge]; s.ev = ctx.emit('wa_flood', `TWY-${DRAIN.edge}`, { mm: Math.round(s.depth) }, { ...(why === undefined ? {} : { cause: why }), kind: 'safety' }); }
    else if (wet && s.depth < 8) { s.flooded = []; ctx.emit('wa_dry', `TWY-${DRAIN.edge}`, undefined, s.ev === undefined ? {} : { cause: s.ev }); }
    ctx.alarm(`TWY-${DRAIN.edge}`, 'WA_FLOOD', s.flooded.length > 0, s.ev); ctx.alarm('SMP-1', 'WA_SUMP', fill > 0.9, why);
    // The separator holds back 97% of the fuel. The pond holds the rest if its outlet closes in time.
    const move = Math.min(s.oilIn, s.oilIn * 0.03 + 0.2); s.oilIn -= move; const pass = s.sep > 1500 ? 0.6 : 0.03; s.sep += move * (1 - pass); s.pondOil += move * pass;
    const mg = (s.pondOil * 0.8 * 1e6) / (Math.max(500, s.pond) * 1000) * 60; // the fuel floats near the inlet, where the sensor is
    const stuck = ctx.fault('GV-1', 'gate_stuck'), can = !stuck && ctx.powered('GV-1'), want = s.man ?? !(mg > 5 || (!s.gate && mg > 1));
    if (can && want !== s.gate) { s.gate = want; s.gateEv = ctx.emit(want ? 'wa_gate_open' : 'wa_gate_shut', 'GV-1', undefined, s.oilEv === undefined ? {} : { cause: s.oilEv }); }
    const flow = s.gate ? Math.max(0, s.pond - DRAIN.pond * 0.33) * 0.12 * h : 0, part = s.pondOil * Math.min(1, (flow / Math.max(1, s.pond)) * 25);
    s.pond = Math.min(DRAIN.pond * 1.2, s.pond + q * h - flow); if (mg > 5 || !s.gate) { const o = s.gate ? part : 0; s.offsite += o; s.pondOil -= o; }
    s.pondOil *= 1 - 0.00004 * dt; // skimmers and sunlight remove a little
    ctx.alarm('POND-1', 'WA_OIL', mg > 5, s.oilEv); ctx.alarm('GV-1', 'WA_OFFSITE', s.offsite > 1 && s.gate && mg > 5, ctx.faultEvent('GV-1') ?? s.oilEv); ctx.alarm('OS-1', 'WA_SEP', s.sep > 1500, s.oilEv);
    ctx.setPoint('SMP-1.level', Math.min(100, fill * 100)); ctx.setPoint('SMP-1.inflow', s.inflow); ctx.setPoint('SMP-1.depth', s.depth); ctx.setPoint('OS-1.oil', s.sep); ctx.setPoint('POND-1.level', (s.pond / DRAIN.pond) * 100); ctx.setPoint('POND-1.oil', mg); ctx.setPoint('GV-1.outlet', s.gate ? 1 : 0); ctx.setPoint('GV-1.offsite', s.offsite);
  },
  commands: {
    'drain.pump': (_c, s, c) => { const p = s.pumps[c.target ?? '']; if (!p) return { ok: false, reason: 'not_found' }; if (c.args?.auto) delete p.man; else p.man = Boolean(c.args?.on); return { ok: true }; },
    'drain.gate': (ctx, s, c) => { if (ctx.fault('GV-1', 'gate_stuck')) return { ok: false, reason: 'stuck' }; if (c.args?.auto) delete s.man; else s.man = Boolean(c.args?.on); return { ok: true }; },
    'drain.empty': (_c, s) => { if (s.sep < 5) return { ok: false, reason: 'no_change' }; s.sep = 0; return { ok: true }; },
  },
  view: (_c, s) => s,
};
