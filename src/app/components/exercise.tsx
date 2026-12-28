import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Box, MapPin, Search } from 'lucide-react';
import { EXERCISE, marks, mix, type Hidden } from '@/learn/faults';
import { useLearn } from '@/learn/store';
import { REGISTRY } from '@/seed/registry';
import { control, send } from '@/twin/store';
import { t } from '@/i18n';
import { Frame } from './frame';
import { Repair } from './repair';
import { Rich } from './rich';
import { Labeled, nameOf, Status } from './ui';
import { useWhy } from './why';

/** Starts a new day with one hidden fault, and lets it run until the call comes. */
export async function startFault(id: string | null, h: Hidden) {
  const { set } = useLearn.getState();
  set({ ex: { id, h, hints: 0, where: '', what: '', do: '', ready: false }, lesson: null, journey: null, folded: false }); useWhy.setState({ locked: true, id: null });
  await control({ op: 'reset', cfg: { seed: h.seed, startLocalHour: h.hour, traffic: 1, weather: h.weather } });
  await send('fault.add', h.target, { type: h.type, severity: h.sev, hidden: true, quiet: h.quiet }, 'admin');
  await control({ op: 'step', seconds: h.lead * 60 }); await control({ op: 'speed', speed: 1 });
  const now = useLearn.getState().ex; if (now?.h === h) set({ ex: { ...now, ready: true } });
}
export const startExercise = (id: string) => { const e = EXERCISE.get(id)!; return startFault(id, { type: e.type, target: e.target, sev: 1, hour: e.hour, seed: 2027, weather: e.weather ?? 'clear', lead: e.lead, quiet: e.level > 1 }); };
/** Answers to choose from when an instructor made the exercise: the right one and five others. */
function others(h: Hidden) {
  const F = [...REGISTRY.faults.values()], kinds = new Set(F.flatMap((f) => f.kinds)), word = h.type + h.target + h.seed;
  return { where: mix([h.target, ...mix([...REGISTRY.assets.values()].filter((a) => a.id !== h.target && kinds.has(a.kind)).map((a) => a.id), word).slice(0, 5)], `${word}w`), what: mix([h.type, ...mix(F.map((f) => f.type).filter((x) => x !== h.type), word).slice(0, 5)], `${word}f`) };
}
export function ExercisePlayer() {
  const ex = useLearn((s) => s.ex)!, set = useLearn((s) => s.set), nav = useNavigate(), E = ex.id ? EXERCISE.get(ex.id) : undefined, { h } = ex, open = ex.sent === undefined;
  useEffect(() => { useWhy.setState({ locked: open }); return () => useWhy.setState({ locked: false }); }, [open]);
  const opt = useMemo(() => (E ? { where: mix([E.target, ...E.where], `${E.id}w`), what: mix([E.type, ...E.what], `${E.id}f`), do: mix(['r', 'x', 'y'], `${E.id}d`) } : { ...others(h), do: [] as string[] }), [E, h]);
  const put = (p: Partial<typeof ex>) => set({ ex: { ...ex, ...p } }), max = E ? 2 : 1;
  const leave = (tab: string) => { void send('fault.clear', h.target, { type: h.type }, 'admin'); set({ ex: null }); void nav(`/learn?tab=${tab}`); };
  const right = { where: ex.where === h.target, what: ex.what === h.type, do: E ? ex.do === 'r' : ex.where === h.target && ex.what === h.type };
  const answer = () => {
    const m = marks({ where: right.where, what: right.what, first: right.do, hints: ex.hints }); put({ sent: m });
    if (ex.id) { const old = useLearn.getState().faults, was = old[ex.id]; set({ faults: { ...old, [ex.id]: { best: Math.max(m, was?.best ?? 0), n: (was?.n ?? 0) + 1, at: new Date().toISOString() } } }); }
  };
  const Q: [k: 'where' | 'what' | 'do', label: string, text: (v: string) => string, ok: string][] = [['where', 'ff.where', nameOf, h.target], ['what', 'ff.what', (v) => t(`fault.${v}`), h.type], ...(E ? [['do', 'ff.first', (v: string) => t(`ff.${E.id}.${v}`), 'r'] as ['do', string, (v: string) => string, string]] : [])];
  if (ex.repair && E?.kit) return <Frame label={t('kit.title')} title={t(`kit.${E.kit}`)} sub={t('kit.title')} icon={Search} leave={t('ff.end')} onLeave={() => leave('faults')} data={{ 'data-kit': E.kit }}><Repair kit={E.kit} onEnd={() => leave('faults')} /></Frame>;
  return (
    <Frame label={t('ff.title')} title={E ? t(`ff.${E.id}`) : t('ff.hidden')} sub={t('ff.title')} icon={Search} leave={t('ff.leave')} onLeave={() => leave(E ? 'faults' : 'teacher')} data={{ 'data-ex': ex.id ?? 'code', 'data-ready': ex.ready, 'data-marks': ex.sent ?? '' }}
      foot={!ex.ready ? undefined : open ? <><button className="btn text-sm" disabled={ex.hints >= max} onClick={() => put({ hints: ex.hints + 1 })}>{t('ff.hint')}</button><button className="btn btn-on text-sm" disabled={Q.some(([k]) => !ex[k])} onClick={answer}>{t('ff.answer')}</button></>
        : <><button className="btn text-sm" onClick={() => leave(E ? 'faults' : 'teacher')}>{t('ff.end')}</button>{E?.kit && <button className="btn btn-on text-sm" onClick={() => put({ repair: true })}>{t('kit.title')}</button>}</>}>
      {!ex.ready ? <><p role="status">{t('ff.loading')}…</p><button className="btn text-sm" onClick={() => void startFault(ex.id, h)}>{t('ff.again')}</button></> : <>
        <div className="rounded border-l-4 border-accent bg-panel2 p-2"><b className="block text-xs text-muted">{t('ff.callT')}</b>{E ? <Rich>{t(`ff.${E.id}.call`)}</Rich> : t('ff.hiddenCall')}</div>
        {open && E && <button className="btn text-sm" onClick={() => void nav(E.go)}><MapPin size={16} aria-hidden />{t('ff.page')}</button>}
        {Array.from({ length: ex.hints }, (_, i) => <p key={i} className="border-l-2 border-warn pl-2"><b>{t('ff.hintN', { n: i + 1 })}:</b> {E ? t(`ff.${E.id}.h${i + 1}`) : t('in.hint', { s: t(`system.${REGISTRY.faults.get(h.type)!.system}`) })}</p>)}
        {!open && <p className="text-lg font-semibold" role="status"><Status tone={ex.sent! >= 60 ? 'ok' : 'warn'}>{t('ff.marks', { n: ex.sent! })}</Status></p>}
        {Q.map(([k, label, text, ok]) => (
          <div key={k} data-q={k}>{open ? k === 'do' ? <fieldset className="grid gap-1.5"><legend className="mb-1 text-muted">{t(label)}</legend>{opt.do.map((v) => <button key={v} className={`btn h-auto min-h-9 justify-start py-1.5 text-left whitespace-normal ${ex.do === v ? 'btn-on' : ''}`} aria-pressed={ex.do === v} data-v={v} onClick={() => put({ do: v })}>{text(v)}</button>)}</fieldset>
            : <Labeled label={t(label)}><select className="field w-full" value={ex[k]} onChange={(e) => put({ [k]: e.target.value })}><option value="" disabled>{t('ff.choose')}</option>{opt[k].map((v) => <option key={v} value={v}>{text(v)}</option>)}</select></Labeled>
            : <div className="border-b border-line pb-2"><div className="text-muted">{t(label)}</div><div>{text(ex[k])}</div>{right[k] ? <Status tone="ok">{t('ff.right')}</Status> : <><Status tone="warn">{t('ff.wrong')}</Status> <b>{text(ok)}</b></>}</div>}</div>))}
        {!open && <><div><h3 className="font-semibold">{t('ff.whyT')}</h3><p>{E ? <Rich>{t(`ff.${E.id}.why`)}</Rich> : t('ff.hiddenWhy', { fault: t(`fault.${h.type}`), asset: nameOf(h.target) })}</p></div>
          <button className="btn text-sm" onClick={() => void nav(`/3d?asset=${encodeURIComponent(h.target)}`)}><Box size={16} aria-hidden />{t('ff.show')}</button>{E?.kit && <p className="text-muted">{t('ff.kit')}</p>}</>}
      </>}
    </Frame>
  );
}
