import { getDecks, getMeta } from "@/lib/data";
import { getMatchups } from "@/lib/matchup-data";
import { normalizeField, recommendArchetypes, supportedRecommendations } from "@/lib/meta-adaptation";
import { synthesizeDeck } from "@/lib/deck-synthesis";
import type { Adaptation } from "@/lib/adaptation-types";

export const maxDuration = 60;
export async function POST(request: Request) {
  let body: { archetypeId?: unknown; weights?: unknown; strategy?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Opções inválidas." }, { status: 400 }); }
  if (!body || typeof body !== "object" || typeof body.archetypeId !== "string" || !/^(auto|\d{1,5})$/.test(body.archetypeId) || (body.weights !== undefined && (!body.weights || Array.isArray(body.weights) || typeof body.weights !== "object"))) return Response.json({ error: "Opções inválidas." }, { status: 400 });
  if (body.strategy !== undefined && body.strategy !== "tech" && body.strategy !== "rebuild") return Response.json({ error: "Estratégia inválida." }, { status: 400 });
  const strategy = body.strategy ?? "rebuild";
  const [meta, matchups] = await Promise.all([getMeta(), getMatchups()]);
  let field;
  try { field = normalizeField(meta.archetypes, body.weights as Record<string, number> | undefined); }
  catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Pesos inválidos." }, { status: 400 }); }
  const recommendations = recommendArchetypes(meta.archetypes, field, matchups);
  const automatic = body.archetypeId === "auto";
  const supported = supportedRecommendations(recommendations);
  const eligible = automatic ? supported : recommendations.filter(r => r.id === body.archetypeId);
  if (!eligible.length) return Response.json({ error: automatic ? "Confrontos insuficientes para escolher automaticamente. Escolha um arquétipo para adaptar." : "Escolha um arquétipo do ranking atual." }, { status: automatic ? 503 : 400 });
  // Evaluate the same bounded top-three sample concurrently. Prefer a genuinely
  // new composition; do not silently label the highest-ranked published list new.
  const results = await Promise.all(eligible.slice(0, automatic ? 3 : 1).map(async candidate => {
    try {
      const { decks, stale, fetchedAt } = await getDecks(candidate.id);
      const result = synthesizeDeck(decks, field, strategy);
      const { cards: _cards, ...base } = result.base;
      const adaptation: Adaptation = {
        archetypeId: candidate.id, archetypeName: candidate.name, automatic, field,
        recommendations: supported.slice(0, 3), assessment: candidate,
        changes: result.changes, retained: result.retained,
        warnings: [...result.warnings, ...(meta.stale ? ["Os pesos iniciais usam um snapshot do ranking; confira sua distribuição local."] : [])],
        base, baseCards: result.base.cards, matchupsFetchedAt: matchups.fetchedAt,
        matchupsStale: matchups.stale, events: matchups.events,
        synthesis: result.synthesis,
      };
      return { deck: { ...result.base, cards: result.cards }, sampleSize: decks.length, uniqueLists: new Set(decks.map(d => d.id)).size, mode: "consensus", fetchedAt, stale, alternatives: decks.map(({ cards: _cards, ...source }) => source), adaptation };
    } catch { return null; }
  }));
  const result = results.find(r => r?.adaptation.synthesis?.novel) ?? results.find(r => r !== null);
  if (result) return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  return Response.json({ error: "Sem listas válidas para adaptar neste cenário. Tente outro arquétipo." }, { status: 503 });
}
