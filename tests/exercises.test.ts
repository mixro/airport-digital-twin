import { describe, expect, it } from 'vitest';
import { EXERCISES, fromCode, KITS, marks, mix, toCode } from '@/learn/faults';
import { PER_SYSTEM, SKILLS } from '@/learn/skills';
import { REGISTRY } from '@/seed/registry';
import { has, t } from '@/i18n';
import { PAGES } from '@/app/nav';
import { Host } from '@/twin/host';

const normal = new Map<string, Host>();
describe('find the fault', () => {
  it('has at least 24 exercises in three levels with all texts', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(24); for (const l of [1, 2, 3]) expect(EXERCISES.filter((e) => e.level === l).length).toBeGreaterThanOrEqual(8);
    for (const e of EXERCISES) {
      for (const k of ['', '.call', '.h1', '.h2', '.r', '.x', '.y', '.why']) expect(has(`ff.${e.id}${k}`), e.id + k).toBe(true);
      expect(new Set([e.target, ...e.where]).size).toBe(4); expect(new Set([e.type, ...e.what]).size).toBe(4); for (const a of [e.target, ...e.where]) expect(REGISTRY.assets.has(a), a).toBe(true); for (const f of [e.type, ...e.what]) expect(REGISTRY.faults.has(f), f).toBe(true);
      expect(REGISTRY.points.has(e.sign.id), e.sign.id).toBe(true); expect(PAGES.some((p) => p.path === e.go)).toBe(true); expect(SKILLS).toContain(e.skill);
    }
  });
  for (const e of [...EXERCISES].sort((a, b) => a.hour - b.hour || (a.weather ?? '').localeCompare(b.weather ?? ''))) it(`${e.id}: the sign is there${e.level > 1 ? ', but the machine is silent' : ''}`, () => {
    const cfg = { seed: 2027, startLocalHour: e.hour, traffic: 1, weather: e.weather ?? 'clear' }, key = `${e.hour}/${e.weather}/${e.lead}`; let n = normal.get(key); if (!n) { normal.clear(); n = new Host(cfg); n.engine.run(e.lead * 60); normal.set(key, n); }
    const h = new Host(cfg), t0 = h.engine.t; expect(h.command({ type: 'fault.add', role: 'admin', target: e.target, args: { type: e.type, hidden: true, quiet: e.level > 1 } }).ok).toBe(true); h.engine.run(e.lead * 60);
    expect(Math.abs(h.engine.ctx.val(e.sign.id) - n.engine.ctx.val(e.sign.id)), e.sign.id).toBeGreaterThanOrEqual(e.sign.by);
    const own = h.engine.state.events.filter((x) => x.type === 'alarm_on' && x.t > t0 && x.asset === e.target); expect(e.level > 1 ? own.length === 0 : own.length > 0, own.map((x) => x.data?.code).join()).toBe(true);
    const s = h.snapshot(); expect(s.faults).toEqual([]); expect(s.newEvents.some((x) => x.type === 'fault')).toBe(false); // nothing on the screen names the fault
  });
  it('gives marks, mixes answers and makes codes', () => {
    expect(marks({ where: true, what: true, first: true, hints: 0 })).toBe(100); expect(marks({ where: true, what: false, first: true, hints: 2 })).toBe(50); expect(marks({ where: false, what: false, first: false, hints: 2 })).toBe(0);
    expect(mix([1, 2, 3, 4], 'a')).toEqual(mix([1, 2, 3, 4], 'a')); expect(new Set(EXERCISES.map((e) => mix(['r', 'x', 'y'], e.id).indexOf('r'))).size).toBe(3);
    const h = { type: 'water_pump', target: 'P-W1', sev: 0.7, hour: 9, seed: 2027, weather: 'hot', lead: 20, quiet: true }; const c = toCode(h); expect(fromCode(c)).toEqual(h); expect(c).not.toContain('pump'); expect(fromCode(`${c.slice(0, 5)}Q${c.slice(6)}`)).toBeNull(); expect(fromCode('hello')).toBeNull();
  });
  it('has six steps for each safe repair', () => { for (const k of KITS) for (let i = 1; i <= 6; i++) expect(has(`kit.${k}.${i}`)).toBe(true); });
});
describe('quizzes', () => {
  it('have six questions with explanations for every system', () => { for (const s of SKILLS) { expect(has(`system.${s}`), s).toBe(true); for (let i = 0; i < PER_SYSTEM; i++) { const a = ['', '.r', '.x', '.y', '.e'].map((k) => t(`qz.${s}.${i}${k}`)); expect(a.every((x) => !x.startsWith('qz.')), `${s} ${i}`).toBe(true); expect(new Set(a).size).toBe(5); } } });
});
