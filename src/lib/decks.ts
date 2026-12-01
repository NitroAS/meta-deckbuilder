import type { Card, Deck, Mode } from "./types";
import { getCardRules, importName } from "./card-catalog";
export const categories = [{ id: "pokemon", label: "Pokémon" }, { id: "trainer", label: "Treinadores" }, { id: "energy", label: "Energias" }] as const;
export const countCards = (cards: Card[]) => cards.reduce((n, card) => n + card.quantity, 0);
export function validateDeck(cards: Card[], now = Date.now()) {
  const issues: string[] = [];
  if (countCards(cards) !== 60) issues.push(`O deck tem ${countCards(cards)} cartas. Ajuste para 60.`);
  const copies = new Map<string, number>();
  let basics = 0, aceSpecs = 0, radiants = 0;
  for (const card of cards) {
    if (!Number.isSafeInteger(card.quantity) || card.quantity < 0 || card.quantity > 60) issues.push(`Quantidade inválida: ${card.name}.`);
    if (card.quantity <= 0) continue;
    const rules = getCardRules(card, now);
    if (!rules) { issues.push(`${card.name}: regras/Standard não verificados nas últimas 24 h. Gere a lista novamente.`); continue; }
    if (!rules.standard) issues.push(`${card.name}: esta impressão não é válida no Standard atual.`);
    if (!rules.basicEnergy) copies.set(rules.name, (copies.get(rules.name) ?? 0) + card.quantity);
    if (rules.basicPokemon) basics += card.quantity;
    if (rules.aceSpec) aceSpecs += card.quantity;
    if (rules.radiant) radiants += card.quantity;
  }
  for (const [name, qty] of copies) {
    const prismStar = cards.some(card => card.quantity > 0 && getCardRules(card, now)?.name === name && getCardRules(card, now)?.prismStar);
    const max = prismStar ? 1 : 4;
    if (qty > max) issues.push(`${name}: máximo de ${max} cópias por nome.`);
  }
  if (!basics) issues.push("Inclua pelo menos um Pokémon Básico na lista.");
  if (aceSpecs > 1) issues.push("ACE SPEC: máximo de 1 carta no deck inteiro, incluindo Energias.");
  if (radiants > 1) issues.push("Pokémon Radiante: máximo de 1 carta no deck inteiro.");
  return issues;
}
export function exportDeck(cards: Card[], now = Date.now()) {
  const issues = validateDeck(cards, now);
  if (issues.length) throw new Error(issues.join("\n"));
  const importSet = (set: string) => set === "SVP" ? "PR-SV" : set;
  return categories.map(({ id, label }) => {
    const entries = cards.filter(c => c.category === id && c.quantity > 0);
    // Live headers count card entries, not copies; Total Cards counts copies.
    return `${id === "trainer" ? "Trainer" : id === "energy" ? "Energy" : label}: ${entries.length}\n${entries.map(c => `${c.quantity} ${importName(c.name, getCardRules(c, now)!.basicEnergy)} ${importSet(c.set)} ${c.number}`).join("\n")}`;
  }).join("\n\n") + `\n\nTotal Cards: ${countCards(cards)}\n`;
}
export function rankDecks(decks: Deck[], mode: Mode, now = Date.now()) {
  const valid = decks.filter(d => validateDeck(d.cards, now).length === 0);
  if (mode === "competitive") return [...valid].sort((a, b) => a.place - b.place || b.date.localeCompare(a.date));
  const totals = new Map<string, number>();
  for (const deck of valid) for (const card of deck.cards) totals.set(card.name, (totals.get(card.name) ?? 0) + card.quantity);
  const score = (deck: Deck) => {
    const quantities = new Map<string, number>();
    for (const c of deck.cards) quantities.set(c.name, (quantities.get(c.name) ?? 0) + c.quantity);
    return [...totals].reduce((n, [name, qty]) => n + Math.abs((quantities.get(name) ?? 0) - qty / valid.length), 0);
  };
  return [...new Map([...valid].sort((a, b) => score(a) - score(b) || a.place - b.place).map(d => [d.id, d])).values()];
}
