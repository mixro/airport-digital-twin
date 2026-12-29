/** Noise level 100 m from an aircraft in dB(A), for each state of a flight. Round teaching values. */
export const LOUD: Record<string, number> = { takeoff: 105, goaround: 102, departed: 100, landed: 95, final: 92, lineup: 88, taxiin: 84, taxiout: 84, holdpoint: 82, startup: 82 };
/** Distance on the ground where the noise falls to a limit. Twice the distance is 6 dB less. */
export const noiseRadius = (state: string, limit: number, height: number) => { const db = LOUD[state]; return db ? Math.sqrt(Math.max(0, (100 * 10 ** ((db - limit) / 20)) ** 2 - height ** 2)) : 0; };
