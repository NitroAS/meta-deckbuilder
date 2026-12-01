import snapshot from "../data/matchups-snapshot.json";
import { fetchMatchups } from "./matchups";
import type { MatchupData } from "./adaptation-types";

export async function getMatchups(): Promise<MatchupData> {
  try { return await fetchMatchups(); }
  catch { return { ...(snapshot as MatchupData), stale: true }; }
}
