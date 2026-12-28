import type { SceneLayer } from './world';
import { equipmentLayer } from './equipment';

/** Every system adds its own drawing here. */
export const LAYERS: (() => SceneLayer)[] = [equipmentLayer];
