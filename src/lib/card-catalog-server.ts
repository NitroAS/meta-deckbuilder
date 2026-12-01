import { load } from "cheerio";
import { cardKey, getCardRules } from "./card-catalog";
import type { Card, CardRules } from "./types";

const origin = "https://limitlesstcg.com";
type Labels = { aceSpec: Set<string>; radiant: Set<string>; prismStar: Set<string> };
const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function parseRuleNames(html: string): Set<string> {
  const $ = load(html);
  return new Set($("table.card-list tr").toArray().map(row => clean($(row).find("td").eq(2).text())).filter(Boolean));
}
export function parseCardRules(html: string, labels: Labels, checkedAt: string): Map<string, CardRules> {
  const $ = load(html), result = new Map<string, CardRules>();
  $(".card-profile").each((_, profile) => {
    const el = $(profile), link = el.find(".card-text-name a");
    const match = link.attr("href")?.match(/^\/cards\/en\/([A-Z0-9-]+)\/([A-Z0-9]+)$/);
    const name = clean(link.text()), type = clean(el.find(".card-text-type").text());
    const category = type.startsWith("Pokémon") ? "pokemon" : type.startsWith("Trainer") ? "trainer" : type.startsWith("Energy") ? "energy" : undefined;
    const legality = el.find(".card-legality-item").toArray().find(item => $(item).find('a[href="/cards/en?q=format:standard"]').length);
    // Missing/changed markup is unknown, not permission to export.
    const status = legality ? clean($(legality).find("div").last().text()) : "";
    if (!match || !name || !category || !["legal", "not legal", "banned"].includes(status)) return;
    const standard = status === "legal";
    result.set(`${match[1]}-${match[2]}`, { name, category, standard, basicPokemon: category === "pokemon" && / - Basic(?: -|$)/.test(type), basicEnergy: category === "energy" && / - Basic Energy$/.test(type), aceSpec: labels.aceSpec.has(name), radiant: labels.radiant.has(name), prismStar: labels.prismStar.has(name), checkedAt });
  });
  return result;
}
async function read(query: string, display: "list" | "full", signal: AbortSignal) {
  const params = new URLSearchParams({ q: query, display, show: "all", unique: "prints" });
  const response = await fetch(`${origin}/cards/en?${params}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), cache: "no-store", headers: { "User-Agent": "MetaLab/1.0 (Pokemon TCG deck reference)" } });
  if (!response.ok) throw new Error("Não foi possível verificar as regras das cartas.");
  return response.text();
}
async function getLabels(signal: AbortSignal): Promise<Labels> {
  const [aceSpec, radiant, prismStar] = await Promise.all(["ace-spec", "radiant", "prism-star"].map(async label => {
    const names = parseRuleNames(await read(`is:${label}`, "list", signal));
    if (!names.size) throw new Error("Catálogo de regras especiais indisponível.");
    return names;
  }));
  return { aceSpec, radiant, prismStar };
}
export async function enrichCards(cards: Card[], signal = AbortSignal.timeout(20000)): Promise<Card[]> {
  const verified = new Map<string, CardRules>();
  const missing = new Map<string, Set<string>>();
  for (const card of cards) {
    const rules = getCardRules(card);
    if (rules) verified.set(cardKey(card), rules);
    else if (/^[A-Z0-9-]{2,8}$/.test(card.set) && /^[A-Z0-9]{1,6}$/.test(card.number)) {
      const numbers = missing.get(card.set) ?? new Set<string>();
      numbers.add(card.number); missing.set(card.set, numbers);
    }
  }
  if (missing.size) {
    const labels = await getLabels(signal), entries = [...missing], checkedAt = new Date().toISOString();
    // Only exact printings from the requested lists; four bounded requests at a time.
    for (let i = 0; i < entries.length; i += 4) {
      await Promise.all(entries.slice(i, i + 4).map(async ([set, numbers]) => {
        const rules = parseCardRules(await read(`set:${set} n:${[...numbers].join(",")}`, "full", signal), labels, checkedAt);
        for (const number of numbers) {
          const key = `${set}-${number}`, value = rules.get(key);
          if (value) verified.set(key, value);
        }
      }));
    }
  }
  return cards.map(card => ({ ...card, rules: verified.get(cardKey(card)) }));
}

export async function enrichDecks<T extends { cards: Card[] }>(decks: T[], signal?: AbortSignal): Promise<T[]> {
  const unique = [...new Map(decks.flatMap(deck => deck.cards).map(card => [cardKey(card), card])).values()];
  const rules = new Map((await enrichCards(unique, signal)).map(card => [cardKey(card), card.rules]));
  return decks.map(deck => ({ ...deck, cards: deck.cards.map(card => ({ ...card, rules: rules.get(cardKey(card)) })) }));
}
