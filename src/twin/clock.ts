/**
 * The time of the moving pictures. The engine sends whole seconds, some of them late. This clock runs a little behind
 * the engine, so that it never has to wait, and it changes its rate gently. It never runs backwards and never runs ahead
 * of the engine. It jumps only when the engine jumps (rewind, reset, a long step).
 */
export class SceneClock {
  t = 0;
  /** Goes up at each jump, so that the scene does not slide objects over the whole airport. */
  cuts = 0;
  /** Seconds of the twin for each second on the wall, as shown now. */
  rate = 0;
  private hist: { t: number; at: number }[] = [];
  private speed = 0;
  private last = -1;
  private newest = 0;

  /** A new snapshot: time `t` of the twin, wanted `speed`, and the time on the wall in ms. */
  push(t: number, speed: number, at: number) {
    const h = this.hist, old = h[h.length - 1];
    if (!old || t < this.t) this.cut(t);
    if (speed !== this.speed || !old || t < old.t) { this.speed = speed; h.length = 0; }
    // An answer to a command brings the same time again. It says nothing about the rate.
    if (h.length === 0 || t > h[h.length - 1]!.t) h.push({ t, at });
    if (h.length > 9) h.shift();
    this.newest = t;
  }
  private cut(t: number) { this.t = t; this.rate = 0; this.cuts++; }

  /** The real rate of the engine and the longest wait between two snapshots, in seconds. */
  private flow(): [number, number] {
    const h = this.hist, a = h[0], b = h[h.length - 1]; let gap = Math.max(0.25, Math.min(1, 1 / this.speed)), r = this.speed;
    for (let i = 1; i < h.length; i++) gap = Math.max(gap, Math.min(2.5, (h[i]!.at - h[i - 1]!.at) / 1000));
    if (a && b && b.at - a.at > 900) { const q = ((b.t - a.t) * 1000) / (b.at - a.at); if (Math.abs(q / r - 1) > 0.15) r = q; }
    return [r, gap];
  }

  /** The time for the next picture. Call it once for each picture. */
  tick(at: number): number {
    const dt = this.last < 0 ? 0 : (at - this.last) / 1000; this.last = at;
    const b = this.hist[this.hist.length - 1]; if (!b || dt <= 0) return this.t;
    if (this.speed === 0) { // slide to the exact second of the engine
      const err = this.newest - this.t; if (err > 30) this.cut(this.newest);
      this.rate = err < 0.002 ? 0 : err / 0.45; this.t = err < 0.002 ? this.newest : this.t + err * (1 - Math.exp(-dt / 0.45)); return this.t;
    }
    const [r, gap] = this.flow(), goal = b.t + Math.min((at - b.at) / 1000, gap + 0.3) * r - (gap + 0.08) * r - 0.5, err = goal - this.t;
    if (err > 60 + r * 4 || dt > 2) { this.cut(Math.max(this.t, Math.min(this.newest, goal))); return this.t; }
    const want = Math.max(0, r + err / 1.5);
    this.rate += (want - this.rate) * (1 - Math.exp(-dt / 0.12));
    this.t = Math.min(this.newest, this.t + this.rate * dt);
    return this.t;
  }
}
