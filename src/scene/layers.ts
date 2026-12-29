import type { SceneLayer } from './world';
import { equipmentLayer } from './equipment';
import { trafficLayer } from './traffic';
import { peopleLayer } from './people';
import { powerLayer } from './power';
import { hydrantLayer, safetyLayer } from './safety';
import { servicesLayer } from './services';
import { cargoLayer } from './cargo';
import { landsideLayer } from './landside';
import { heatLayers } from './heat';
import { navLayer } from './navaids';

/** Every system adds its own drawing here. */
export const LAYERS: (() => SceneLayer)[] = [equipmentLayer, trafficLayer, peopleLayer, powerLayer, navLayer, safetyLayer, hydrantLayer, servicesLayer, cargoLayer, landsideLayer, ...heatLayers()];
