import { AlarmList } from '../components/alarms';
import { EffectTable, Machines, useFire, useMachineFaults, ZoneMap, ZoneTable } from '../components/fire';
import { Selected, TrendBlock } from '../components/system';
import { fmt, nameOf, Page, Section, Tile } from '../components/ui';
import { FZONE } from '@/seed/fire';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function FireSafety() {
  const s = useFire(), sel = useTwin((x) => x.selected), bad = useMachineFaults(), pts = useTwin((x) => x.snap?.points); if (!s) return <Page id="fire">{null}</Page>;
  const z = Object.values(s.z), alarms = z.filter((x) => x.st === 'alarm').length, checks = z.filter((x) => x.st === 'check').length, zone = FZONE.has(sel ?? '') ? sel! : (Object.keys(s.z).find((k) => s.z[k]!.st !== 'normal') ?? 'FZ-A1');
  return (
    <Page id="fire">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('fi.alarmZones')} value={String(alarms)} tone={alarms ? 'crit' : 'ok'} /><Tile label={t('fi.checks')} value={String(checks)} tone={checks ? 'warn' : 'ok'} />
        <Tile label={t('fi.water')} value={`${fmt(pts?.['FWT-1.level']?.v ?? 100, 0)} %, ${fmt(s.bar, 1)} bar`} tone={s.tank < 40 || s.bar < 3 ? 'crit' : 'ok'} sub={s.pump ? t('fi.pumpOn', { p: s.pump }) : t('fi.pumpOff')} /><Tile label={t('fi.machines')} value={String(bad)} tone={bad ? 'warn' : 'ok'} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,1.3fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="zones" title={t('fi.zones')}><p className="mb-1 text-sm text-muted">{t('fi.zonesHelp')}</p><ZoneMap /></Section><Section id="table" title={t('fi.all')}><ZoneTable /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Section id="plan" title={`${t('fi.plan')}: ${nameOf(zone)}`}><EffectTable id={zone} /></Section><Selected systems={['fire']} first={zone} /></div>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="machines" title={t('fi.machineList')}><Machines /></Section>
        <Section id="how" title={t('fi.how')}><ol className="list-decimal space-y-1 pl-5 text-sm">{[0, 1, 2, 3, 4].map((n) => <li key={n}>{t(`fi.how${n}`)}</li>)}</ol></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock key={zone} groups={[{ name: t('point.temp'), ids: [`${zone}.temp`] }, { name: t('point.smoke'), ids: [`${zone}.smoke`] }, { name: t('point.bar'), ids: ['FP-1.bar'] }]} hours={1} /></Section>
        <Section id="alarms" title={t('ov.alarms')} className="xl:col-span-3"><AlarmList system="fire" /></Section>
      </div>
    </Page>
  );
}
