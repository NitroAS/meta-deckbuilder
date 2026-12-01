import { cardKey, getCardRules } from "./card-catalog";
import type { Card, CardRules, Deck, Meta } from "./types";

export function buildRulesCatalog(cards: Card[], now = Date.now()) {
  if (!cards.length) throw new Error("Snapshot vazio; os arquivos existentes foram preservados.");
  const rules = new Map<string, CardRules>();
  for (const card of cards) {
    const value = getCardRules(card, now);
    if (!value) throw new Error(`Regras não verificadas: ${cardKey(card)}. Os arquivos existentes foram preservados.`);
    rules.set(cardKey(card), value);
  }
  const checkedAt = [...rules.values()].map(value => value.checkedAt).sort()[0];
  return { checkedAt, cards: Object.fromEntries([...rules].map(([key, { checkedAt: _checkedAt, ...value }]) => [key, value])) };
}

export function prepareSnapshot(meta: Meta, entries: (readonly [string, Deck[]])[]) {
  if (!meta.archetypes.length || meta.archetypes.some(a => !entries.find(([id, decks]) => id === a.id && decks.length))) {
    throw new Error("A fonte retornou amostra incompleta; os arquivos existentes foram preservados.");
  }
  const rules = buildRulesCatalog(entries.flatMap(([, decks]) => decks.flatMap(deck => deck.cards)));
  const decks = Object.fromEntries(entries.map(([id, decks]) => [id, decks.map(deck => ({ ...deck, cards: deck.cards.map(({ rules: _rules, ...card }) => card) }))]));
  return { snapshot: { meta, decks }, rules };
}
