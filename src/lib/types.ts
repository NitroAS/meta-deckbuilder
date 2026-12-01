export type Category = "pokemon" | "trainer" | "energy";
export type Card = { id: string; name: string; set: string; number: string; category: Category; quantity: number; image: string; basicEnergy: boolean };
export type Archetype = { id: string; name: string; rank: number; points: number; share: number; sprites: string[] };
export type Source = { id: string; player: string; event: string; date: string; place: number; url: string };
export type Deck = Source & { cards: Card[] };
export type Meta = { archetypes: Archetype[]; fetchedAt: string; source: string; period: string; stale: boolean };
export type Generated = { deck: Deck; sampleSize: number; uniqueLists: number; mode: Mode; fetchedAt: string; stale: boolean; alternatives: Source[]; adaptation?: import("./adaptation-types").Adaptation };
export type Mode = "consensus" | "competitive" | "explore";
