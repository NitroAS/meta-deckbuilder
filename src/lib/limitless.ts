import { load } from "cheerio";
import type { Archetype, Card, Deck, Meta, Source } from "./types";
import { validateDeck } from "./decks";
import { enrichDecks } from "./card-catalog-server";
export const origin = "https://limitlesstcg.com";
export const metaPath = "/decks?time=1months&format=standard&division=ma";
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
export function parseMeta(html: string): Archetype[] {
  const $ = load(html);
  return $("table.data-table tr").toArray().flatMap(row => {
    const cells = $(row).find("td"), link = cells.find('a[href^="/decks/"]').first();
    const id = link.attr("href")?.match(/^\/decks\/(\d+)$/)?.[1];
    const share = Number(cells.last().text().replace("%", ""));
    if (!id || !Number.isFinite(share)) return [];
    return [{ id, name: clean(link.text()), rank: Number(cells.eq(0).text()), points: Number(cells.eq(3).text().replaceAll(",", "")), share, sprites: cells.find("img.pokemon").toArray().map(img => $(img).attr("src") ?? "").filter(src => src.startsWith("https://r2.limitlesstcg.net/pokemon/")) }];
  }).slice(0, 16);
}
export function parseResults(html: string): Source[] {
  const $ = load(html);
  let event = "", date = "";
  const sources: Source[] = [];
  $("table.data-table tr").each((_, row) => {
    const heading = $(row).find(".sub-heading");
    if (heading.length) {
      const text = clean(heading.text());
      const match = text.match(/^(.*?) - (.*)$/);
      event = match?.[2] ?? text;
      const stamp = Date.parse((match?.[1] ?? "").replace(/(\d+)(st|nd|rd|th)/, "$1"));
      date = Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0, 10) : "";
      return;
    }
    // Explicitly reject Japanese Standard: its release schedule differs.
    if (!$(row).find('img.format[alt="standard"]').length) return;
    const href = $(row).find('a[href^="/decks/list/"]').attr("href");
    const id = href?.match(/^\/decks\/list\/(\d+)$/)?.[1];
    const cells = $(row).find("td");
    if (id && date) sources.push({ id, event, date, player: clean($(row).find('a[href^="/players/"]').text()), place: parseInt(cells.eq(1).text(), 10), url: origin + href });
  });
  return sources;
}
export function parseCards(html: string): Card[] {
  const $ = load(html);
  const cards: Card[] = [];
  $("[data-text-decklist] .decklist-card").each((_, element) => {
    const el = $(element), category = el.attr("data-type"), name = el.attr("data-name") ?? "";
    if (category !== "pokemon" && category !== "trainer" && category !== "energy") return;
    const set = el.attr("data-set") ?? "", number = el.attr("data-number") ?? "";
    const rawImage = el.attr("data-image") ?? "";
    cards.push({ id: `${set}-${number}`, name, set, number, category, quantity: Number(el.find(".card-count").text()), image: rawImage.startsWith("https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/") ? rawImage.replace("_XS.png", "_LG.png") : "", basicEnergy: category === "energy" && /^(?:Basic )?(?:\{[GRWLPFDMY]\} )?(?:Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy|\{[GRWLPFDMY]\}) Energy$/i.test(name) });
  });
  return cards;
}
async function read(path: string) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(10000), next: { revalidate: 3600 }, headers: { "User-Agent": "MetaLab/1.0 (Pokemon TCG deck reference)" } });
  if (!response.ok) throw new Error(`Limitless indisponível (${response.status}).`);
  return response.text();
}
export async function fetchMeta(): Promise<Meta> {
  const archetypes = parseMeta(await read(metaPath));
  if (!archetypes.length) throw new Error("Ranking temporariamente indisponível.");
  return { archetypes, fetchedAt: new Date().toISOString(), source: origin + metaPath, period: "Últimos 30 dias · Standard · Masters", stale: false };
}
export async function fetchDecks(id: string): Promise<Deck[]> {
  const sources = parseResults(await read(`/decks/${id}/results?time=1months&format=standard&division=ma`));
  const cutoff = Date.now() - 32 * 86400000;
  const seen = new Set<string>();
  const unique = sources.filter(s => {
    if (Date.parse(s.date) < cutoff || seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  }).slice(0, 8);
  const results = await Promise.allSettled(unique.map(async source => ({ ...source, cards: parseCards(await read(`/decks/list/${source.id}`)) })));
  const decks = await enrichDecks(results.flatMap(result => result.status === "fulfilled" ? [result.value] : []));
  return decks.filter(deck => validateDeck(deck.cards).length === 0);
}
