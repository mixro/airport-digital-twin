import { AlarmList } from '../components/alarms';
import { Belts, Shafts, useLifts } from '../components/lifts';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { LIFT_GROUPS } from '@/seed/lifts';
import { t } from '@/i18n';

export default function Lifts() {
  const s = useLifts(); if (!s) return <Page id="lifts">{null}</Page>;
  const wait = Math.max(...Object.values(s.wait)), ls = Object.values(s.l), good = ls.filter((l) => !l.out && !['stuck', 'off'].includes(l.st)).length, ms = Object.values(s.m), run = ms.filter((m) => m.v > 0.02).length;
  return (
    <Page id="lifts">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('lf.lifts')} value={`${good} / ${ls.length}`} tone={good < ls.length ? 'warn' : 'ok'} /><Tile label={t('lf.belts')} value={`${run} / ${ms.length}`} tone={run < ms.length ? 'warn' : 'ok'} sub={t('lf.beltsRun')} />
        <Tile label={t('lf.wait')} value={`${fmt(wait, 0)} s`} tone={wait > 120 ? 'crit' : wait > 60 ? 'warn' : 'ok'} sub={t('lf.waitSub')} /><Tile label={t('lf.served')} value={fmt(s.c.served, 0)} sub={t('lf.servedSub', { n: fmt(s.c.stairs, 0) })} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('lf.shaft')}><p className="mb-1 text-sm text-muted">{t('lf.shaftHelp')}</p><Shafts /></Section><Section id="belts" title={t('lf.belt')}><Belts /></Section></div>
        <Selected systems={['lifts']} first="LF-1" />
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('lf.wait'), ids: LIFT_GROUPS.map((g) => `LMS-1.wait${g}`) }, { name: t('point.load'), ids: ['ES-1', 'ES-5', 'MW-1', 'MW-3'].map((x) => `${x}.load`) }]} /></Section>
        <Section id="why" title={t('lf.why')}><ul className="list-disc space-y-1 pl-5 text-sm">{[0, 1, 2].map((i) => <li key={i}>{t(`lf.why${i}`)}</li>)}</ul></Section><Section id="alarms" title={t('ov.alarms')}><AlarmList system="lifts" /></Section>
      </div>
    </Page>
  );
}
