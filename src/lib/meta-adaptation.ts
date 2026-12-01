import { countCards, rankDecks, validateDeck } from "./decks";
import type { Archetype, Card, Deck, Source } from "./types";
import type { FieldWeight, MatchupData, Recommendation, TechChange } from "./adaptation-types";

export function normalizeField(archetypes: Archetype[], input?: Record<string, number>): FieldWeight[] {
  if (input && (Object.keys(input).some(id => !archetypes.some(a => a.id === id)) || Object.values(input).some(n => typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100))) throw new Error("Pesos do meta inválidos.");
  const entries = archetypes.map(a => ({ id: a.id, name: a.name, weight: input ? input[a.id] ?? 0 : a.share }));
  const total = entries.reduce((n, e) => n + e.weight, 0);
  if (total <= 0) throw new Error("Informe ao menos um adversário com peso maior que zero.");
  return entries.map(e => ({ ...e, weight: e.weight / total * 100 }));
}

export function recommendArchetypes(archetypes: Archetype[], field: FieldWeight[], data: MatchupData): Recommendation[] {
  return archetypes.map(a => {
    const matchups = field.map(opponent => {
      const rows = data.records.filter(r => r.from === a.id && r.to === opponent.id);
      const { wins, losses, ties } = rows.reduce((acc, r) => ({ wins: acc.wins + r.wins, losses: acc.losses + r.losses, ties: acc.ties + r.ties }), { wins: 0, losses: 0, ties: 0 });
      const outcomes = wins + losses + ties;
      const matches = rows.reduce((n, r) => n + (r.games ?? r.wins + r.losses + r.ties), 0);
      const historical = outcomes ? (wins + ties / 3) / outcomes * 100 : null;
      return { ...opponent, matches, historical,
        // Twenty neutral prior games reduce small-sample overconfidence.
        adjusted: ((historical ?? 50) / 100 * matches + 10) / (matches + 20) * 100, sources: [...new Set(rows.flatMap(r => r.sources))] };
    });
    return { id: a.id, name: a.name, score: matchups.reduce((n, r) => n + r.adjusted * r.weight / 100, 0), coverage: matchups.filter(r => r.matches >= 10).reduce((n, r) => n + r.weight, 0), matchups };
  }).sort((a, b) => b.score - a.score || b.coverage - a.coverage);
}

export const supportedRecommendations = (recommendations: Recommendation[]) => recommendations.filter(r => r.coverage >= 70);

type Tech = { name: string; ids: string[]; targetIds: string[]; minimum: number; reason: string; source: string; prerequisite?: string; basicEnergyFloor?: number; conflicts?: string[] };
export const techs: Tech[] = [
  { name: "Dudunsparce ex", ids: ["JTG-121", "JTG-178", "ASC-164"], targetIds: ["339", "341"], minimum: 12,
    prerequisite: "Dunsparce", basicEnergyFloor: 3,
    reason: "Tenacious Tail causa 60 por Pokémon ex adversário em jogo: uma opção contra a mesa de Basic Box. Destructive Drill ignora efeitos no Ativo e pode atingir Crustle; exige três energias e preparação. Não garante o nocaute nem melhora estatística medida.", source: "https://limitlesstcg.com/cards/JTG/121" },
  { name: "Mist Energy", ids: ["TEF-161"], targetIds: ["284"], minimum: 18,
    reason: "Protege o Pokémon equipado de efeitos de ataques, como os contadores de Phantom Dive. Não evita dano direto nem contadores de habilidades e não substitui energia colorida necessária.", source: "https://limitlesstcg.com/cards/TEF/161" },
  { name: "Psyduck", ids: ["ASC-39", "ASC-226", "MEP-7"], targetIds: ["382"], minimum: 12, conflicts: ["Dusknoir", "Dusclops"],
    reason: "Damp desliga habilidades que exigem o próprio nocaute, como as de Dusknoir. Afeta os dois lados; por isso não entra junto de Dusknoir/Dusclops próprios.", source: "https://limitlesstcg.com/cards/ASC/39" },
  { name: "Budew", ids: ["ASC-16", "PRE-4", "ASC-221"], targetIds: ["320", "322", "352", "376"], minimum: 25,
    reason: "Itchy Pollen atrasa Itens usados para desenvolver o campo. É uma hipótese de tempo contra decks de preparação, não uma vitória garantida; ocupa o ataque do turno.", source: "https://limitlesstcg.com/cards/PRE/4" },
];
const sourceOf = ({ cards: _cards, ...source }: Deck): Source => source;
const quantity = (cards: Card[], name: string) => cards.filter(c => c.name === name).reduce((n, c) => n + c.quantity, 0);

