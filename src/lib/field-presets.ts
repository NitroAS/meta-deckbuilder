import type { Archetype } from "./types";

export function presetWeights(archetypes: Archetype[], id: string): Record<string, number> {
  const rest = archetypes.filter(a => a.id !== id).reduce((n, a) => n + a.share, 0);
  return Object.fromEntries(archetypes.map(a => [a.id, a.id === id ? 60 : rest > 0 ? Math.round(a.share / rest * 400) / 10 : 0]));
}
