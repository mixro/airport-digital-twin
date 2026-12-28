import { SCENARIOS, type Scenario } from './scenarios';
import { SHIFTS } from './shifts';
/** Everything that the engine can run: the scenarios and the shifts. */
export const SCENARIO = new Map<string, Scenario>([...SCENARIOS, ...SHIFTS].map((s) => [s.id, s]));