export function adaptDeck(decks: Deck[], field: FieldWeight[]) {
  const ranked = rankDecks(decks, "consensus");
  if (!ranked.length) throw new Error("Sem lista-base válida para adaptar.");
  const base = ranked[0];
  let cards = base.cards.map(c => ({ ...c }));
  const changes: TechChange[] = [], retained: { name: string; reason: string }[] = [], warnings: string[] = [];
  const wanted = techs.map(tech => ({ tech, pressure: field.filter(f => tech.targetIds.includes(f.id)).reduce((n, f) => n + f.weight, 0) }))
    .filter(t => t.pressure >= t.tech.minimum).sort((a, b) => b.pressure - a.pressure);
  for (const { tech } of wanted) {
    if (quantity(cards, tech.name)) { retained.push({ name: tech.name, reason: tech.reason }); continue; }
    if (changes.length >= 2) break;
    if (tech.conflicts?.some(name => quantity(cards, name))) { warnings.push(`${tech.name} não adicionado: conflita com o motor de habilidades próprio.`); continue; }
    let applied = false;
    for (const donor of ranked.filter(d => d.cards.some(c => tech.ids.includes(c.id)))) {
      const addition = donor.cards.find(c => tech.ids.includes(c.id))!;
      const added: Card[] = [{ ...addition, quantity: 1 }];
      if (tech.prerequisite && !quantity(cards, tech.prerequisite)) {
        const basic = donor.cards.find(c => c.name === tech.prerequisite);
        if (!basic) continue;
        added.unshift({ ...basic, quantity: 1 });
      }
      // Only cut donor-supported spare Trainers or explicitly allowed support
      // Pokémon. Never remove energy, evolution lines, or protected search/draw.
      const protectedNames = /Rare Candy|Ultra Ball|Buddy-Buddy Poffin|Poké Pad|Iono|Lillie|Dawn|Hilda|Professor|N's|Night Stretcher/i;
      const optionalSupport = new Set(["Munkidori", "Budew", "Hawlucha", "Dudunsparce"]);
      const candidates = cards.filter(c => (c.category === "trainer" || optionalSupport.has(c.name)) && c.quantity >= 2 && !protectedNames.test(c.name) && c.quantity > quantity(donor.cards, c.name))
        .sort((a, b) => (b.quantity - quantity(donor.cards, b.name)) - (a.quantity - quantity(donor.cards, a.name)));
      const removed: Card[] = [];
      let remaining = countCards(added);
      for (const candidate of candidates) {
        const take = Math.min(remaining, candidate.quantity - 1, candidate.quantity - quantity(donor.cards, candidate.name));
        if (take > 0) { removed.push({ ...candidate, quantity: take }); remaining -= take; }
        if (!remaining) break;
      }
      if (remaining) continue;
      let next = cards.map(c => ({ ...c, quantity: c.quantity - (removed.find(r => r.id === c.id)?.quantity ?? 0) }));
      next.push(...added);
      if (tech.basicEnergyFloor && countCards(next.filter(c => c.category === "energy")) < tech.basicEnergyFloor) continue;
      // Adding Mist never removes a colored energy; all other engines remain.
      if (validateDeck(next).length) continue;
      next = next.filter(c => c.quantity > 0);
      cards = next;
      changes.push({ name: tech.name, reason: tech.reason, targets: field.filter(f => tech.targetIds.includes(f.id) && f.weight > 0).map(f => f.name), added, removed, source: sourceOf(donor), cardSource: tech.source });
      applied = true; break;
    }
    if (!applied) warnings.push(`${tech.name}: sem doadora do mesmo arquétipo e cortes seguros na amostra. Nenhuma carta foi forçada.`);
  }
  if (!changes.length) warnings.push("Nenhuma troca segura foi encontrada para este cenário; o núcleo publicado foi mantido, com análise dos confrontos.");
  return { base, cards, changes, retained, warnings };
}
