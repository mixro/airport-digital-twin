import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Building2, ChevronDown, Eye, Footprints, Layers, Link2, List, LocateFixed, Map as MapIcon, Minus, Plane, Plus, Radar, ScanLine, Search, TowerControl, X } from 'lucide-react';
import { World } from '@/scene/world';
import { SceneCanvas, stats } from '@/scene/SceneCanvas';
import { VIEWPOINTS, VIEWS, type CamState, type View } from '@/scene/cameras';
import { REGISTRY } from '@/seed/registry';
import { BUILDINGS, STANDS, type Level } from '@/seed/site';
import { useEngineSound } from '../sound';
import { has, t } from '@/i18n';
import { useTwin } from '@/twin/store';
import { usePrefs } from '@/twin/prefs';
import { usePhone } from '../phone';
import { fmt, nameOf } from '../components/ui';
import { AssetPanel } from '../components/asset';

const ICONS: Record<View, typeof Eye> = { overview: Eye, follow: LocateFixed, tower: TowerControl, approach: Plane, walk: Footprints, inside: Building2, xray: ScanLine, under: Radar };
const LAYER_IDS = ['status', 'labels', 'zones'];
const LEVEL_LIST: Level[] = ['L2', 'L1', 'L0', 'B1'];
const KEY = 'mr0-views';
const readSaved = (): { n: string; c: CamState }[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as { n: string; c: CamState }[]; } catch { return []; } };

export default function Airport3D() {
  const [params, setParams] = useSearchParams();
  const [world, setWorld] = useState<World | null>(null);
  useEffect(() => { document.title = `${t('page.airport3d')} · MR0`; const w = new World(); setWorld(w); (window as unknown as { __d3: unknown }).__d3 = { stats, world: w }; return () => { w.dispose(); }; }, []);
  if (!world) return <div className="flex h-full items-center justify-center text-muted" role="status">{t('d3.loading')}</div>;
  return <Hud world={world} params={params} setParams={setParams} />;
}

