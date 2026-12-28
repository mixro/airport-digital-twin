import { AlarmList } from '../components/alarms';
import { AutoSwitch, BoardTable, GenUps, mainSource, RingExercise, SingleLine, usePower } from '../components/power';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Status, Tile } from '../components/ui';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Electrical() {
  const s = usePower(), pts = useTwin((x) => x.snap?.points), supply = useTwin((x) => x.snap?.supply);
  if (!s) return <Page id="electrical">{null}</Page>;
  const v = (id: string) => pts?.[id]?.v ?? 0, src = mainSource(s), dead = Object.entries(supply ?? {}).filter(([k, x]) => k.startsWith('LV-') && !x.on).length, gens = Object.values(s.gen).filter((g) => g.st === 'run').length;
  return (
    <Page id="electrical">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('el.source')} value={<Status tone={src.tone}>{t(`el.src.${src.key}`)}</Status>} sub={dead ? t('el.deadBoards', { n: dead }) : t('el.allOn')} />
        <Tile label={t('el.import')} value={`${fmt(v('GF-1.kw') + v('GF-2.kw'), 0)} kW`} sub={`${t('el.solar')}: ${fmt(s.solar, 0)} kW`} />
        <Tile label={t('el.gens')} value={`${gens} / 3`} sub={`${fmt(Object.values(s.gen).reduce((a, g) => a + g.kw, 0), 0)} kW`} tone={gens ? 'warn' : 'ok'} />
        <Tile label={t('el.ups')} value={`${fmt(Math.min(...Object.values(s.ups).map((u) => u.soc)), 0)} %`} sub={t('el.upsLow')} tone={Object.values(s.ups).some((u) => u.by !== 'input') ? 'warn' : 'ok'} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <Section id="diagram" title={t('el.diagram')}><p className="mb-1 text-sm text-muted">{t('el.diagHelp')}</p><SingleLine /></Section>
        <div className="grid min-w-0 content-start gap-3">
          <Selected systems={['electrical']} first="Q-F1" />
          <Section id="auto" title={t('el.autoOn')}><AutoSwitch /></Section>
          <Section id="exercise" title={t('el.exercise')}><RingExercise /></Section>
        </div>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="boards" title={t('el.boards')} className="xl:col-span-2"><p className="mb-2 text-sm text-muted">{t('el.boardsHelp')}</p><BoardTable /></Section>
        <Section id="units" title={t('el.reserve')}><GenUps /></Section>
        <Section id="how" title={t('el.how')}><ol className="list-decimal space-y-1 pl-5 text-sm">{[0, 1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`el.how${n}`)}</li>)}</ol></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('kind.mvboard'), ids: ['MV-A.kw', 'MV-B.kw', 'MV-G.kw'] }, { name: t('kind.maintrafo'), ids: ['TR-1.kw', 'TR-2.kw'] }, { name: t('el.ups'), ids: ['UPS-T.charge', 'UPS-TW.charge', 'UPS-AF.charge'] }, { name: t('point.hz'), ids: ['MV-G.hz'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="electrical" /></Section>
      </div>
    </Page>
  );
}
