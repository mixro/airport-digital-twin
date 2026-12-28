import { useEffect, useRef } from 'react';
import { ArrowDown } from 'lucide-react';
import { Link } from 'react-router';
import { REGISTRY } from '@/seed/registry';
import { useTwin } from '@/twin/store';
import { has, t } from '@/i18n';
import { hms } from '@/engine/time';
import { fmt, nameOf, pointText, Provenance, Status, useTrace } from './ui';

/** Is the network path of an asset alive? Phase 7 replaces this answer with the state of the switches. */
export const NET: { ok: (asset: string) => boolean } = { ok: () => true };

/** Shows the way of one reading: field device, controller, network, database, screen. */
export function TraceDialog() {
  const { id, open } = useTrace(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (id) { if (!ref.current?.open) ref.current?.showModal(); } else ref.current?.close(); }, [id]);
  return (
    <dialog ref={ref} onClose={() => open(null)} className="m-auto w-[min(38rem,94vw)] rounded-lg border border-line bg-panel p-4 text-ink backdrop:bg-black/60" aria-labelledby="trace-h">
      <h2 id="trace-h" className="mb-3 text-lg font-semibold">{t('trace.title')}</h2>
      {id && <Way id={id} />}
      <div className="mt-4 flex justify-end gap-2"><button className="btn" onClick={() => ref.current?.close()}>{t('why.close')}</button></div>
    </dialog>
  );
}
function Way({ id }: { id: string }) {
  const d = REGISTRY.points.get(id)!, a = REGISTRY.assets.get(d.asset)!, p = useTwin((s) => s.snap?.points[id]), now = useTwin((s) => s.snap!.t), select = useTwin((s) => s.select), open = useTrace((s) => s.open);
  const feed = useTwin((s) => (a.feed ? s.snap?.supply[a.feed]?.on : true)), ctrl = `ctrl.${a.controller ?? ''}`, net = NET.ok(a.id);
  const steps = [
    { h: nameOf(a.id), x: t(d.type === 'DI' ? 'trace.contact' : d.source === 'calculated' ? 'trace.counter' : 'trace.sensor'), bad: feed === false ? t('trace.dead') : '' },
    { h: has(ctrl) ? t(ctrl) : a.controller!, x: t('trace.ctl', { c: a.controller ?? t('ctrl.') }) },
    { h: '', x: t('trace.net'), bad: net ? '' : t('trace.badnet') },
    { h: id, x: t('trace.db') },
    { h: `${t(`point.${d.name}`)}: ${pointText(id, p)}`, x: t('trace.screen', { n: p ? fmt(Math.max(0, now - p.t), 0) : '–' }) },
  ];
  return (
    <ol data-trace={id}>
      {steps.map((s, i) => (
        <li key={i}>
          {i > 0 && <ArrowDown size={18} className={`mx-auto my-0.5 ${steps.slice(0, i).some((q) => q.bad) ? 'text-crit' : 'text-accent'}`} aria-hidden />}
          <div className="rounded border border-line bg-panel2 px-3 py-2 text-sm"><div className="flex flex-wrap items-baseline gap-x-2"><span className="text-muted">{t(`trace.${i + 1}`)}</span><b>{s.h}</b></div><p className="mt-0.5">{s.x}</p>{s.bad && <Status tone="crit">{s.bad}</Status>}</div>
        </li>
      ))}
      <li className="mt-3 flex flex-wrap items-center gap-3 text-sm">{p && <span className="text-muted">{t('trace.at')} {hms(p.t)}</span>}<Provenance id={id} />{d.trend && <Link className="btn ml-auto text-sm" to={`/trends?p=${id}`} onClick={() => open(null)}>{t('trace.trend')}</Link>}<Link className={`btn text-sm ${d.trend ? '' : 'ml-auto'}`} to={`/3d?asset=${a.id}`} onClick={() => { select(a.id); open(null); }}>{t('sys.in3d')}</Link></li>
    </ol>
  );
}
