import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { BellRing, CircleGauge, Menu, Moon, PanelLeftClose, PanelLeftOpen, Pause, Play, StepForward, Sun, X } from 'lucide-react';
import { NAV, PAGES } from './nav';
import { has, t } from '@/i18n';
import { control, useTwin } from '@/twin/store';
import { usePrefs, type Level } from '@/twin/prefs';
import { hms, utcHms } from '@/engine/time';
import { ROLES } from '@/seed/permissions';
import type { Role } from '@/engine/types';
import { fmt, Status } from './components/ui';
import { useEventSound } from './sound';
import { useCardLabels, useLow } from './phone';
import { showInRow } from './components/tabs';
import { SimBar } from './components/simbar';
import { GlossCard } from './components/rich';
import { ShiftTalk } from './components/shift';
import { LessonPlayer } from './components/lesson';
import { useAlarmCount } from './components/status';
import { WhyDialog } from './components/why';
import { TraceDialog } from './components/trace';
import './components/panels';

const SPEEDS = [1, 2, 5, 10, 20, 50, 100];
let lastSpeed = 1;
const setSpeed = (speed: number) => { if (speed > 0) lastSpeed = speed; void control({ op: 'speed', speed }); };

function SpeedButtons({ wrap }: { wrap?: boolean }) {
  const speed = useTwin((s) => s.snap?.speed ?? 0);
  const b = 'min-h-9 min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded border border-line px-2 text-sm font-semibold';
  return (
    <div role="group" aria-label={t('speed.label')} className={`flex gap-1 ${wrap ? 'flex-wrap' : ''}`}>
      <button className={`${b} flex items-center`} aria-label={t(speed === 0 ? 'speed.run' : 'speed.pause')} onClick={() => setSpeed(speed === 0 ? lastSpeed : 0)}>{speed === 0 ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}</button>
      <button className={`${b} flex items-center`} title={t('speed.stepHelp')} aria-label={t('speed.step')} onClick={() => { setSpeed(0); void control({ op: 'step', seconds: 1 }); }}><StepForward size={16} aria-hidden /></button>
      {SPEEDS.map((s) => <button key={s} className={`${b} ${speed === s ? 'border-accent bg-accent text-on-accent' : ''}`} aria-pressed={speed === s} onClick={() => setSpeed(s)}>×{s}</button>)}
    </div>
  );
}
function Clock() {
  const time = useTwin((s) => Math.floor(s.snap?.t ?? 0));
  return <div className="whitespace-nowrap tabular-nums" data-testid="clock" data-t={time}><b>{hms(time)}</b> <span className="hidden text-muted sm:inline">{t('clock.local')}</span> <span className="ml-1 hidden text-muted md:inline">{utcHms(time)} {t('clock.utc')}</span></div>;
}
function SpeedMenu() {
  const [open, setOpen] = useState(false);
  const speed = useTwin((s) => s.snap?.speed ?? 0);
  const time = useTwin((s) => Math.floor(s.snap?.t ?? 0));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', f);
    return () => window.removeEventListener('pointerdown', f);
  }, [open]);
  return (
    <div className="relative 2xl:hidden" ref={ref}>
      <button className="btn btn-on text-sm" aria-expanded={open} aria-label={`${t('speed.label')} ${speed === 0 ? t('speed.pause') : `×${speed}`}`} onClick={() => setOpen(!open)}><CircleGauge size={16} aria-hidden />{speed === 0 ? <Pause size={14} aria-hidden /> : `×${speed}`}</button>
      {open && <div className="absolute right-0 z-40 mt-2 w-60 rounded-lg pointer-coarse:w-[17rem] border border-line bg-panel p-3 shadow-xl"><SpeedButtons wrap /><div className="mt-2 text-sm text-muted">{hms(time)} {t('clock.local')}<br />{utcHms(time)} {t('clock.utc')}</div></div>}
    </div>
  );
}
function NavItems({ icons, onPick }: { icons: boolean; onPick?: () => void }) {
  return (
    <>{NAV.map((g) => (
      <div key={g.id} className="mb-2">
        {icons ? <hr className="mx-2 my-2 border-line" /> : <h2 className="px-3 pt-1 text-xs font-semibold text-muted">{t(`group.${g.id}`)}</h2>}
        <ul>{g.pages.map((p) => (
          <li key={p.id}><NavLink to={p.path} end title={icons ? t(`page.${p.id}`) : undefined} aria-label={icons ? t(`page.${p.id}`) : undefined} onClick={onPick}
            className={({ isActive }) => `mx-2 flex min-h-9 items-center gap-2 rounded px-2 text-sm ${icons ? 'justify-center' : ''} ${isActive ? 'bg-accent font-semibold text-on-accent' : 'hover:bg-panel2'}`}>
            <p.icon size={18} aria-hidden />{!icons && t(`page.${p.id}`)}</NavLink></li>
        ))}</ul>
      </div>
    ))}</>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const { theme, role, level, navIcons, big, set } = usePrefs();
  const { active: alarms, worst } = useAlarmCount();
  useEventSound(); useCardLabels();
  const low = useLow(), icons = navIcons || low, bar = useRef<HTMLDivElement>(null);
  const slow = useTwin((s) => (s.snap && s.snap.speed > 0 && s.snap.realSpeed < s.snap.speed * 0.8 ? s.snap.realSpeed : 0));
  const toasts = useTwin((s) => s.toasts);
  const loc = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.dataset.big = big ? '1' : ''; }, [theme, big]);
  useEffect(() => { main.current?.scrollTo(0, 0); showInRow(bar.current, bar.current?.querySelector('[aria-current="page"]')); }, [loc.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [drawer]);
  const wide = loc.pathname === '/3d';
  return (
    <div className="flex h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:p-2 focus:text-on-accent">{t('nav.skip')}</a>
      <header className="noprint relative z-30 flex min-h-14 pt-[env(safe-area-inset-top)] items-center gap-2 border-b border-line bg-panel px-2 md:gap-4 md:px-4">
        <button className="btn border-transparent px-2 md:hidden" aria-label={t('nav.menu')} onClick={() => setDrawer(true)}><Menu size={22} aria-hidden /></button>
        <div className="brand min-w-0 leading-tight"><b className="hidden truncate sm:inline">{t('app.name')} </b><b className="text-accent">{t('app.code')}</b><div className="hidden text-xs text-muted lg:block">{t('app.sim')}</div></div>
        <Clock />
        {slow > 0 && <span className="hidden text-sm text-warn lg:inline">⚠ {t('speed.slow', { v: fmt(slow, 0) })}</span>}
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden 2xl:block"><SpeedButtons /></div>
          <SpeedMenu />
          <NavLink to="/alarms" data-header-alarms={alarms} className="flex min-h-9 items-center gap-1 rounded px-2 hover:bg-panel2" aria-label={`${t('top.alarms')}: ${alarms}`}>
            {alarms === 0 ? <><BellRing size={18} aria-hidden /><span className="font-semibold">0</span></> : <Status tone={worst === 1 ? 'crit' : worst === 2 ? 'warn' : 'info'}>{alarms}</Status>}
          </NavLink>
          <select className="field hidden text-sm lg:block" aria-label={t('top.level')} value={level} onChange={(e) => set({ level: Number(e.target.value) as Level })}>{[1, 2, 3].map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}</select>
          <select className="field hidden text-sm lg:block" aria-label={t('top.role')} value={role} onChange={(e) => set({ role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
          <button className="btn border-transparent px-2" aria-label={t('top.theme')} onClick={() => set({ theme: theme === 'dark' ? 'light' : 'dark' })}>{theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}</button>
        </div>
      </header>
      <SimBar />
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <ShiftTalk />
        <LessonPlayer />
        <nav aria-label={t('nav.main')} className={`noprint hidden shrink-0 overflow-y-auto border-r border-line bg-panel py-2 md:block ${icons ? 'w-14' : 'w-56'}`}>
          {!low && <button className="mx-2 mb-1 flex min-h-9 items-center gap-2 rounded px-2 text-sm hover:bg-panel2" onClick={() => set({ navIcons: !navIcons })} aria-label={t(navIcons ? 'nav.grow' : 'nav.shrink')}>{navIcons ? <PanelLeftOpen size={18} aria-hidden /> : <><PanelLeftClose size={18} aria-hidden />{t('nav.shrink')}</>}</button>}
          <NavItems icons={icons} />
        </nav>
        <main id="main" ref={main} tabIndex={-1} className={`min-h-0 min-w-0 flex-1 outline-none ${wide ? 'relative overflow-hidden' : 'overflow-x-hidden overflow-y-auto'}`}>
          {wide ? children : <div className="flex min-h-full flex-col"><div className="flex-1">{children}</div><footer className="border-t border-line px-4 py-3 text-xs text-muted">{t('app.limits')}</footer></div>}
        </main>
      </div>
      <nav aria-label={t('nav.main')} className="noprint flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
        <div ref={bar} className="swipe noscroll flex min-w-0 flex-1 overflow-x-auto">
          {PAGES.map((p) => <NavLink key={p.id} to={p.path} end className={({ isActive }) => `flex min-h-14 min-w-[4.1rem] flex-col items-center justify-center gap-0.5 px-1 text-xs ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}><p.icon size={20} aria-hidden /><span className="whitespace-nowrap">{t(has(`short.${p.id}`) ? `short.${p.id}` : `page.${p.id}`)}</span></NavLink>)}
        </div>
        <button className="flex min-h-14 w-16 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-line text-xs" onClick={() => setDrawer(true)}><Menu size={20} aria-hidden />{t('nav.more')}</button>
      </nav>
      <GlossCard />
      {drawer && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <div className="w-72 max-w-[85vw] overflow-y-auto bg-panel py-2">
            <div className="mb-2 flex items-center justify-between px-3"><b>{t('app.name')}</b><button autoFocus className="btn border-transparent px-2" aria-label={t('nav.close')} onClick={() => setDrawer(false)}><X size={20} aria-hidden /></button></div>
            <div className="mb-2 grid grid-cols-2 gap-2 px-3">
              <select className="field text-sm" aria-label={t('top.level')} value={level} onChange={(e) => set({ level: Number(e.target.value) as Level })}>{[1, 2, 3].map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}</select>
              <select className="field text-sm" aria-label={t('top.role')} value={role} onChange={(e) => set({ role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
            </div>
            <NavItems icons={false} onPick={() => setDrawer(false)} />
          </div>
          <button className="flex-1 bg-black/60" aria-label={t('nav.close')} onClick={() => setDrawer(false)} />
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed top-16 right-3 z-40 flex max-w-[90vw] flex-col gap-2">{toasts.map((x) => <div key={x.id} className="rounded border border-line bg-panel px-3 py-2 shadow-lg">{x.bad ? <Status tone="warn">{x.text}</Status> : x.text}</div>)}</div>
      <WhyDialog />
      <TraceDialog />
    </div>
  );
}
