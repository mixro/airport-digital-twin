import type { Reason } from '@/engine/flights';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { useTraffic } from './flight';
import { fmt } from './ui';

/** Punctuality of the flights that left. */
export function usePunctuality() {
  const tr = useTraffic(), now = useTwin((s) => s.snap?.t ?? 0);
  const gone = (tr?.done ?? []).filter((d) => d.aobt !== undefined), out = Object.values(tr?.flights ?? {}).filter((f) => f.aobt && !gone.some((g) => g.id === f.id));
  const all = [...gone, ...out].filter((d) => d.aobt! > now - 86400), ok = all.filter((d) => d.aobt! - d.std <= 900).length, why = new Map<Reason, number>();
  for (const d of all) for (const [k, v] of Object.entries(d.reasons) as [Reason, number][]) why.set(k, (why.get(k) ?? 0) + v / 60);
  return { n: all.length, pct: all.length ? (100 * ok) / all.length : 100, reasons: [...why].sort((a, b) => b[1] - a[1]) };
}
export function DelayReasons() {
  const { reasons } = usePunctuality(), list = reasons.filter(([, v]) => v >= 1), max = list[0]?.[1] ?? 1;
  if (!list.length) return <p className="text-sm text-muted">{t('fl.nodelay')}</p>;
  return <ul className="space-y-1 text-sm">{list.slice(0, 8).map(([k, v]) => <li key={k} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2"><span>{t(`reason.${k}`)}</span><span className="h-3.5 rounded-r" style={{ width: `${(100 * v) / max}%`, background: 'var(--s1)' }} /><b className="text-right">{fmt(v, 0)}</b></li>)}</ul>;
}
