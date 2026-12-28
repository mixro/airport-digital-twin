import type { SceneLayer } from './world';
import { equipmentLayer } from './equipment';
import { trafficLayer } from './traffic';

/** Every system adds its own drawing here. */
export const LAYERS: (() => SceneLayer)[] = [equipmentLayer, trafficLayer];
