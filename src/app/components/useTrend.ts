import { useEffect, useState } from 'react';
import { query, useTwin } from '@/twin/store';
import type { TrendData } from '@/twin/protocol';

/** Asks the twin for history. It refreshes when a new 30-second sample exists, at most once a second. */
export function useTrend(ids: string[], hours?: number): TrendData {
  const [data, setData] = useState<TrendData>({});
  const tick = useTwin((s) => Math.floor((s.snap?.t ?? 0) / Math.max(30, s.snap?.speed ?? 1)));
  const key = ids.join(',');
  useEffect(() => {
    if (!key) { setData({}); return; }
    let live = true;
    const now = useTwin.getState().snap?.t ?? 0;
    void query<TrendData>({ q: 'trend', ids: key.split(','), from: hours ? now - hours * 3600 : undefined }).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [key, tick, hours]);
  return data;
}
