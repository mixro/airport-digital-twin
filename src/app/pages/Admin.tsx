import { useState } from 'react';
import { Labeled, nameOf, Page, Section } from '../components/ui';
import { control, query, send, useTwin } from '@/twin/store';
import { usePrefs, type Level } from '@/twin/prefs';
import { REGISTRY } from '@/seed/registry';
import { EventTable } from '../components/events';
import { PERMISSIONS, ROLES } from '@/seed/permissions';
import { WEATHER } from '@/seed/weather';
import { hm } from '@/engine/time';
import { t } from '@/i18n';
import type { Role } from '@/engine/types';

export function download(name: string, text: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** The rights table comes from the same list that the engine checks. */
function Rights() {
  return (
    <div className="text-sm"><p className="mb-2 text-muted">{t('ad.rightsHelp')}</p>
      <div className="max-h-96 overflow-auto" tabIndex={0}><table><thead className="sticky top-0 bg-panel text-muted"><tr><th className="cell">{t('ad.command')}</th>{ROLES.map((r) => <th key={r} className="cell">{t(`role.${r}`)}</th>)}</tr></thead>
        <tbody>{Object.entries(PERMISSIONS).map(([k, who]) => <tr key={k}><td className="cell first-letter:uppercase">{t(`cmd.${k}`)}</td>{ROLES.map((r) => <td key={r} className="cell">{who.includes(r) ? <b className="text-ok">{t('ad.yes')}</b> : <span className="text-muted">{t('ad.no')}</span>}</td>)}</tr>)}</tbody></table></div></div>
  );
}
function CommandLog() {
  const list = useTwin((s) => s.events).filter((e) => e.kind === 'command').slice(-40).reverse();
  return list.length ? <div className="max-h-72 overflow-auto" tabIndex={0}><EventTable events={list} /></div> : <p className="text-sm text-muted">{t('ad.noCommands')}</p>;
}
export default function Admin() {
  const snap = useTwin((s) => s.snap)!;
  const toast = useTwin((s) => s.toast);
  const prefs = usePrefs();
  const [seed, setSeed] = useState(snap.cfg.seed);
  const [hour, setHour] = useState(6);
  const [wx, setWx] = useState(snap.cfg.weather);
  const [traffic, setTraffic] = useState(1);
  const [back, setBack] = useState<number | null>(null);
  const faults = [...REGISTRY.faults.values()];
  const [ft, setFt] = useState(faults[0]!.type);
  const targets = [...REGISTRY.assets.values()].filter((a) => REGISTRY.faults.get(ft)!.kinds.includes(a.kind));
  const [target, setTarget] = useState('');
  const [sev, setSev] = useState(1);
  const [delay, setDelay] = useState(0);
  const times = snap.snapTimes;
  return (
    <Page id="admin">
      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="session" title={t('ad.session')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Labeled label={t('ad.seed')} help={t('ad.seedHelp')}><input className="field" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></Labeled>
            <Labeled label={t('ad.start')}><select className="field" value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hm(h * 3600)}</option>)}</select></Labeled>
            <Labeled label={t('ad.weather')}><select className="field" value={wx} onChange={(e) => setWx(e.target.value)}>{Object.keys(WEATHER).map((w) => <option key={w} value={w}>{t(`wx.${w}`)}</option>)}</select></Labeled>
            <Labeled label={`${t('ad.traffic')}: ${Math.round(traffic * 100)} %`}><input type="range" min={0.4} max={1.4} step={0.1} value={traffic} onChange={(e) => setTraffic(Number(e.target.value))} /></Labeled>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-on" onClick={() => void control({ op: 'reset', cfg: { seed, startLocalHour: hour, traffic, weather: wx } })}>{t('ad.reset')}</button>
            <button className="btn" onClick={() => void query<string>({ q: 'export' }).then((j) => download('mr0-session.json', j))}>{t('ad.export')}</button>
            <label className="btn cursor-pointer focus-within:outline-3">{t('ad.import')}<input type="file" accept="application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((json) => control({ op: 'import', json })).then((ok) => toast(t(ok ? 'ad.importOk' : 'ad.importBad'), !ok)); e.target.value = ''; }} /></label>
            <button className="btn" onClick={() => void send('weather.set', undefined, { preset: wx })}>{t('ad.setWeather')}</button>
          </div>
        </Section>
        <Section id="rewind" title={t('ad.rewind')}>
          <p className="mb-2 text-sm text-muted">{t('ad.rewindHelp')}</p>
          {times.length > 0 && <div className="flex flex-wrap items-end gap-3"><Labeled label={`${t('ad.rewindTo')} ${hm(back ?? snap.t)}`}><input type="range" className="w-64" min={times[0]} max={snap.t} step={60} value={back ?? snap.t} onChange={(e) => setBack(Number(e.target.value))} /></Labeled>
            <button className="btn" disabled={back === null} onClick={() => { void control({ op: 'rewind', t: back! }); setBack(null); }}>{t('ad.rewindBtn')}</button></div>}
        </Section>
        <Section id="faults" title={t('ad.faults')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Labeled label={t('ad.faultType')}><select className="field" value={ft} onChange={(e) => { setFt(e.target.value); setTarget(''); }}>{faults.map((f) => <option key={f.type} value={f.type}>{t(`system.${f.system}`)}: {t(`fault.${f.type}`)}</option>)}</select></Labeled>
            <Labeled label={t('ad.faultTarget')}><select className="field" value={target || targets[0]?.id} onChange={(e) => setTarget(e.target.value)}>{targets.map((a) => <option key={a.id} value={a.id}>{nameOf(a.id)} ({a.id})</option>)}</select></Labeled>
            <Labeled label={`${t('ad.severity')}: ${Math.round(sev * 100)} %`}><input type="range" min={0.1} max={1} step={0.1} value={sev} onChange={(e) => setSev(Number(e.target.value))} /></Labeled>
            <Labeled label={t('ad.delay')}><input className="field" type="number" min={0} max={600} value={delay} onChange={(e) => setDelay(Number(e.target.value))} /></Labeled>
          </div>
          <button className="btn btn-on mt-3" onClick={() => void send('fault.add', target || targets[0]?.id, { type: ft, severity: sev, delay: delay * 60 })}>{t('ad.faultStart')}</button>
          <h3 className="mt-4 mb-1 font-semibold">{t('ad.faultRunning')}</h3>
          {snap.faults.length === 0 && <p className="text-sm text-muted">{t('ad.noFaults')}</p>}
          <ul>{snap.faults.map((f) => <li key={f.id} className="flex flex-wrap items-center gap-2 border-b border-line py-1 text-sm">{nameOf(f.target)}: {t(f.work ? 'mt.planned' : `fault.${f.type}`)}{!f.active && ` (${hm(f.start)})`}<button className="btn ml-auto text-sm" onClick={() => void send('fault.clear', f.target, { type: f.type })}>{t('ad.repair')}</button></li>)}</ul>
          {snap.hiddenFaults > 0 && <p className="mt-2 text-sm text-muted">{t('ad.hidden', { n: snap.hiddenFaults })}</p>}
        </Section>
        <Section id="commands" title={t('ad.commands')}><CommandLog /></Section>
        <Section id="roles" title={t('ad.roles')}>
          <p className="mb-3 text-sm text-muted">{t('ad.rolesHelp')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Labeled label={t('top.role')}><select className="field" value={prefs.role} onChange={(e) => prefs.set({ role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select></Labeled>
            <Labeled label={t('top.level')}><select className="field" value={prefs.level} onChange={(e) => prefs.set({ level: Number(e.target.value) as Level })}>{[1, 2, 3].map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}</select></Labeled>
            <Labeled label={t('ad.quality')}><select className="field" value={prefs.quality} onChange={(e) => prefs.set({ quality: e.target.value as typeof prefs.quality })}>{['auto', 'low', 'medium', 'high'].map((q) => <option key={q} value={q}>{t(`qual.${q}`)}</option>)}</select></Labeled>
            <Labeled label={t('ad.language')}><select className="field"><option>{t('ad.english')}</option></select></Labeled>
            <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={prefs.big} onChange={(e) => prefs.set({ big: e.target.checked })} />{t('ad.big')}</label>
          </div>
        </Section>
        <Section id="rights" title={t('ad.rights')} className="xl:col-span-2"><Rights /></Section>
      </div>
    </Page>
  );
}
