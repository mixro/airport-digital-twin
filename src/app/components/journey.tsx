import { useNavigate } from 'react-router';
import { Footprints, Route } from 'lucide-react';
import { JOURNEY } from '@/learn/journeys';
import { useLearn } from '@/learn/store';
import { t } from '@/i18n';
import { Frame } from './frame';
import { Rich } from './rich';
import { nameOf, PointList } from './ui';

const at = (asset: string) => `/3d?asset=${encodeURIComponent(asset)}`;
export function startJourney(id: string): string { useLearn.getState().set({ journey: { id, n: 0 }, lesson: null, ex: null, folded: false }); return at(JOURNEY.get(id)!.stops[0]!.asset); }
export function JourneyPlayer() {
  const j = useLearn((s) => s.journey)!, set = useLearn((s) => s.set), nav = useNavigate(), J = JOURNEY.get(j.id)!, s = J.stops[j.n]!, last = j.n === J.stops.length - 1;
  const go = (n: number) => { set({ journey: { id: j.id, n } }); void nav(at(J.stops[n]!.asset)); };
  const end = () => { set({ journey: null, journeys: { ...useLearn.getState().journeys, [j.id]: new Date().toISOString() } }); void nav('/learn?tab=journeys'); };
  return (
    <Frame label={t('jo.title')} title={t(`jo.${j.id}`)} sub={t('jo.stop', { n: j.n + 1, m: J.stops.length })} icon={Route} done={(j.n + 1) / J.stops.length} leave={t('jo.end')} onLeave={() => set({ journey: null })} data={{ 'data-stop': j.n }}
      foot={<><button className="btn text-sm" disabled={j.n === 0} onClick={() => go(j.n - 1)}>{t('jo.back')}</button>{last ? <button className="btn btn-on text-sm" onClick={end}>{t('lp.finish')}</button> : <button className="btn btn-on text-sm" onClick={() => go(j.n + 1)}>{t('jo.next')}</button>}</>}>
      <h3 className="font-semibold">{nameOf(s.asset)}</h3><p className="text-base"><Rich>{t(`jo.${j.id}.${j.n}`)}</Rich></p>
      {s.points.length > 0 && <div className="overflow-x-auto"><b className="text-xs text-muted">{t('jo.live')}</b><PointList ids={s.points} /></div>}
      <div className="flex flex-wrap gap-2"><button className="btn text-sm" onClick={() => void nav(s.page)}>{t('jo.page')}</button>{J.follow && <button className="btn text-sm" onClick={() => void nav(`/3d?${J.follow === 'passenger' ? 'view=inside&lvl=L1&' : ''}follow=${J.follow}`)}><Footprints size={16} aria-hidden />{t(`jo.follow.${J.follow}`)}</button>}</div>
    </Frame>
  );
}
