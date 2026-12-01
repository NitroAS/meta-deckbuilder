import { load } from "cheerio";
import type { Archetype, Card, Deck, Meta, Source } from "./types";
import { validateDeck } from "./decks";
import { enrichDecks } from "./card-catalog-server";
export const origin = "https://limitlesstcg.com";
export const metaPath = "/decks?time=1months&format=standard&division=ma";
// Plus the ranking's10s deadline, stays below the client's35s generation limit.
export const deckFetchBudget = 22000;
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
      const stamp = Date.parse((match?.[1] ?? "").replace(/(\d+)(st|nd|rd|th)/, "$1") + " UTC");
      date = Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0, 10) : "";
      return;
    }
    // Explicitly reject Japanese Standard: its release schedule differs.
    if (!$(row).find('img.format[alt="standard"]').length) return;
    const href = $(row).find('a[href^="/decks/list/"]').attr("href");
    const id = href?.match(/^\/decks\/list\/(\d+)$/)?.[1];
    const cells = $(row).find("td");
    const place = parseInt(cells.eq(1).text(), 10);
    if (id && date && Number.isSafeInteger(place) && place > 0) sources.push({ id, event, date, player: clean($(row).find('a[href^="/players/"]').text()), place, url: origin + href });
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
async function read(path: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(origin + path, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, next: { revalidate: 3600 }, headers: { "User-Agent": "MetaLab/1.0 (Pokemon TCG deck reference)" } });
  if (!response.ok) throw new Error(`Limitless indisponível (${response.status}).`);
  return response.text();
}
export async function fetchMeta(): Promise<Meta> {
  const archetypes = parseMeta(await read(metaPath));
  if (!archetypes.length) throw new Error("Ranking temporariamente indisponível.");
  return { archetypes, fetchedAt: new Date().toISOString(), source: origin + metaPath, period: "Últimos 30 dias · Standard · Masters", stale: false };
}
export function selectSources(sources: Source[], now = Date.now()): Source[] {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const cutoff = today.getTime() - 29 * 86400000;
  // A list ID may be shared by players/events. Keep its strongest result,
  // not its first (usually most recent) appearance on the results page.
  const recent = sources.filter(source => {
    const stamp = Date.parse(source.date);
    return stamp >= cutoff && stamp <= today.getTime() && Number.isSafeInteger(source.place) && source.place > 0;
  }).sort((a, b) => a.place - b.place || b.date.localeCompare(a.date));
  const seen = new Set<string>();
  return recent.filter(source => {
    if (seen.has(source.id)) return false;
    seen.add(source.id);
    return true;
  }).slice(0, 8);
}
export async function fetchDecks(id: string, signal = AbortSignal.timeout(deckFetchBudget)): Promise<Deck[]> {
  const sources = parseResults(await read(`/decks/${id}/results?time=1months&format=standard&division=ma`, signal));
  const unique = selectSources(sources);
  const results = await Promise.allSettled(unique.map(async source => ({ ...source, cards: parseCards(await read(`/decks/list/${source.id}`, signal)) })));
  const decks = await enrichDecks(results.flatMap(result => result.status === "fulfilled" ? [result.value] : []), signal);
  return decks.filter(deck => validateDeck(deck.cards).length === 0);
}
