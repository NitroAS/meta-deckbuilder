import type { Card, Source } from "./types";

export type MatchupRecord = { from: string; to: string; wins: number; losses: number; ties: number; games?: number; sources: string[] };
export type MatchupData = { fetchedAt: string; stale: boolean; events: { id: string; name: string; date: string }[]; records: MatchupRecord[] };
export type FieldWeight = { id: string; name: string; weight: number };
export type MatchupView = FieldWeight & { matches: number; historical: number | null; adjusted: number; sources: string[] };
export type Recommendation = { id: string; name: string; score: number; coverage: number; matchups: MatchupView[] };
export type TechChange = { name: string; reason: string; targets: string[]; added: Card[]; removed: Card[]; source: Source; cardSource: string };
export type Adaptation = {
  archetypeId: string; archetypeName: string; automatic: boolean; field: FieldWeight[];
  recommendations: Recommendation[]; assessment: Recommendation; changes: TechChange[];
  retained: { name: string; reason: string }[]; warnings: string[];
  base: Source; baseCards: Card[]; matchupsFetchedAt: string; matchupsStale: boolean;
  events: MatchupData["events"];
};