function Hud({ world, params, setParams }: { world: World; params: URLSearchParams; setParams: ReturnType<typeof useSearchParams>[1] }) {
  const [cam, setCam] = useState<CamState>(world.rig.state);
  const phone = usePhone(), [panel, setPanel] = useState<'layers' | 'list' | null>(null);
  const [show, setShow] = useState({ ...world.show });
  const [map, setMap] = useState(false);
  const [path, setPath] = useState<string[]>([]);
  const [saved, setSaved] = useState(readSaved);
  const selected = useTwin((s) => s.selected), select = useTwin((s) => s.select), toast = useTwin((s) => s.toast);
  const setPref = usePrefs((s) => s.set), sound = usePrefs((s) => s.sound); useEngineSound(world);
  const [fold, setFold] = useState(false);

  // First view from the link
  useEffect(() => {
    world.rig.onChange = () => setCam({ ...world.rig.state });
    const c = params.get('cam'), v = params.get('view') as View | null, l = params.get('lvl') as Level | null, a = params.get('asset'), vp = params.get('vp');
    if (vp && VIEWPOINTS[vp]) world.rig.set(VIEWPOINTS[vp], true);
    if (v && VIEWS.includes(v)) world.rig.set({ view: v, ...(l ? { level: l } : {}) }, true);
    if (c) { const n = c.split(',').map(Number); if (n.length === 8 && n.every(Number.isFinite)) world.rig.set({ tx: n[0]!, tz: n[1]!, dist: n[2]!, yaw: n[3]!, pitch: n[4]!, look: n[5]!, tilt: n[6]!, nm: n[7]! }, true); }
    for (const k of (params.get('show') ?? '').split(',').filter(Boolean)) { world.show[k] = true; setShow({ ...world.show }); }
    if (a) { select(a); if (!c) goTo(world, a); }
    if (innerWidth >= 768 && innerWidth < 1500) setPref({ navIcons: true });
    // The link is read again when it changes, for example by a lesson.
  }, [world, params]); // eslint-disable-line react-hooks/exhaustive-deps
  // A journey can ask for a real passenger or aircraft. The first one that is there now is followed.
  useEffect(() => {
    const bag = params.get('asset')?.startsWith('BG-') ? params.get('asset') : null, f = bag ?? params.get('follow'); if (!bag && f !== 'passenger' && f !== 'aircraft') return;
    let n = 0; const id = setInterval(() => {
      const list = world.items().filter((i) => i.id.startsWith(bag ? 'BG-' : f === 'passenger' ? 'PX-' : 'AC-')), tr = useTwin.getState().snap?.mods.traffic as { flights: Record<string, { st: string }> } | undefined;
      const hit = bag ? list.find((i) => i.id === bag) : f === 'passenger' ? list.find((i) => i.indoor === 'L1') ?? (n > 12 ? list[0] : undefined) : list.find((i) => ['final', 'landed', 'taxiin'].includes(tr?.flights[i.id]?.st ?? '')) ?? list.find((i) => tr?.flights[i.id]?.st.startsWith('taxi')) ?? list[0];
      if (hit) { clearInterval(id); select(hit.id); world.selected = hit.id; world.rig.set({ view: 'follow', ...(bag ? { dist: 16, pitch: 0.7 } : f === 'passenger' ? { dist: 24, pitch: 0.75 } : { dist: 85, pitch: 0.25 }) }); } else if (++n > 20) { clearInterval(id); toast(t(bag ? 'bg.gone' : 'jo.none')); }
    }, 250); return () => clearInterval(id);
  }, [world, params, select, toast]);
  useEffect(() => { world.selected = selected; world.setPath([]); setPath([]); setFold(false); }, [world, selected]);
  useEffect(() => () => useTwin.getState().select(null), []);

  const view = (v: View) => { world.rig.set({ view: v, ...(v === 'under' ? { level: 'B1' as Level } : {}) }); };
  const link = () => {
    const c = world.rig.state, q = new URLSearchParams({ view: c.view, lvl: c.level, cam: [c.tx, c.tz, c.dist, c.yaw, c.pitch, c.look, c.tilt, c.nm].map((x) => Number(x.toFixed(2))).join(',') });
    if (selected) q.set('asset', selected);
    setParams(q, { replace: true });
    void navigator.clipboard?.writeText(`${location.origin}/3d?${q}`).then(() => toast(t('d3.linkOk')), () => toast(`${location.origin}/3d?${q}`));
  };
  const save = () => { const s = [...saved, { n: t('d3.saved', { n: saved.length + 1 }), c: { ...world.rig.state } }].slice(-6); setSaved(s); localStorage.setItem(KEY, JSON.stringify(s)); };
  const isItem = !!selected && !REGISTRY.assets.has(selected);
  const glass = 'rounded-lg border border-line bg-panel/90 shadow-lg backdrop-blur';
  return (
    <div className="absolute inset-0">
      <h1 className="sr-only">{t('page.airport3d')}</h1>
      <SceneCanvas world={world} label={t('d3.canvas')} />

      <div className={`${glass} noscroll absolute top-2 left-2 flex max-w-[calc(100%-1rem)] gap-0.5 overflow-x-auto p-1 md:left-3 md:max-w-[calc(100%-23rem)]`} role="group" aria-label={t('v.label')}>
        {VIEWS.map((v) => { const I = ICONS[v]; return <button key={v} className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded px-2.5 text-sm ${cam.view === v ? 'bg-accent font-semibold text-on-accent' : 'hover:bg-panel2'}`} aria-pressed={cam.view === v} onClick={() => view(v)}><I size={16} aria-hidden />{t(`v.${v}`)}</button>; })}
      </div>

      <div className="absolute top-16 left-2 flex flex-col items-start gap-2 md:left-3">
        <div className={`${glass} flex flex-col p-1`}>
          {([['layers', Layers, 'd3.panel'], ['list', List, 'd3.list']] as const).map(([k, I, l]) => <button key={k} className={`flex h-10 w-10 items-center justify-center rounded ${panel === k ? 'bg-accent text-on-accent' : 'hover:bg-panel2'}`} title={t(l)} aria-label={t(l)} aria-expanded={panel === k} onClick={() => setPanel(panel === k ? null : k)}><I size={18} aria-hidden /></button>)}
          <button className={`flex h-10 w-10 items-center justify-center rounded ${map ? 'bg-accent text-on-accent' : 'hover:bg-panel2'}`} title={t('d3.map')} aria-label={t('d3.map')} aria-pressed={map} onClick={() => setMap(!map)}><MapIcon size={18} aria-hidden /></button>
          <button className="flex h-10 w-10 items-center justify-center rounded hover:bg-panel2" title={t('d3.link')} aria-label={t('d3.link')} onClick={link}><Link2 size={18} aria-hidden /></button>
          <button className="flex h-10 w-10 items-center justify-center rounded hover:bg-panel2" title={t('dia.in')} aria-label={t('dia.in')} onClick={() => world.rig.zoom(0.75)}><Plus size={18} aria-hidden /></button>
          <button className="flex h-10 w-10 items-center justify-center rounded hover:bg-panel2" title={t('dia.out')} aria-label={t('dia.out')} onClick={() => world.rig.zoom(1.33)}><Minus size={18} aria-hidden /></button>
        </div>
        {(cam.view === 'inside' || cam.view === 'walk') && <div className={`${glass} flex flex-col p-1`} role="group" aria-label={t('lv.label')}>{LEVEL_LIST.map((l) => <button key={l} title={t(`lv.${l}`)} aria-pressed={cam.level === l} className={`h-10 w-10 rounded text-sm font-semibold ${cam.level === l ? 'bg-accent text-on-accent' : 'hover:bg-panel2'}`} onClick={() => world.rig.set({ level: l })}>{l}</button>)}</div>}
      </div>

      {panel === 'layers' && (
        <div className={`${glass} absolute top-16 left-16 z-10 max-h-[calc(100%-6rem)] w-64 overflow-y-auto p-3 md:left-18`}>
          <h2 className="mb-1 font-semibold">{t('d3.layers')}</h2>
          {[...LAYER_IDS, ...world.layers.flatMap((l) => (l.overlay ? [l.overlay] : []))].map((l) => <label key={l} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={!!show[l]} onChange={(e) => { world.show[l] = e.target.checked; setShow({ ...world.show }); }} /><span>{t(`ly.${l}`)}{show[l] && has(`ly.help.${l}`) && <span className="block text-xs text-muted">{t(`ly.help.${l}`)}</span>}</span></label>)}
          <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={sound} onChange={(e) => setPref({ sound: e.target.checked })} />{t('d3.sound')}</label>
          <h2 className="mt-3 mb-1 font-semibold">{t('d3.places')}</h2>
          <ul className="grid grid-cols-1 gap-1">{Object.keys(VIEWPOINTS).map((k) => <li key={k}><button className="btn w-full justify-start text-sm" onClick={() => { world.rig.set({ ...VIEWPOINTS[k] }); if (innerWidth < 768) setPanel(null); }}>{t(`vp.${k}`)}</button></li>)}
            {saved.map((s) => <li key={s.n}><button className="btn w-full justify-start text-sm" onClick={() => world.rig.set(s.c)}>{s.n}</button></li>)}</ul>
          <button className="btn btn-on mt-2 text-sm" onClick={save}>{t('d3.save')}</button>
          <p className="mt-3 text-xs text-muted">{t(`d3.help.${cam.view === 'inside' || cam.view === 'xray' || cam.view === 'under' ? 'overview' : cam.view}`)}</p>
        </div>
      )}
      {panel === 'list' && <ListView onPick={(id) => { select(id); goTo(world, id); }} onClose={() => setPanel(null)} className={glass} />}

      {!(phone && panel === 'list') && <SearchBox world={world} className={glass} />}
      {map && <MiniMap world={world} className={glass} />}

      {cam.view === 'approach' && (
        <div className={`${glass} absolute bottom-3 left-1/2 flex w-[min(34rem,calc(100%-1rem))] -translate-x-1/2 flex-wrap items-center gap-3 p-3 text-sm`}>
          <label className="flex min-w-48 flex-1 items-center gap-2">{t('d3.distance')}<input type="range" className="min-w-20 flex-1" min={0} max={10} step={0.05} value={cam.nm} onChange={(e) => world.rig.set({ nm: Number(e.target.value) })} /><b className="w-14 text-right">{fmt(cam.nm, 1)} {t('d3.nm')}</b></label>
          <label className="flex items-center gap-2">{t('d3.runwayEnd')}<select className="field" value={cam.end} onChange={(e) => world.rig.set({ end: e.target.value as '09' | '27' }, true)}><option>09</option><option>27</option></select></label>
          <FlyDown world={world} />
        </div>
      )}
      {cam.view === 'walk' && <Pad world={world} className={glass} />}

      {selected && (
        <aside className={`${glass} absolute z-20 flex flex-col overflow-hidden max-md:inset-x-2 max-md:bottom-2 ${fold ? '' : 'max-md:max-h-[52%]'} md:top-16 md:right-3 md:max-h-[calc(100%-5rem)] md:w-80`} aria-label={t('sel.title')}>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <h2 className="min-w-0 flex-1 truncate font-semibold" title={nameOf(selected)}>{world.item(selected)?.label ?? nameOf(selected)}</h2>
            <button className="btn px-2 md:hidden" aria-label={t('sec.toggle')} aria-expanded={!fold} onClick={() => setFold(!fold)}><ChevronDown size={16} aria-hidden className={fold ? 'rotate-180' : ''} /></button>
            <button className="btn px-2" title={t(isItem ? 'd3.follow' : 'd3.fly')} aria-label={t(isItem ? 'd3.follow' : 'd3.fly')} onClick={() => (isItem ? view('follow') : goTo(world, selected))}><LocateFixed size={16} aria-hidden /></button>
            <button className="btn px-2" aria-label={t('d3.close')} onClick={() => select(null)}><X size={16} aria-hidden /></button>
          </div>
          {!fold && <div className="min-h-0 overflow-y-auto px-3 py-2"><AssetPanel id={selected} path={path.length > 1} onPath={(p) => { world.setPath(p); setPath(p); }} /></div>}
        </aside>
      )}
    </div>
  );
}

/** Moves the camera to an asset, on the right level. */
export function goTo(world: World, id: string) {
  const a = REGISTRY.assets.get(id);
  if (!a) { const i = world.item(id); if (i) world.rig.flyTo(i.x, i.y, i.z, 30); return; }
  const l = a.level;
  if (l && l !== 'EXT' && l !== 'UG' && l !== 'RF') world.rig.set({ view: 'inside', level: l });
  else if (world.rig.state.view === 'inside') world.rig.set({ view: 'overview' });
  world.rig.flyTo(a.pos[0], a.pos[1], a.pos[2], Math.max(...(a.size ?? [4, 4, 4])));
}

function SearchBox({ world, className }: { world: World; className: string }) {
  const [q, setQ] = useState('');
  const select = useTwin((s) => s.select);
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const items = world.items().map((i) => ({ id: i.id, name: i.label }));
    return [...items, ...[...REGISTRY.assets.values()].map((a) => ({ id: a.id, name: nameOf(a.id) }))].filter((x) => x.name.toLowerCase().includes(s) || x.id.toLowerCase().includes(s)).slice(0, 12);
  }, [q, world]);
  const go = (id: string) => { select(id); goTo(world, id); setQ(''); setOpen(false); };
  return (
    <div className="absolute top-16 right-2 z-30 md:top-2 md:right-3">
      <button className={`${className} flex h-12 w-12 items-center justify-center md:hidden`} aria-label={t('d3.search')} aria-expanded={open} onClick={() => setOpen(!open)}><Search size={18} aria-hidden /></button>
      <form className={`${className} ${open ? 'flex' : 'hidden'} w-[min(20rem,calc(100vw-5.5rem))] items-center gap-2 px-2 max-md:absolute max-md:top-0 max-md:right-14 md:flex md:w-80`} role="search" onSubmit={(e) => { e.preventDefault(); if (hits[0]) go(hits[0].id); }}>
        <Search size={16} aria-hidden className="shrink-0 text-muted" />
        <input className="min-h-12 min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={t('d3.search')} aria-label={t('d3.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      {q.trim().length > 1 && <ul className={`${className} absolute right-0 mt-1 max-h-80 w-[min(20rem,calc(100vw-1rem))] overflow-y-auto p-1 max-md:top-14 md:w-80`}>{hits.length ? hits.map((h) => <li key={h.id}><button className="flex min-h-9 w-full items-baseline gap-2 rounded px-2 text-left text-sm hover:bg-panel2" onClick={() => go(h.id)}>{h.name}<span className="ml-auto text-xs text-muted">{h.id}</span></button></li>) : <li className="p-2 text-sm text-muted">{t('d3.none')}</li>}</ul>}
    </div>
  );
}

/** The same assets as a table, for people who cannot use the 3D view. */
function ListView({ onPick, onClose, className }: { onPick: (id: string) => void; onClose: () => void; className: string }) {
  const [q, setQ] = useState('');
  const all = useMemo(() => [...REGISTRY.assets.values()], []);
  const hit = all.filter((a) => `${nameOf(a.id)} ${a.id} ${t(`system.${a.system}`)}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className={`${className} absolute top-16 left-2 z-30 flex max-h-[calc(100%-5rem)] w-[min(36rem,calc(100%-1rem))] flex-col md:left-16`} role="dialog" aria-label={t('d3.listTitle')}>
      <div className="flex items-center gap-2 border-b border-line p-2"><h2 className="flex-1 font-semibold">{t('d3.listTitle')}</h2><button className="btn px-2" aria-label={t('d3.close')} onClick={onClose}><X size={16} aria-hidden /></button></div>
      <div className="flex items-center gap-2 p-2"><input className="field flex-1" autoFocus aria-label={t('d3.search')} placeholder={t('d3.search')} value={q} onChange={(e) => setQ(e.target.value)} /><span className="text-sm text-muted">{t('d3.shown', { n: Math.min(150, hit.length), m: all.length })}</span></div>
      <div className="min-h-0 overflow-y-auto px-2 pb-2"><table className="w-full text-sm"><thead><tr className="text-left text-muted"><th className="cell">{t('al.asset')}</th><th className="cell">{t('d3.system')}</th><th className="cell">{t('d3.level')}</th></tr></thead>
        <tbody>{hit.slice(0, 150).map((a) => <tr key={a.id}><td className="cell"><button className="text-left text-accent underline underline-offset-2" onClick={() => onPick(a.id)}>{nameOf(a.id)}</button></td><td className="cell">{t(`system.${a.system}`)}</td><td className="cell">{a.level ?? 'EXT'}</td></tr>)}</tbody></table></div>
    </div>
  );
}

function FlyDown({ world }: { world: World }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    const h = setInterval(() => { const now = performance.now(), d = ((now - last) / 1000) * (140 / 3600) * 3; last = now; const nm = world.rig.state.nm - d; world.rig.set({ nm: Math.max(0, nm) }); if (nm <= 0) setOn(false); }, 50);
    return () => clearInterval(h);
  }, [on, world]);
  return <button className={`btn text-sm ${on ? 'btn-on' : ''}`} aria-pressed={on} onClick={() => setOn(!on)}>{t('d3.play')}</button>;
}

function Pad({ world, className }: { world: World; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState({ x: 0, y: 0 });
  const put = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } world.rig.pad = { x, y: y * 1.4 }; setK({ x, y }); };
  const end = () => { world.rig.pad = { x: 0, y: 0 }; setK({ x: 0, y: 0 }); };
  useEffect(() => end, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} className={`${className} absolute bottom-3 left-3 h-28 w-28 touch-none`} style={{ borderRadius: 999 }} role="application" aria-label={t('d3.pad')} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); put(e); }} onPointerMove={(e) => { if (e.buttons) put(e); }} onPointerUp={end} onPointerCancel={end}>
    <div className="pointer-events-none absolute h-11 w-11 rounded-full bg-accent" style={{ left: `calc(50% + ${k.x * 32}px - 22px)`, top: `calc(50% - ${k.y * 32}px - 22px)` }} /></div>;
}

