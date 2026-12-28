import { AlarmList } from '../components/alarms';
import { CameraWall, ControlRoom, Gates, Lanes, SecurityEvents, SecurityMap, useSecurity } from '../components/security';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { CAMERAS } from '@/seed/security';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Security() {
  const s = useSecurity(), pts = useTwin((x) => x.snap?.points); if (!s) return <Page id="security">{null}</Page>;
  const wait = Math.max(pts?.['SEC-W.wait']?.v ?? 0, pts?.['SEC-E.wait']?.v ?? 0), calls = Object.keys(s.calls).length, cams = pts?.['SCR-1.cameras']?.v ?? 12, free = Object.values(s.p).filter((p) => !p.call).length;
  return (
    <Page id="security">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('sc.wait')} value={t('sc.min', { n: fmt(wait, 0) })} tone={wait > 20 ? 'crit' : wait > 10 ? 'warn' : 'ok'} sub={t('sc.waitSub')} /><Tile label={t('sc.calls')} value={calls || t('sc.allQuiet')} tone={calls ? 'crit' : 'ok'} sub={t('sc.patrols', { n: free })} />
        <Tile label={t('sc.cams')} value={`${fmt(cams, 0)} / ${CAMERAS.length}`} tone={cams < CAMERAS.length ? 'warn' : 'ok'} sub={t('point.cameras')} /><Tile label={t('sc.staff')} value={t('sc.min', { n: fmt(s.staff.wait, 0) })} tone={s.staff.wait > 10 ? 'warn' : 'ok'} sub={t('sc.staffSub', { n: fmt(s.staff.q, 0) })} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="map" title={t('sc.map')}><p className="mb-1 text-sm text-muted">{t('sc.mapHelp')}</p><SecurityMap /></Section><Section id="cameras" title={t('sc.cameras')}><CameraWall /></Section><Section id="lanes" title={t('sc.lanes')}><Lanes /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Section id="room" title={t('sc.room')}><ControlRoom /></Section><Section id="events" title={t('sc.events')}><SecurityEvents /></Section><Selected systems={['security']} first="DR-1" /></div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="gates" title={t('sc.gates')}><Gates /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.queue'), ids: ['SEC-W.queue', 'SEC-E.queue', 'STF-1.queue'] }, { name: t('sc.gates'), ids: ['VG-1.wait', 'VG-2.wait'] }, { name: t('point.trays'), ids: ['SEC-L01.trays', 'SEC-L05.trays', 'SEC-L06.trays', 'SEC-L10.trays'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="security" /></Section>
      </div>
    </Page>
  );
}
