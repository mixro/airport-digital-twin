import { useEffect, useState } from 'react';
import { World } from '@/scene/world';
import { SceneCanvas } from '@/scene/SceneCanvas';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { goTo } from '../pages/Airport3D';

/** A small 3D view of one place. It shows the same moment as the rest of the page. */
export default function Live3D({ look }: { look: string }) {
  const [world, setWorld] = useState<World | null>(null);
  useEffect(() => { const w = new World(); setWorld(w); return () => { w.dispose(); useTwin.getState().select(null); }; }, []);
  useEffect(() => { if (!world) return; world.selected = look; goTo(world, look); }, [world, look]);
  return <div className="relative aspect-video overflow-hidden rounded">{world ? <SceneCanvas world={world} label={t('d3.canvas')} /> : null}</div>;
}
