import { eibt, eobt, useTraffic } from './flight';
import { GONE, type Flight } from '@/engine/flights';
import { AIRLINE } from '@/seed/fleet';
import { STANDS } from '@/seed/site';
import { hm } from '@/engine/time';
import { send, useTwin } from '@/twin/store';
import { t } from '@/i18n';

const HOURS = 6;
/** One row for each stand. The outline is the plan, the filled bar is the real or expected time. */
export function StandPlan({ onPick, sel, small }: { onPick: (f: Flight) => void; sel?: string; small?: boolean }) {
  const tr = useTraffic()!, now = useTwin((s) => s.snap!.t), a = now - 3600, b = a + HOURS * 3600, X = (v: number) => ((Math.min(b, Math.max(a, v)) - a) / (b - a)) * 100;
  const ticks: number[] = []; for (let x = Math.ceil(a / 3600) * 3600; x < b; x += 3600) ticks.push(x);
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t('st.plan')}>
      <div className="min-w-[44rem]">
        <div className="relative ml-24 h-5 text-xs text-muted">{ticks.map((x) => <span key={x} className="absolute -translate-x-1/2" style={{ left: `${X(x)}%` }}>{hm(x)}</span>)}</div>
        {STANDS.map((s) => {
          const fl = Object.values(tr.flights).filter((f) => f.stand === s.id && !(GONE.includes(f.st) && !f.aobt) && eobt(f) > a && eibt(f) < b), shut = tr.standsClosed.includes(s.id);
          return (
            <div key={s.id} className="flex items-center border-t border-line/60">
              <button className="sticky left-0 z-10 flex w-24 shrink-0 items-baseline gap-1.5 bg-panel px-1 text-left text-sm hover:bg-panel2" title={t(shut ? 'st.open' : 'st.close')} onClick={() => void send('stand.close', `STAND-${s.id}`, { on: !shut })}><b className={shut ? 'text-warn' : ''}>{s.id}</b><span className="truncate text-xs text-muted">{shut ? t('st.closed') : t(`st.size.${s.size}`)}</span></button>
              <div className={`relative min-w-0 flex-1 ${small ? 'h-[1.15rem]' : 'h-7'}`}>
                {ticks.map((x) => <i key={x} aria-hidden className="absolute inset-y-0 w-px bg-line/50" style={{ left: `${X(x)}%` }} />)}
                {fl.map((f) => { const s0 = X(eibt(f)), e0 = X(eobt(f)), late = eobt(f) - f.std > 900; return <span key={f.id}>
                  <i aria-hidden className="absolute inset-y-0.5 rounded border border-dashed border-muted" style={{ left: `${X(f.sta)}%`, width: `${X(f.std) - X(f.sta)}%` }} />
                  <button className={`absolute ${small ? 'inset-y-0.5 text-[0.65rem] leading-3.5' : 'inset-y-1 text-xs leading-5'} overflow-hidden rounded px-1 text-left font-semibold whitespace-nowrap ${f.aibt ? '' : 'border border-off'} ${sel === f.id ? 'outline-2 outline-ink' : ''}`} style={{ left: `${s0}%`, width: `${Math.max(1, e0 - s0)}%`, ...(f.aibt ? { background: AIRLINE.get(f.airline)!.accent, color: '#10181c' } : { background: `color-mix(in srgb, ${AIRLINE.get(f.airline)!.accent} 22%, var(--panel))`, color: 'var(--ink)' }) }} onClick={() => onPick(f)} title={`${f.arrNo}/${f.depNo} ${hm(eibt(f))}–${hm(eobt(f))}`}>{late ? '⚠ ' : ''}{f.aibt ? f.depNo : f.arrNo}</button></span>; })}
                <i aria-hidden className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${X(now)}%` }} />
              </div>
            </div>);
        })}
      </div>
    </div>
  );
}
