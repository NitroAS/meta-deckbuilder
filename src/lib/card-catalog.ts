import catalog from "../data/card-rules.json";
import type { Card, CardRules } from "./types";

// Offline/saved decks must not silently retain pre-rotation legality forever.
export const rulesMaxAge = 24 * 60 * 60 * 1000;
export const cardKey = (card: Pick<Card, "set" | "number">) => `${card.set}-${card.number}`;
export function freshRules(rules: CardRules | undefined, now = Date.now()): rules is CardRules {
  if (!rules) return false;
  const age = now - Date.parse(rules.checkedAt);
  return Number.isFinite(age) && age >= 0 && age <= rulesMaxAge;
}

// Limitless uses full energy names; Live uses energy symbols.
const energySymbols: Record<string, string> = { Grass: "G", Fire: "R", Water: "W", Lightning: "L", Psychic: "P", Fighting: "F", Darkness: "D", Metal: "M", Fairy: "Y" };
export function importName(name: string, basicEnergy: boolean) {
  const type = name.match(/^(?:Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/)?.[1];
  return basicEnergy && type ? `Basic {${energySymbols[type]}} Energy` : name;
}
export function getCardRules(card: Card, now = Date.now()): CardRules | undefined {
  const stored = (catalog.cards as Record<string, Omit<CardRules, "checkedAt">>)[cardKey(card)];
  const bundled = stored ? { ...stored, checkedAt: catalog.checkedAt } : undefined;
  const rules = freshRules(card.rules, now) ? card.rules : bundled;
  if (!freshRules(rules, now) || card.category !== rules.category) return;
  if (importName(card.name, rules.basicEnergy) !== importName(rules.name, rules.basicEnergy)) return;
  return rules;
}

// An edge-cached response must expire before its oldest legality check does.
export function deckCacheControl(cards: Card[], now = Date.now()) {
  const remaining = cards.filter(card => card.quantity > 0).map(card => {
    const rules = getCardRules(card, now);
    return rules ? Date.parse(rules.checkedAt) + rulesMaxAge - now : 0;
  });
  const ttl = Math.max(0, Math.min(3600, Math.floor(Math.min(...remaining) / 1000)));
  return !remaining.length || !ttl ? "no-store" : `public, s-maxage=${ttl}, must-revalidate`;
}
