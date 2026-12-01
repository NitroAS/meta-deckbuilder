import { getCardRules } from "./card-catalog";
import { countCards, rankDecks, validateDeck } from "./decks";
import { adaptDeck, techs } from "./meta-adaptation";
import type { BuildStrategy, FieldWeight, Synthesis, TechChange } from "./adaptation-types";
import type { Card, Deck, Source } from "./types";

const sourceOf = ({ cards: _cards, ...source }: Deck): Source => source;
const nameOf = (card: Card) => getCardRules(card)?.name ?? card.name;
const quantities = (cards: Card[]) => {
  const result = new Map<string, number>();
  for (const card of cards) result.set(nameOf(card), (result.get(nameOf(card)) ?? 0) + card.quantity);
  return result;
};

// Ignore artwork/printing changes: they must never count as a new composition.
export const composition = (cards: Card[]) => JSON.stringify([...quantities(cards)].filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)));
export function cardDifference(before: Card[], after: Card[]) {
  const amounts = quantities(before);
  return after.flatMap(card => {
    const existing = amounts.get(nameOf(card)) ?? 0;
    amounts.set(nameOf(card), Math.max(0, existing - card.quantity));
    const difference = Math.max(0, card.quantity - existing);
    return difference ? [{ ...card, quantity: difference }] : [];
  });
}

const structuralTechs: (typeof techs[number] & { needsDarkness?: boolean })[] = [...techs,
  { name: "Munkidori", ids: ["TWM-95"], targetIds: ["284"], minimum: 18, needsDarkness: true,
    reason: "Adrena-Brain permite mover até três contadores de um Pokémon próprio para um adversário quando Munkidori tem Energia de Escuridão. Pode reaproveitar contadores de Phantom Dive; exige energia e não evita o dano original. O pacote mantém a energia da doadora.", source: "https://limitlesstcg.com/cards/TWM/95" },
  { name: "Dusknoir", ids: ["SFA-20", "PRE-37"], targetIds: ["284", "336", "350"], minimum: 25, prerequisite: "Duskull", conflicts: ["Psyduck"],
    reason: "Cursed Blast coloca 13 contadores em um Pokémon adversário e nocauteia o próprio Dusknoir. Pode pressionar básicos e estágios de preparação de Dragapult, Festival e Alakazam, mas entrega um Prêmio e requer a linha evolutiva completa. Não é um ganho de confronto medido.", source: "https://limitlesstcg.com/cards/SFA/20" },
];

function presentTechs(cards: Card[], field: FieldWeight[]) {
  const amounts = quantities(cards);
  return structuralTechs.flatMap(tech => {
    const targets = field.filter(f => tech.targetIds.includes(f.id) && f.weight > 0);
    const pressure = targets.reduce((sum, f) => sum + f.weight, 0);
    if (pressure < tech.minimum || !cards.some(c => c.quantity > 0 && tech.ids.includes(c.id)) ||
      (tech.prerequisite && !amounts.get(tech.prerequisite)) ||
      tech.conflicts?.some(name => amounts.get(name)) ||
      (tech.basicEnergyFloor && countCards(cards.filter(c => c.category === "energy")) < tech.basicEnergyFloor) ||
      (tech.needsDarkness && !cards.some(c => c.quantity > 0 && c.name === "Darkness Energy" && getCardRules(c)?.basicEnergy))) return [];
    return [{ name: tech.name, reason: tech.reason, cardSource: tech.source, targets: targets.map(f => f.name), pressure }];
  });
}

// These cards have no evolution, colored-energy or archetype-specific prerequisite.
// All other Trainers (including draw/search, recovery, stadiums and ACE SPEC)
// remain EXACTLY as played in the structural donor, not guessed independently.
const flexibleTrainers = new Set(["Boss's Orders", "Counter Catcher", "Crushing Hammer", "Enhanced Hammer", "Special Red Card", "Switch", "Pokégear 3.0", "Pokémon Catcher", "Hand Trimmer"]);

