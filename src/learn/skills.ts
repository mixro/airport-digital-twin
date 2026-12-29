/** The twenty skills of the learning map. The names are systems, so all pages use the same words. */
export const SKILLS = ['traffic', 'agl', 'navaids', 'stands', 'pax', 'baggage', 'fuel', 'electrical', 'hvac', 'water', 'fire', 'rescue', 'security', 'lifts', 'it', 'energy', 'cargo', 'landside', 'maintenance', 'operations'] as const;
export type Skill = (typeof SKILLS)[number];
export const PER_SYSTEM = 6;
