"use client";

import Image from "next/image";
import type { Adaptation } from "@/lib/adaptation-types";
import type { Card } from "@/lib/types";

const percentage = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

function CardGallery({ cards, sign = "", onPreview }: { cards: Card[]; sign?: string; onPreview: (card: Card) => void }) {
  return <div className="change-card-gallery">{cards.map((card, i) => <button type="button" className="change-card" key={`${card.id}-${i}`} onClick={() => onPreview(card)} aria-label={`Ampliar ${card.name}, ${sign}${card.quantity} cópia${card.quantity === 1 ? "" : "s"}`}>
    <span className="change-card-count">{sign}{card.quantity}×</span>
    <Image src={card.image || "/icon.svg"} alt={card.name} width={130} height={182} sizes="(max-width: 760px) 35vw, 130px" unoptimized />
    <strong>{card.name}</strong><small>{card.set} {card.number}</small>
  </button>)}</div>;
}

export function AdaptationReport({ adaptation: a, edited, onPreview }: { adaptation: Adaptation; edited: boolean; onPreview: (card: Card) => void }) {
  const synthesis = a.synthesis;
  const outcome = synthesis?.outcome === "restructured" ? "estrutura reconstruída" : synthesis?.outcome === "refined" ? "proporções recalibradas" : a.changes.length ? "techs para o cenário" : "estrutura mantida";
  return <section className="adapt-report" aria-labelledby="adapt-report-title">
    <span className="section-kicker">PLANO CONTRA O META INTEIRO</span>
    <h3 id="adapt-report-title">{a.archetypeName} · {outcome}</h3>
    <p>{edited ? "Você alterou esta lista; o plano e a comparação abaixo descrevem a geração original." : "As escolhas abaixo consideram a distribuição de adversários informada. Clique em qualquer carta para ver a imagem ampliada."}</p>
    {a.automatic && <p>A escolha automática compara as três primeiras opções com cobertura suficiente e prioriza uma composição nova entre elas. O maior índice histórico, sozinho, não decide a lista.</p>}
    {synthesis && <div className="synthesis-summary">
      <span><strong>{synthesis.novel ? "Nova na amostra" : "Composição já publicada"}</strong><small>{synthesis.novel ? "Não repete as 60 cartas de nenhuma lista analisada." : "Sem combinação inédita segura; nenhuma novidade foi inventada."}</small></span>
      <span><strong>{synthesis.changedCopies} {synthesis.changedCopies === 1 ? "carta redistribuída" : "cartas redistribuídas"}</strong><small>Comparação por nome com a lista-base, não por arte.</small></span>
      <span><strong>{synthesis.outcome === "restructured" ? "Pacote completo" : "Motor preservado"}</strong><small>{synthesis.outcome === "restructured" ? "Pokémon, energias e motor vêm juntos da doadora." : "Trocas pontuais, sem reconstruir o motor."}</small></span>
    </div>}

    <h4>O que mudou nas 60 cartas</h4>
    {synthesis?.outcome === "restructured" && <p>Primeiro trocamos a estrutura; depois ajustamos os slots flexíveis. Os painéis são etapas sucessivas, não duas listas separadas. As impressões finais estão no baralho abaixo.</p>}
    {!a.changes.length && <p>Não foi encontrada uma troca compatível com evidência suficiente; nenhuma carta foi forçada.</p>}
    {a.changes.map((change, i) => <article className="tech-change" key={i}>
      <strong>{i + 1}. {change.name}</strong>
      <p>{change.reason}</p>
      <div className="change-columns">
        <section className="cards-added" aria-label={`Entram: ${change.name}`}><h5>Entram</h5><CardGallery cards={change.added} sign="+" onPreview={onPreview} /></section>
        <section className="cards-removed" aria-label={`Saem: ${change.name}`}><h5>Saem</h5><CardGallery cards={change.removed} sign="−" onPreview={onPreview} /></section>
      </div>
      <small>Campo considerado: {change.targets.join(", ")}. Custo: menos cópias e opções das cartas removidas; desempenho precisa ser validado em partidas.</small>
      <div className="change-sources"><a href={change.cardSource} target="_blank" rel="noreferrer">{change.kind === "consistency" ? "Referência das proporções" : "Texto da carta-chave"} ↗</a><a href={change.source.url} target="_blank" rel="noreferrer">Lista doadora: {change.source.player} ↗</a></div>
    </article>)}

    {synthesis?.structure && <details className="structure-details"><summary>Por que esta estrutura? Ver Pokémon e energias da doadora</summary>
      {synthesis.structure.reasons.map(r => <p key={r.name}><strong>{r.name}:</strong> {r.reason} <a href={r.cardSource} target="_blank" rel="noreferrer">Texto da carta ↗</a></p>)}
      <p><a href={synthesis.structure.source.url} target="_blank" rel="noreferrer">Estrutura publicada por {synthesis.structure.source.player} ↗</a>. Linhas, energias, busca, compra e recuperação preservadas desta fonte; apenas slots flexíveis de Treinadores foram combinados.</p>
      <CardGallery cards={[...synthesis.structure.pokemon, ...synthesis.structure.energy]} onPreview={onPreview} />
    </details>}
    {!!synthesis?.preserved.length && <details><summary>Núcleo de Pokémon preservado da base ({synthesis.preserved.reduce((n, c) => n + c.quantity, 0)} cartas)</summary><p>Quantidades em comum por nome. As imagens mostram as impressões usadas na nova lista.</p><CardGallery cards={synthesis.preserved} onPreview={onPreview} /></details>}
    {a.retained.length > 0 && !synthesis?.structure && <details><summary>Techs presentes e mantidas ({a.retained.length})</summary>{a.retained.map(r => <p key={r.name}><strong>{r.name}:</strong> {r.reason}</p>)}</details>}
    {a.warnings.map((warning, i) => <p className="adapt-warning" key={i}>{warning}</p>)}

    <h4>Como o arquétipo se posiciona no campo</h4>
    <div className="adapt-recommendations">{a.recommendations.map((r, i) => <div key={r.id}><small>{i + 1}ª opção no cenário</small><strong>{r.name}</strong><span>Índice histórico: {percentage(r.score)}</span></div>)}</div>
    <p className="adapt-caveat">O índice é da família original, não desta composição: média ponderada de (vitórias + empates/3), com 20 partidas neutras para reduzir amostras pequenas. Ausência de dados recebe 50%, não uma vitória inventada. Cobertura do arquétipo escolhido com ao menos 10 partidas: {percentage(a.assessment.coverage)}.</p>
    <details><summary>Confrontos que o plano precisa enfrentar</summary>
      <p>Histórico das famílias de decks, sem medir o efeito das alterações. Confira especialmente os resultados abaixo de 50% e as lacunas.</p>
      <div className="matchup-table-wrap" role="region" aria-label="Tabela de confrontos" tabIndex={0}><table className="matchup-table"><thead><tr><th>Adversário</th><th>Peso esperado</th><th>Partidas</th><th>Histórico</th><th>Fonte</th></tr></thead><tbody>{a.assessment.matchups.filter(r => r.weight > 0).sort((x, y) => y.weight - x.weight).map(r => <tr key={r.id}><th>{r.name}</th><td>{percentage(r.weight)}</td><td>{r.matches || "—"}</td><td className={r.historical !== null && r.historical < 50 ? "matchup-risk" : ""}>{r.historical === null ? "Sem dados" : percentage(r.historical)}{r.matches > 0 && r.matches < 10 && <small>amostra pequena</small>}</td><td>{r.sources[0] ? <a href={r.sources[0]} target="_blank" rel="noreferrer">Limitless ↗</a> : "—"}</td></tr>)}</tbody></table></div>
      <p className="adapt-caveat">Eventos: {a.events.map(e => `${e.name} (${e.date})`).join(" · ") || "Sem eventos disponíveis"}. Consulta: {new Date(a.matchupsFetchedAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })}. Variantes são agrupadas por família; adversários fora do ranking não entram no cenário.</p>
    </details>
    {a.matchupsStale && <p className="stale-warning">Confrontos em snapshot ou consulta parcial. Confira a data e as fontes antes de decidir.</p>}
  </section>;
}
