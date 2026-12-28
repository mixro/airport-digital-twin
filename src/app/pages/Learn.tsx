import { Page, Section, Status } from '../components/ui';
import { startLesson } from '../components/lesson';
import { LESSONS } from '@/learn/lessons';
import { useLearn } from '@/learn/store';
import { useNavigate } from 'react-router';
import { t } from '@/i18n';

export default function Learn() {
  const results = useLearn((s) => s.results), nav = useNavigate();
  return (
    <Page id="learn">
      <Section id="lessons" title={t('lp.list')}>
        <p className="mb-3 text-sm text-muted">{t('lp.intro')}</p>
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{LESSONS.map((l) => { const r = results[l.id]; return (
          <li key={l.id} className="flex flex-col rounded-lg border border-line bg-panel2 p-3">
            <div className="text-sm text-muted">{t(`system.${l.system}`)}</div><h3 className="font-semibold">{t(`les.${l.id}.title`)}</h3><p className="mt-1 mb-3 text-sm">{t(`les.${l.id}.goal`)}</p>
            <div className="mt-auto flex flex-wrap items-center gap-3"><button className="btn btn-on text-sm" onClick={() => { startLesson(l.id); const go = l.steps[0]!.go; if (typeof go === 'string') void nav(go); }}>{t(r ? 'lp.again' : 'lp.start')}</button>{r && <span className="text-sm"><Status tone="ok">{t('lp.completed')}</Status> <span className="text-muted">{t('lp.first', { n: r.first, m: r.of })}</span></span>}</div>
          </li>); })}</ul>
        <p className="mt-3 text-xs text-muted">{t('lp.stored')}</p>
      </Section>
    </Page>
  );
}