function blendTrainers(frame: Deck, anchor: Deck, frameWeight: number): Card[] | null {
  const frameQty = quantities(frame.cards), anchorQty = quantities(anchor.cards);
  const pool = new Map([...anchor.cards, ...frame.cards].filter(c => c.category === "trainer").map(c => [nameOf(c), c]));
  const slots = [...pool].map(([name, card]) => {
    const current = frameQty.get(name) ?? 0, other = anchorQty.get(name) ?? 0;
    const flexible = flexibleTrainers.has(name) && !getCardRules(card)?.aceSpec;
    const functionalFloor = current && (name === "Boss's Orders" || name === "Switch") ? 1 : 0;
    const min = flexible ? Math.max(Math.min(current, other), functionalFloor) : current;
    const max = flexible ? Math.max(current, other) : current;
    const desired = flexible ? current * frameWeight + other * (1 - frameWeight) : current;
    return { card, min, max, desired, quantity: Math.max(min, Math.min(max, Math.round(desired))) };
  });
  const budget = countCards(frame.cards.filter(c => c.category === "trainer"));
  let remaining = budget - slots.reduce((n, s) => n + s.quantity, 0);
  while (remaining) {
    const step = remaining > 0 ? 1 : -1;
    const options = slots.filter(s => step > 0 ? s.quantity < s.max : s.quantity > s.min);
    if (!options.length) return null;
    // Minimum squared error to the two published quantity profiles. Stable tie
    // breaking makes an identical field + sample reproducible, not random novelty.
    options.sort((a, b) =>
      ((a.quantity + step - a.desired) ** 2 - (a.quantity - a.desired) ** 2) -
      ((b.quantity + step - b.desired) ** 2 - (b.quantity - b.desired) ** 2) || a.card.name.localeCompare(b.card.name));
    options[0].quantity += step;
    remaining -= step;
  }
  const fixed = frame.cards.filter(c => c.category !== "trainer" || !flexibleTrainers.has(nameOf(c)) || getCardRules(c)?.aceSpec);
  return [...fixed.map(c => ({ ...c })), ...slots.filter(s => s.quantity > 0 && flexibleTrainers.has(nameOf(s.card)) && !getCardRules(s.card)?.aceSpec).map(s => ({ ...s.card, quantity: s.quantity }))];
}

function summarize(base: Deck, cards: Card[], decks: Deck[], strategy: BuildStrategy, outcome: Synthesis["outcome"], structure?: Synthesis["structure"]): Synthesis {
  const removed = quantities(base.cards);
  const preserved = cards.flatMap(card => {
    const keep = Math.min(card.quantity, removed.get(nameOf(card)) ?? 0);
    removed.set(nameOf(card), (removed.get(nameOf(card)) ?? 0) - keep);
    return keep && card.category === "pokemon" ? [{ ...card, quantity: keep }] : [];
  });
  return { strategy, outcome, novel: !decks.some(d => composition(d.cards) === composition(cards)), changedCopies: countCards(cardDifference(base.cards, cards)), preserved, ...(structure ? { structure } : {}) };
}

function builtResult(base: Deck, frame: Deck, anchor: Deck, cards: Card[], ranked: Deck[], field: FieldWeight[], restructured: boolean) {
  const reasons = presentTechs(frame.cards, field);
  const targets = [...new Set(reasons.flatMap(r => r.targets))];
  const changes: TechChange[] = [];
  if (restructured) changes.push({ kind: "structure", name: "Reestruturação do deck", reason: `Pokémon, energias e motor de Treinadores vêm juntos da lista de ${frame.player}, preservando linhas evolutivas e custos de energia. O pacote inclui ${reasons.map(r => r.name).join(" e ")} para o campo esperado. É uma hipótese de construção, não uma melhora medida.`, targets, added: cardDifference(base.cards, frame.cards), removed: cardDifference(frame.cards, base.cards), source: sourceOf(frame), cardSource: reasons[0].cardSource });
  changes.push({ kind: "consistency", name: "Ajuste dos slots flexíveis", reason: "Quantidades combinadas entre duas listas reais do mesmo arquétipo. Busca, compra, recuperação, estádios, ACE SPEC, Pokémon e energias da estrutura foram preservados; as cartas abaixo disputam os mesmos slots. A fonte comprova as cartas e os intervalos de quantidade, não o desempenho desta mistura.", targets, added: cardDifference(frame.cards, cards), removed: cardDifference(cards, frame.cards), source: sourceOf(anchor), cardSource: sourceOf(anchor).url });
  const structure = { source: sourceOf(frame), pokemon: frame.cards.filter(c => c.category === "pokemon"), energy: frame.cards.filter(c => c.category === "energy"), reasons: reasons.map(({ name, reason, cardSource }) => ({ name, reason, cardSource })) };
  return { base, cards, changes, retained: reasons.map(({ name, reason }) => ({ name, reason })), warnings: [restructured ? "A nova composição difere das listas da amostra, mas ainda precisa ser testada em partidas. Reestruturar pode reduzir outras opções da lista-base." : "O motor da base já contém techs para este campo. Foram recalibrados apenas slots flexíveis, sem fingir uma troca de estrutura ou adicionar um pacote sem justificativa."], synthesis: summarize(base, cards, ranked, "rebuild", restructured ? "restructured" : "refined", structure) };
}

