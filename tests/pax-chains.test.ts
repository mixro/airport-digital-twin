import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import { balances, B, fault, make, P, T } from './people';

const missed = (e: Engine) => P(e).hist.missed.length;
/** Does the chain of causes of this event reach the fault or command? */
const reaches = (e: Engine, ev: number | undefined, kind: string) => ev !== undefined && e.ctx.chain(ev).some((x) => x.kind === kind);

describe('chain: baggage sorter jam', () => {
  it('fills the belts, slows bag drop, grows the check-in queue and delays bags', () => {
    const a = make({ startLocalHour: 10 }), b = make({ startLocalHour: 10 });
    fault(b, 'SRT-1', 'bag_jam', { delay: 1800 });
    let full = false, blocked = false, queue = 0, normal = 0, alarm: number | undefined;
    for (let i = 0; i < 48; i++) {
      a.run(300); b.run(300);
      const z = B(b).z; full ||= z['CB-1']!.n.length >= 44; blocked ||= P(b).g['CK-1'].sv.some((v) => v.b);
      queue = Math.max(queue, b.ctx.val('CK-1.queue') + b.ctx.val('CK-2.queue')); normal = Math.max(normal, a.ctx.val('CK-1.queue') + a.ctx.val('CK-2.queue'));
      alarm ??= b.state.alarms['CK-1|PX_QUEUE']?.ev ?? b.state.alarms['CK-2|PX_QUEUE']?.ev;
    }
    balances(b);
    expect(full).toBe(true); expect(blocked).toBe(true); expect(queue).toBeGreaterThan(normal + 100);
    expect(reaches(b, alarm, 'fault')).toBe(true);
    expect(missed(b) + B(b).c.left).toBeGreaterThan(missed(a) + B(a).c.left + 20);
  }, 120_000);
  it('clears a jam only in the safe order, and a divert keeps the bags moving', () => {
    const e = make({ startLocalHour: 9 }), cmd = (type: string, args = {}) => { const r = e.commandNow({ type, role: 'student', target: 'SRT-1', args }); e.run(2); return r; };
    fault(e, 'SRT-1', 'bag_jam'); e.run(10);
    expect(cmd('bag.clear').reason).toBe('stop_first'); expect(cmd('bag.stop').ok).toBe(true);
    expect(cmd('bag.clear').reason).toBe('isolate_first'); expect(cmd('bag.isolate').ok).toBe(true);
    expect(cmd('bag.start').reason).toBe('release_first'); expect(cmd('bag.clear').ok).toBe(true);
    expect(cmd('bag.release').reason).toBe('person_inside'); e.run(65);
    expect(cmd('bag.release').ok).toBe(true); expect(cmd('bag.start').ok).toBe(true); e.run(30);
    expect(B(e).z['SRT-1']!.on).toBe(true); expect(e.ctx.fault('SRT-1', 'bag_jam')).toBe(0);
    fault(e, 'SRT-1', 'bag_jam'); cmd('bag.divert', { line: 2 }); e.run(3600);
    expect(e.ctx.val('CK-1.queue') + e.ctx.val('CK-2.queue')).toBeLessThan(40); expect(e.ctx.val('BHS-1.rate')).toBeGreaterThan(500); balances(e);
  }, 60_000);
});
describe('chain: security lanes close at peak time', () => {
  it('grows the queue, makes people miss their flight and takes their bags out', () => {
    const e = make({ startLocalHour: 11 });
    e.run(600);
    for (const id of ['SEC-W', 'SEC-E']) { e.command({ type: 'ctl.mode', role: 'student', target: `${id}.open`, args: { mode: 'manual' } }); e.command({ type: 'ctl.out', role: 'student', target: `${id}.open`, args: { value: 2 } }); }
    let crowd = false; for (let i = 0; i < 32; i++) { e.run(450); crowd ||= !!e.state.alarms['SEC-W|PX_CROWD']; }
    balances(e);
    expect(missed(e)).toBeGreaterThan(80); expect(B(e).c.off).toBeGreaterThan(20); expect(crowd).toBe(true);
    const ev = e.state.events.filter((x) => x.type === 'px_missed').pop()!; expect(reaches(e, ev.id, 'command')).toBe(true);
    expect(T(e).done.some((d) => (d.reasons.pax ?? 0) > 60)).toBe(true);
  }, 90_000);
});
describe('chain: airport database link fails', () => {
  it('leaves old gates on the screens, so people wait at the wrong gate', () => {
    const run = (cut: boolean) => {
      const e = make({ startLocalHour: 8 }); e.run(600);
      if (cut) fault(e, 'LNK-AODB', 'link_down');
      e.run(5);
      const f = Object.values(T(e).flights).filter((x) => !x.cargo && !x.aibt && x.sta > e.t + 900 && x.std < e.t + 7800 && x.type.startsWith('N')).sort((a, b) => a.std - b.std)[0]!, old = f.stand;
      const to = ['A4', 'A5', 'A6', 'A7', 'B4', 'B5', 'B6', 'B7', 'R1', 'R2', 'R3', 'R4', 'R5'].find((s) => s !== old && e.commandNow({ type: 'flight.stand', role: 'student', target: f.id, args: { stand: s } }).ok)!;
      let wrong = 0; for (let i = 0; i < 60 && !P(e).acc[f.id]?.closed; i++) { e.run(180); let n = 0; for (const k in P(e).p) { const p = P(e).p[k]!; if (p.f === f.id && p.s === 'gate' && p.gs === old) n += p.n; } wrong = Math.max(wrong, n); }
      balances(e); return { e, to, wrong, closed: P(e).acc[f.id]!.closed! - f.std, ms: P(e).acc[f.id]!.ms };
    };
    const good = run(false), bad = run(true);
    expect(bad.to).toBeDefined(); expect(good.wrong).toBeLessThan(5); expect(bad.wrong).toBeGreaterThan(60);
    expect(bad.closed + bad.ms).toBeGreaterThan(good.closed + good.ms + 60);
    expect(bad.e.state.alarms['FIDS-1|PX_FIDS']).toBeDefined();
  }, 90_000);
});
describe('queues', () => {
  it('get much longer when the positions are almost always busy', () => {
    const wait = (open: number) => { const e = make({ startLocalHour: 8 }); e.run(600); for (const id of ['SEC-W', 'SEC-E']) { e.command({ type: 'ctl.mode', role: 'student', target: `${id}.open`, args: { mode: 'manual' } }); e.command({ type: 'ctl.out', role: 'student', target: `${id}.open`, args: { value: open } }); } e.run(5400); balances(e); return e.ctx.val('SEC-W.wait') + e.ctx.val('SEC-E.wait'); };
    expect(wait(2)).toBeGreaterThan(wait(5) * 4 + 5);
  }, 60_000);
});
