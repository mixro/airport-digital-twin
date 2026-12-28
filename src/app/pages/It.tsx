import { AlarmList } from '../components/alarms';
import { BreakIt, NetDiagram, Programs, RadioTime, UpdateTracker, useIt } from '../components/it';
import { Screens, usePax } from '../components/pax';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Status, Tile } from '../components/ui';
import { APPS, AREAS } from '@/seed/it';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function It() {
  const s = useIt(), px = usePax(), stale = useTwin((x) => Object.values(x.snap?.points ?? {}).filter((p) => p.q === 'stale').length), n = useTwin((x) => x.snap?.points['AODB-1.updates']?.v ?? 0); if (!s) return <Page id="it">{null}</Page>;
  const apps = APPS.filter((a) => s.app[a.id]!.st === 'up').length, areas = AREAS.filter((a) => s.sw[a.id]!.up).length;
  return (
    <Page id="it">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('nt.apps')} value={`${apps} / ${APPS.length}`} tone={apps < APPS.length ? 'crit' : 'ok'} sub={t('nt.appsSub')} /><Tile label={t('nt.net')} value={`${areas} / ${AREAS.length}`} tone={areas < AREAS.length ? 'crit' : 'ok'} sub={t('nt.netSub')} />
        <Tile label={t('nt.updates')} value={fmt(n, 0)} sub={t('nt.updatesSub')} /><Tile label={t('nt.stale')} value={fmt(stale, 0)} tone={stale > 5 ? 'warn' : 'ok'} sub={t('nt.staleSub')} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('nt.diagram')}><p className="mb-1 text-sm text-muted">{t('nt.diagHelp')}</p><NetDiagram /></Section><Section id="track" title={t('nt.track')}><UpdateTracker /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Section id="break" title={t('nt.break')}><BreakIt /></Section><Selected systems={['it']} first="AODB-1" /></div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="screens" title={t('nt.screenNow')}>{px && <p className="mb-2"><Status tone={px.link ? 'ok' : 'warn'}>{px.link ? t('nt.screenOk') : t('nt.screenOld', { n: Math.floor(px.age / 60) })}</Status></p>}<Screens rows={7} /></Section>
        <Section id="programs" title={t('nt.apps')}><Programs /></Section><Section id="radio" title={t('nt.radio')}><RadioTime /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.traffic'), ids: ['SW-C1.traffic', 'SW-C2.traffic', 'SW-T.traffic'] }, { name: t('point.cpu'), ids: ['SRV-1.cpu', 'SRV-2.cpu'] }, { name: t('point.answer'), ids: APPS.map((a) => `${a.id}.answer`) }, { name: t('point.inlet'), ids: ['SRV-1.inlet'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="it" /></Section>
      </div>
    </Page>
  );
}
