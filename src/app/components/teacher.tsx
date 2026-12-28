import { useState } from 'react';
import { fromCode, toCode, type Hidden } from '@/learn/faults';
import { cell, fromFile, summary, type ResultFile } from '@/learn/progress';
import { REGISTRY } from '@/seed/registry';
import { WEATHER } from '@/seed/weather';
import { usePrefs } from '@/twin/prefs';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { download } from '../download';
import { startFault } from './exercise';
import { Labeled, nameOf, Section, Status } from './ui';

const targets = (type: string) => [...REGISTRY.assets.values()].filter((a) => REGISTRY.faults.get(type)!.kinds.includes(a.kind));
export function CodeEntry() {
  const [code, setCode] = useState(''), [bad, setBad] = useState(false);
  const go = () => { const h = fromCode(code); if (!h || !REGISTRY.faults.has(h.type) || !REGISTRY.assets.has(h.target) || !WEATHER[h.weather]) { setBad(true); return; } setBad(false); void startFault(null, h); };
  return <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); go(); }}><Labeled label={t('in.code')}><input className="field w-64 max-w-full" name="code" autoComplete="off" spellCheck={false} value={code} onChange={(e) => { setCode(e.target.value); setBad(false); }} /></Labeled><button className="btn btn-on" disabled={!code.trim()}>{t('in.go')}</button>{bad && <span role="alert"><Status tone="warn">{t('in.bad')}</Status></span>}</form>;
}
export function Teacher() {
  const big = usePrefs((s) => s.big), setPref = usePrefs((s) => s.set), toast = useTwin((s) => s.toast), faults = [...REGISTRY.faults.values()];
  const [h, setH] = useState<Hidden>({ type: 'bag_jam', target: 'SRT-1', sev: 1, hour: 9, seed: 2027, weather: 'clear', lead: 15, quiet: true }), put = (p: Partial<Hidden>) => setH({ ...h, ...p }), code = toCode(h);
  const any = () => { const f = faults[Math.floor(Math.random() * faults.length)]!, l = targets(f.type); put({ type: f.type, target: l[Math.floor(Math.random() * l.length)]!.id, seed: 1 + Math.floor(Math.random() * 9998) }); };
  const N = 'field w-full min-w-0', int = (v: string, a: number, b: number) => Math.min(b, Math.max(a, Math.round(Number(v)) || a));
  return (
    <div className="space-y-3">
      <p className="max-w-prose text-sm">{t('in.intro')} <b>{t('lc.honest')}</b></p>
      <Section id="hide" title={t('in.hide')} tools={<button className="btn text-sm" onClick={any}>{t('in.random')}</button>}><p className="mb-2 text-sm text-muted">{t('in.hideT')}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Labeled label={t('ad.faultType')}><select className={N} value={h.type} onChange={(e) => put({ type: e.target.value, target: targets(e.target.value)[0]!.id })}>{faults.map((f) => <option key={f.type} value={f.type}>{t(`system.${f.system}`)}: {t(`fault.${f.type}`)}</option>)}</select></Labeled>
          <Labeled label={t('ad.faultTarget')}><select className={N} value={h.target} onChange={(e) => put({ target: e.target.value })}>{targets(h.type).map((a) => <option key={a.id} value={a.id}>{nameOf(a.id)}</option>)}</select></Labeled>
          <Labeled label={t('sim.hour')}><select className={N} value={h.hour} onChange={(e) => put({ hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{String(i).padStart(2, '0')}:00</option>)}</select></Labeled>
          <Labeled label={t('sim.weather')}><select className={N} value={h.weather} onChange={(e) => put({ weather: e.target.value })}>{Object.keys(WEATHER).map((w) => <option key={w} value={w}>{t(`wx.${w}`)}</option>)}</select></Labeled>
          <Labeled label={t('in.lead')}><input className={N} type="number" min={1} max={120} value={h.lead} onChange={(e) => put({ lead: int(e.target.value, 1, 120) })} /></Labeled>
          <Labeled label={t('sim.seed')}><input className={N} type="number" min={1} max={999999} value={h.seed} onChange={(e) => put({ seed: int(e.target.value, 1, 999999) })} /></Labeled>
          <Labeled label={`${t('sim.extraSev')} ${Math.round(h.sev * 100)} %`}><input className="w-full" type="range" min={0.1} max={1} step={0.1} value={h.sev} onChange={(e) => put({ sev: Number(e.target.value) })} /></Labeled>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-5" checked={h.quiet} onChange={(e) => put({ quiet: e.target.checked })} />{t('in.quiet')}</label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-sm text-muted">{t('in.code')}</span><code className="max-w-full rounded bg-panel2 px-2 py-1 text-base break-all select-all" data-code>{code}</code><button className="btn text-sm" onClick={() => void navigator.clipboard?.writeText(code).then(() => toast(t('in.copied')), () => {})}>{t('in.copy')}</button><button className="btn btn-on text-sm" onClick={() => void startFault(null, h)}>{t('in.start')}</button></div>
        <p className="mt-2 text-xs text-muted">{t('in.codeNote')}</p>
      </Section>
      <Section id="enter" title={t('in.enter')}><CodeEntry /></Section>
      <Class />
      <Section id="show" title={t('in.show')}><p className="mb-2 text-sm text-muted">{t('in.showT')}</p><button className={`btn ${big ? 'btn-on' : ''}`} aria-pressed={big} onClick={() => setPref({ big: !big })}>{t('in.big')}</button></Section>
    </div>);
}
const COLS = ['lessons', 'quiz', 'faults', 'repair', 'shift', 'journeys', 'runs'] as const, HEAD: Record<string, string> = { lessons: 'lc.sum.lessons', quiz: 'lc.sum.quiz', faults: 'lc.sum.faults', repair: 'lc.sum.repair', shift: 'lc.sum.shifts', journeys: 'lc.sum.journeys', runs: 'lc.sum.runs' };
function Class() {
  const [list, setList] = useState<ResultFile[]>([]), [bad, setBad] = useState<string[]>([]);
  const open = async (files: File[]) => { const ok: ResultFile[] = [], no: string[] = []; for (const f of files) { const r = f.size < 1_000_000 ? fromFile(await f.text()) : null; if (r) ok.push(r); else no.push(f.name); } setBad(no); setList((l) => [...l.filter((x) => !ok.some((o) => o.name === x.name)), ...ok].sort((a, b) => a.name.localeCompare(b.name))); };
  const rows = list.map((f) => ({ f, s: summary(f) }));
  const csv = () => download('mr0-class.csv', [[t('in.student'), t('in.date'), ...COLS.map((c) => t(HEAD[c]!)), t('lc.map'), t('in.weak')], ...rows.map(({ f, s }) => [f.name, f.saved.slice(0, 10), ...COLS.map((c) => s[c]), s.score, s.weak ? t(`system.${s.weak}`) : ''])].map((r) => r.map(cell).join(',')).join('\n'), 'text/csv');
  return (
    <Section id="class" title={t('in.class')}><p className="mb-2 text-sm text-muted">{t('in.classT')}</p>
      <div className="flex flex-wrap items-center gap-2"><label className="btn cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-accent"><input type="file" accept="application/json,.json" multiple className="sr-only" onChange={(e) => { void open([...(e.target.files ?? [])]); e.target.value = ''; }} />{t('in.files')}</label>{list.length > 0 && <><button className="btn" onClick={csv}>{t('in.csv')}</button><button className="btn" onClick={() => setList([])}>{t('in.clear')}</button></>}</div>
      {bad.map((n) => <p key={n} role="alert"><Status tone="warn">{t('in.badFile', { n })}</Status></p>)}
      {rows.length > 0 && <div className="mt-3 overflow-x-auto" tabIndex={0}><table className="w-full text-sm" data-class={rows.length}><thead className="text-left text-muted"><tr><th className="cell">{t('in.student')}</th>{COLS.map((c) => <th key={c} className="cell text-right">{t(HEAD[c]!)}</th>)}<th className="cell">{t('lc.map')}</th><th className="cell">{t('in.weak')}</th></tr></thead>
        <tbody>{rows.map(({ f, s }) => <tr key={f.name}><td className="cell font-semibold">{f.name}</td>{COLS.map((c) => <td key={c} className="cell text-right">{s[c]}{c === 'quiz' ? ' %' : ''}</td>)}<td className="cell"><div className="flex items-center gap-2"><span className="h-2 w-24 rounded bg-line" aria-hidden><span className="block h-full rounded bg-accent" style={{ width: `${s.score}%` }} /></span>{s.score} %</div></td><td className="cell">{s.weak ? t(`system.${s.weak}`) : '–'}</td></tr>)}</tbody></table></div>}
    </Section>);
}
