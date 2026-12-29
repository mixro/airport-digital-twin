import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router';
import { Shell } from './shell';
import { PAGES } from './nav';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { Boundary } from './components/boundary';
import { Page } from './components/ui';
import { Overview } from './pages/Overview';
import { Alarms } from './pages/Alarms';
import { Trends } from './pages/Trends';

const Admin = lazy(() => import('./pages/Admin'));
const Airport3D = lazy(() => import('./pages/Airport3D'));
const Flights = lazy(() => import('./pages/Flights'));
const Traffic = lazy(() => import('./pages/Traffic'));
const Stands = lazy(() => import('./pages/Stands'));
const Pax = lazy(() => import('./pages/Pax'));
const Baggage = lazy(() => import('./pages/Baggage'));
const Electrical = lazy(() => import('./pages/Electrical'));
const Agl = lazy(() => import('./pages/Agl'));
const Navaids = lazy(() => import('./pages/Navaids'));
const Fuel = lazy(() => import('./pages/Fuel'));
const FireSafety = lazy(() => import('./pages/FireSafety'));
const Rescue = lazy(() => import('./pages/Rescue'));
const Hvac = lazy(() => import('./pages/Hvac'));
const Water = lazy(() => import('./pages/Water'));
const Lifts = lazy(() => import('./pages/Lifts'));
const It = lazy(() => import('./pages/It'));
const Energy = lazy(() => import('./pages/Energy'));
const Security = lazy(() => import('./pages/Security'));
const Cargo = lazy(() => import('./pages/Cargo'));
const Assets = lazy(() => import('./pages/Assets'));
const Reports = lazy(() => import('./pages/Reports'));
const Learn = lazy(() => import('./pages/Learn'));
const Simulation = lazy(() => import('./pages/Simulation'));

function Soon({ id, phase }: { id: string; phase: number }) {
  return <Page id={id}><div className="rounded-lg border border-line bg-panel p-6"><h2 className="font-semibold">{t('soon.title')}</h2><p className="mt-1 text-muted">{t('soon.text', { n: phase })}</p></div></Page>;
}
const BUILT: Record<string, React.ReactNode> = { sim: <Simulation />, overview: <Overview />, alarms: <Alarms />, trends: <Trends />, admin: <Admin />, airport3d: <Airport3D />, flights: <Flights />, traffic: <Traffic />, stands: <Stands />, pax: <Pax />, baggage: <Baggage />, electrical: <Electrical />, agl: <Agl />, navaids: <Navaids />, fuel: <Fuel />, fire: <FireSafety />, rescue: <Rescue />, hvac: <Hvac />, water: <Water />, lifts: <Lifts />, it: <It />, energy: <Energy />, security: <Security />, cargo: <Cargo />, assets: <Assets />, reports: <Reports />, learn: <Learn /> };

function Pages() {
  const { pathname } = useLocation();
  return (
    <Boundary key={pathname}>
      <Suspense fallback={<p className="p-6 text-muted" role="status">{t('app.loading')}</p>}>
        <Routes>{PAGES.map((p) => <Route key={p.id} path={p.path} element={BUILT[p.id] ?? <Soon id={p.id} phase={p.phase} />} />)}<Route path="*" element={<Overview />} /></Routes>
      </Suspense>
    </Boundary>
  );
}

export function App() {
  const ready = useTwin((s) => s.snap !== null);
  const error = useTwin((s) => s.error);
  if (error) return <div className="p-6" role="alert"><h1 className="text-lg font-semibold">{t('app.error')}</h1><pre className="my-3 overflow-auto rounded bg-panel p-3 text-sm whitespace-pre-wrap">{error}</pre><button className="btn" onClick={() => { location.href = '/?fresh'; }}>{t('app.restart')}</button></div>;
  if (!ready) return <div className="flex h-dvh items-center justify-center text-muted" role="status">{t('app.loading')}</div>;
  return (
    <BrowserRouter>
      <Shell>
        <Pages />
      </Shell>
    </BrowserRouter>
  );
}
