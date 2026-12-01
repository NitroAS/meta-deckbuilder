import { getDecks, getMeta } from "@/lib/data";
import { rankDecks } from "@/lib/decks";
import type { Mode } from "@/lib/types";
import { deckCacheControl } from "@/lib/card-catalog";
export const maxDuration = 60;
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "", mode = (params.get("mode") ?? "consensus") as Mode;
  const index = Number(params.get("index") ?? 0);
  if (!/^\d{1,5}$/.test(id) || !["consensus", "competitive", "explore"].includes(mode) || !Number.isSafeInteger(index) || index < 0 || index > 10000) return Response.json({ error: "Opções inválidas." }, { status: 400 });
  const meta = await getMeta();
  if (!meta.archetypes.some(a => a.id === id)) return Response.json({ error: "Escolha um arquétipo do ranking atual." }, { status: 400 });
  const { decks, stale, fetchedAt } = await getDecks(id);
  const ranked = rankDecks(decks, mode);
  if (!ranked.length) return Response.json({ error: "Sem listas Standard completas disponíveis para este deck. Tente outro arquétipo." }, { status: 503 });
  const selected = mode === "explore" ? ranked[index % ranked.length] : ranked[0];
  return Response.json({ deck: selected, sampleSize: decks.length, uniqueLists: ranked.length, mode, fetchedAt, stale, alternatives: ranked.map(({ cards: _cards, ...source }) => source) }, { headers: { "Cache-Control": deckCacheControl(selected.cards) } });
}
