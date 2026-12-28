import { describe, expect, it } from 'vitest';
import { B, balances, make, P, T } from './people';

describe('passengers and bags', () => {
  it('keep every balance for a full day', () => {
    const e = make();
    let peak = 0, wait = 0;
    for (let i = 0; i < 96; i++) { e.run(900); balances(e); peak = Math.max(peak, e.ctx.val('BLD-T.people')); wait = Math.max(wait, e.ctx.val('SEC-W.wait')); }
    const p = P(e), b = B(e);
    expect(p.c.flown).toBeGreaterThan(13_000); expect(p.c.exit).toBeGreaterThan(13_000);
    expect(p.c.missed).toBeLessThan(p.c.flown * 0.01); // a normal day: almost nobody misses a flight
    expect(peak).toBeGreaterThan(2000); expect(wait).toBeGreaterThan(4); expect(wait).toBeLessThan(35);
    const dep = T(e).done.filter((d) => d.end === 'departed').reduce((a, d) => a + d.paxOut, 0);
    expect(b.c.flown / dep).toBeGreaterThan(0.6); expect(b.c.flown / dep).toBeLessThan(0.95);
    expect(b.c.left).toBeLessThan(b.c.flown * 0.01);
    expect(b.time).toBeGreaterThan(200); expect(b.time).toBeLessThan(3600);
  }, 180_000);
});
