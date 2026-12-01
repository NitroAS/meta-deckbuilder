import type { Card, Deck, Mode } from "./types";
export const categories = [{ id: "pokemon", label: "Pokémon" }, { id: "trainer", label: "Treinadores" }, { id: "energy", label: "Energias" }] as const;
export const countCards = (cards: Card[]) => cards.reduce((n, card) => n + card.quantity, 0);
export function validateDeck(cards: Card[]) {
  const issues: string[] = [];
  if (countCards(cards) !== 60) issues.push(`O deck tem ${countCards(cards)} cartas. Ajuste para 60.`);
  const copies = new Map<string, number>();
  for (const card of cards) {
    if (!Number.isSafeInteger(card.quantity) || card.quantity < 0 || card.quantity > 60) issues.push(`Quantidade inválida: ${card.name}.`);
    if (!card.basicEnergy) copies.set(card.name, (copies.get(card.name) ?? 0) + card.quantity);
  }
  for (const [name, qty] of copies) if (qty > 4) issues.push(`${name}: máximo de 4 cópias por nome.`);
  if (!cards.some(c => c.category === "pokemon" && c.quantity > 0)) issues.push("Inclua Pokémon na lista.");
  return issues;
}
export function exportDeck(cards: Card[]) {
  const importSet = (set: string) => set === "SVP" ? "PR-SV" : set;
  return categories.map(({ id, label }) => `${id === "trainer" ? "Trainer" : id === "energy" ? "Energy" : label}: ${countCards(cards.filter(c => c.category === id))}\n${cards.filter(c => c.category === id && c.quantity > 0).map(c => `${c.quantity} ${c.name} ${importSet(c.set)} ${c.number}`).join("\n")}`).join("\n\n") + "\n\nTotal Cards: 60\n";
}
export function rankDecks(decks: Deck[], mode: Mode) {
  const valid = decks.filter(d => validateDeck(d.cards).length === 0);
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