function MiniMap({ world, className }: { world: World; className: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((n) => n + 1), 400); return () => clearInterval(h); }, []);
  const s = world.rig.s, orbit = world.rig.orbit, x = orbit ? s.tx : s.view === 'walk' ? s.wx : s.view === 'tower' ? -420 : 0, z = orbit ? s.tz : s.view === 'walk' ? s.wz : s.view === 'tower' ? 652 : 0;
  const click = (e: React.MouseEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); world.rig.set({ ...(orbit ? {} : { view: 'overview' as View }), tx: ((e.clientX - r.left) / r.width) * 4000 - 2000, tz: ((e.clientY - r.top) / r.height) * 1300 - 320 }); };
  return (
    <div className={`${className} absolute right-2 bottom-2 z-10 w-72 max-w-[calc(100%-1rem)] p-1 md:right-auto md:left-16 md:w-96`}>
      <svg viewBox="-2000 -320 4000 1300" className="w-full cursor-crosshair" role="img" aria-label={t('d3.map')} onClick={click}>
        <rect x={-1800} y={-30} width={3600} height={60} fill="var(--muted)" /><rect x={-1810} y={168} width={3620} height={24} fill="var(--line)" /><rect x={-960} y={268} width={2110} height={24} fill="var(--line)" /><rect x={-405} y={322} width={840} height={290} fill="var(--line)" />
        {BUILDINGS.map((b) => <rect key={b.id} x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill="var(--off)" />)}
        {STANDS.map((q) => <circle key={q.id} cx={q.nose[0] - q.heading[0] * 25} cy={q.nose[1] - q.heading[1] * 25} r={9} fill="var(--muted)" />)}
        {world.items().filter((i) => !i.minor).map((i) => <circle key={i.id} cx={i.x} cy={i.z} r={22} fill="var(--accent)" />)}
        <circle cx={x} cy={z} r={34} fill="none" stroke="var(--warn)" strokeWidth={12} />
        {orbit && <line x1={x} y1={z} x2={x + Math.sin(s.yaw) * 160} y2={z + Math.cos(s.yaw) * 160} stroke="var(--warn)" strokeWidth={12} />}
      </svg>
    </div>
  );
}
