import type { SceneLayer } from './world';
import { equipmentLayer } from './equipment';
import { trafficLayer } from './traffic';
import { peopleLayer } from './people';
import { powerLayer } from './power';
import { navLayer } from './navaids';

/** Every system adds its own drawing here. */
export const LAYERS: (() => SceneLayer)[] = [equipmentLayer, trafficLayer, peopleLayer, powerLayer, navLayer];
