import { useMemo, useState } from 'react';
import { mix, type Kit } from '@/learn/faults';
import { useLearn } from '@/learn/store';
import { t } from '@/i18n';
import { Rich } from './rich';
import { Status } from './ui';

/** Six repair steps in a mixed order. The student chooses them one after the other, and a wrong step is refused. */
export function Repair({ kit, onEnd }: { kit: Kit; onEnd: () => void }) {
  const [n, setN] = useState(0), [wrong, setWrong] = useState(0), [bad, setBad] = useState<number | null>(null), [run, setRun] = useState(0), steps = useMemo(() => mix([1, 2, 3, 4, 5, 6], `${kit}${run}`), [kit, run]);
  const pick = (k: number) => {
    if (k !== n + 1) { setWrong(wrong + 1); setBad(k); return; } setBad(null); setN(k);
    if (k === 6) { const s = useLearn.getState(), was = s.repairs[kit]; s.set({ repairs: { ...s.repairs, [kit]: { wrong: Math.min(wrong, was?.wrong ?? 99), at: new Date().toISOString() } } }); }
  };
  return (
    <div className="space-y-3 text-sm" data-kitdone={n} data-wrong={wrong}>
      {n > 0 && <div><h3 className="font-semibold">{t('kit.order')}</h3><ol className="list-decimal space-y-1 pl-5">{Array.from({ length: n }, (_, i) => <li key={i}><Rich>{t(`kit.${kit}.${i + 1}`)}</Rich></li>)}</ol></div>}
      {n < 6 ? <fieldset className="grid gap-1.5"><legend className="mb-1 font-semibold">{t('kit.pick')}</legend>{steps.filter((k) => k > n).map((k) => <button key={k} data-k={k} className={`btn h-auto min-h-10 justify-start py-1.5 text-left whitespace-normal ${bad === k ? 'border-warn' : ''}`} onClick={() => pick(k)}>{t(`kit.${kit}.${k}`)}</button>)}</fieldset>
        : <><p><Status tone="ok">{t('kit.ok')}</Status></p><p className="text-muted">{t('kit.rule')}</p></>}
      <div role="status">{bad !== null && <Status tone="warn">{t('kit.wrong')}</Status>}{wrong > 0 && <p className="text-muted">{t('kit.miss', { n: wrong })}</p>}</div>
      {n === 6 && <div className="flex gap-2"><button className="btn text-sm" onClick={() => { setN(0); setWrong(0); setRun(run + 1); }}>{t('kit.again')}</button><button className="btn btn-on text-sm" onClick={onEnd}>{t('lp.finish')}</button></div>}
    </div>
  );
}
