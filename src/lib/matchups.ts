import { load } from "cheerio";
import type { MatchupData, MatchupRecord } from "./adaptation-types";

// Explicit family mapping: variants are aggregated as opponents, not silently
// assigned per-list win rates. Candidate rates use the representative family.
export const matchupFamilies: Record<string, string[]> = {
  "284": ["dragapult-ex", "dragapult-dudunsparce", "dragapult-dusknoir", "dragapult-blaziken"],
  "339": ["basic-box-m"], "320": ["n-zoroark"], "322": ["slowking-scr"],
  "341": ["crustle-dri"], "352": ["ogerpon-meganium-hydrapple"],
  "376": ["mega-excadrill-ex"], "336": ["festival-lead", "seaking-pre"],
  "350": ["alakazam-dudunsparce", "alakazam-dusknoir"], "377": ["mega-rayquaza-ex"],
  "374": ["dhelmise-pbl"], "356": ["rockets-honchkrow"],
  "345": ["mega-lucario-ex", "lucario-hariyama"], "382": ["talonflame-dusknoir"],
  "354": ["sharpedo-toxtricity"], "353": ["lopunny-dudunsparce", "lopunny-dusknoir"],
};

export function parseTournaments(html: string, now = Date.now()): MatchupData["events"] {
  const $ = load(html);
  let events: MatchupData["events"] = [];
  $('script[data-sveltekit-fetched]').each((_, el) => {
    if ($(el).attr("data-url") !== "https://mew.limitlesstcg.com/labs/data/tcg/tournaments") return;
    const envelope = JSON.parse($(el).text());
    const data = JSON.parse(envelope.body);
    if (!data.ok || !Array.isArray(data.message)) return;
    events = data.message.flatMap((e: { id: number; completed: number; utc_start: string; city: string }) => {
      const stamp = Date.parse(e.utc_start.replace(" ", "T") + "Z");
      return e.completed === 1 && Number.isSafeInteger(e.id) && e.id > 0 && stamp <= now && stamp >= now - 30 * 86400000
        ? [{ id: String(e.id).padStart(4, "0"), name: e.city, date: new Date(stamp).toISOString().slice(0, 10) }] : [];
    }).sort((a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date)).slice(0, 3);
  });
  return events;
}

export function parseMatchups(data: unknown, from: string, source: string): MatchupRecord[] {
  const envelope = data as { ok?: boolean; message?: { decks?: unknown } };
  if (!envelope?.ok || !Array.isArray(envelope.message?.decks)) return [];
  return envelope.message.decks.flatMap((row: { id: string; wins: number; losses: number; ties: number }) => {
    if (![row.wins, row.losses, row.ties].every(n => Number.isSafeInteger(n) && n >= 0)) return [];
    const to = Object.entries(matchupFamilies).find(([, aliases]) => aliases.includes(row.id))?.[0];
    // Exact mirrors contain both players' records. Count each paired game once
    // for sample size/prior confidence, preserving the per-player outcome rate.
    const factor = row.id === matchupFamilies[from]?.[0] ? 0.5 : 1;
    return to ? [{ from, to, wins: row.wins * factor, losses: row.losses * factor, ties: row.ties * factor, sources: [source] }] : [];
  });
}

async function read(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 3600 }, headers: { "User-Agent": "MetaLab/1.0 (Pokemon TCG meta analysis)" } });
  if (!response.ok) throw new Error("Confrontos indisponíveis.");
  return response;
}

export async function fetchMatchups(): Promise<MatchupData> {
  const events = parseTournaments(await (await read("https://labs.limitlesstcg.com/")).text());
  if (!events.length) throw new Error("Sem torneios recentes com confrontos.");
  const jobs = events.flatMap(event => Object.entries(matchupFamilies).map(([from, aliases]) => ({ event, from, slug: aliases[0] })));
  const records: MatchupRecord[] = [];
  let failures = 0;
  for (let i = 0; i < jobs.length; i += 12) {
    const batch = await Promise.allSettled(jobs.slice(i, i + 12).map(async ({ event, from, slug }) => {
      const url = `https://mew.limitlesstcg.com/labs/data/tcg/matchups?tournamentId=${event.id}&division=MA&deckId=${slug}`;
      const source = `https://labs.limitlesstcg.com/${event.id}/decks/${slug}/matchups`;
      return parseMatchups(await (await read(url)).json(), from, source);
    }));
    for (const result of batch) { if (result.status === "fulfilled") records.push(...result.value); else failures++; }
  }
  if (!records.length) throw new Error("Sem confrontos disponíveis.");
  return { fetchedAt: new Date().toISOString(), stale: failures > 0, events, records };
}