export function synthesizeDeck(decks: Deck[], field: FieldWeight[], strategy: BuildStrategy = "rebuild") {
  const ranked = rankDecks(decks, "consensus");
  if (!ranked.length) throw new Error("Sem lista-base válida para adaptar.");
  const base = ranked[0];
  const published = new Set(ranked.map(d => composition(d.cards)));
  if (strategy === "rebuild") {
    const frames = ranked.map(deck => ({ deck, reasons: presentTechs(deck.cards, field) }))
      .filter(({ reasons }) => reasons.length > 0)
      .sort((a, b) => b.reasons.reduce((n, r) => n + r.pressure, 0) - a.reasons.reduce((n, r) => n + r.pressure, 0) || a.deck.place - b.deck.place);
    const baselinePressure = presentTechs(base.cards, field).reduce((n, r) => n + r.pressure, 0);
    const baselineQuantities = quantities(base.cards);
    for (const { deck: frame, reasons } of frames) {
      if (frame.id === base.id || reasons.reduce((n, r) => n + r.pressure, 0) < baselinePressure) continue;
      // A different engine is justified by ADDITIONAL field-relevant capacity,
      // not merely a tech already present in exactly the same quantity in base.
      const frameQuantities = quantities(frame.cards);
      if (!reasons.some(r => (frameQuantities.get(r.name) ?? 0) > (baselineQuantities.get(r.name) ?? 0))) continue;
      // A restructure changes a real Pokemon/energy package, not only artwork.
      const frameCore = frame.cards.filter(c => c.category !== "trainer");
      const baseCore = base.cards.filter(c => c.category !== "trainer");
      if (composition(frameCore) === composition(baseCore) || Math.max(countCards(cardDifference(baseCore, frameCore)), countCards(cardDifference(frameCore, baseCore))) < 3) continue;
      for (const anchor of ranked) for (const frameWeight of [0.5, 0.75, 0.25]) {
        if (anchor.id === frame.id) continue;
        const cards = blendTrainers(frame, anchor, frameWeight);
        if (!cards || validateDeck(cards).length || published.has(composition(cards))) continue;
        return builtResult(base, frame, anchor, cards, ranked, field, true);
      }
    }
    // Live best-result samples may omit a particular evolution variant. If base
    // already carries the relevant counter, refine supported flexible slots
    // around that intact motor rather than add an unrelated Pokemon package.
    if (presentTechs(base.cards, field).length) {
      for (const anchor of ranked) for (const frameWeight of [0.5, 0.75, 0.25]) {
        if (anchor.id === base.id) continue;
        const cards = blendTrainers(base, anchor, frameWeight);
        if (cards && !validateDeck(cards).length && !published.has(composition(cards))) return builtResult(base, base, anchor, cards, ranked, field, false);
      }
    }
  }
  const result = adaptDeck(decks, field);
  const synthesis = summarize(result.base, result.cards, ranked, strategy, result.changes.length ? "teched" : "unchanged");
  const warnings = [...result.warnings];
  if (strategy === "rebuild") warnings.unshift("Não houve reestruturação nova segura com as estruturas e proporções disponíveis. Foram tentadas techs pontuais sem desmontar o motor.");
  if (!synthesis.novel) warnings.push("Esta composição já consta na amostra; não é uma lista nova. Nenhuma troca aleatória foi feita só para parecer inédita.");
  return { ...result, synthesis, warnings };
}
