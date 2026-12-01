"use client";

import { useState } from "react";
import { ArrowRight, Loader2, SlidersHorizontal, Sparkles } from "lucide-react";
import type { Generated, Meta } from "@/lib/types";
import type { Adaptation } from "@/lib/adaptation-types";

type Props = { meta: Meta; busy: boolean; onBusy: (busy: boolean) => void; onError: (error: string) => void; onGenerated: (data: Generated) => void };
const percentage = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

export function MetaAdapter({ meta, busy, onBusy, onError, onGenerated }: Props) {
  const [archetypeId, setArchetypeId] = useState("auto");
  const [error, setError] = useState("");
  const [weights, setWeights] = useState<Record<string, number> | undefined>();
  const defaults = Object.fromEntries(meta.archetypes.map(a => [a.id, a.share]));
  function preset(id: string) {
    const rest = meta.archetypes.filter(a => a.id !== id).reduce((n, a) => n + a.share, 0);
    setWeights(Object.fromEntries(meta.archetypes.map(a => [a.id, a.id === id ? 60 : Math.round(a.share / rest * 400) / 10])));
  }
  async function generate() {
    onBusy(true); onError(""); setError("");
    try {
      const response = await fetch("/api/adapt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archetypeId, weights }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível adaptar a lista.");
      onGenerated(data);
    } catch (error) { setError(error instanceof TypeError ? "Falha de conexão. Verifique sua internet e tente novamente." : error instanceof Error ? error.message : "Não foi possível adaptar a lista."); }
    finally { onBusy(false); }
  }
  const total = Object.values(weights ?? defaults).reduce((n, w) => n + w, 0);
  return <section className="meta-adapter" aria-labelledby="adapt-title">
    <div className="adapt-intro"><span className="section-kicker">NOVO / CONSTRUA PARA O CAMPO</span><h2 id="adapt-title">O meta mudou.<br /><span>Sua lista também.</span></h2><p>Pondere os adversários, escolha o arquétipo ou deixe o MetaLab recomendar. O gerador monta 60 cartas com techs de listas reais compatíveis, sem desmontar o núcleo.</p><p className="adapt-example">Muito Basic Box? Uma linha Dunsparce + Dudunsparce ex pode entrar quando houver doadora do mesmo arquétipo e espaço seguro.</p></div>
    <div className="adapt-controls"><label className="field-label" htmlFor="adapt-archetype">QUAL DECK VOCÊ QUER ADAPTAR?</label><select id="adapt-archetype" value={archetypeId} onChange={e => setArchetypeId(e.target.value)} disabled={busy}><option value="auto">Recomendar pelo meta inteiro</option>{meta.archetypes.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}</select>
      <div className="field-presets"><button disabled={busy} onClick={() => setWeights(undefined)} aria-pressed={!weights}>Meta do Limitless</button><button disabled={busy} onClick={() => preset("339")}>Muito Basic Box</button><button disabled={busy} onClick={() => preset("284")}>Muito Dragapult</button></div>
      <details className="field-editor"><summary><SlidersHorizontal size={15} /> Ajustar meu meta esperado</summary><p>Pesos relativos, normalizados para 100%. O padrão usa pontos de torneio como aproximação, não participação real de jogadores.</p><div className="field-weight-grid">{meta.archetypes.map(a => <label key={a.id}><span>{a.name}</span><input type="number" min={0} max={100} step="any" aria-label={`Peso de ${a.name}`} value={(weights ?? defaults)[a.id] ?? 0} disabled={busy} onChange={e => setWeights({ ...(weights ?? defaults), [a.id]: Number(e.target.value) })} /></label>)}</div></details>
      {error && <p role="alert">{error}</p>}
      <button className="generate-button" onClick={generate} disabled={busy || total <= 0}>{busy ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}{busy ? "Analisando o meta..." : "Gerar lista adaptada"}<ArrowRight size={17} /></button><p className="adapt-disclaimer">Confrontos reais do Limitless Labs + regras de compatibilidade. Nenhuma lista vence todo adversário; as novas trocas precisam de teste em jogo.</p>
    </div>
  </section>;
}

export function AdaptationReport({ adaptation: a, edited }: { adaptation: Adaptation; edited: boolean }) {
  return <section className="adapt-report" aria-labelledby="adapt-report-title"><span className="section-kicker">PLANO CONTRA O META INTEIRO</span><h3 id="adapt-report-title">{a.archetypeName} · {a.changes.length ? "lista construída para o cenário" : "núcleo mantido"}</h3><p>{edited ? "Você alterou esta lista; o plano abaixo descreve a geração original." : "As escolhas abaixo consideram a distribuição de adversários informada."}</p>
    <div className="adapt-recommendations">{a.recommendations.map((r, i) => <div key={r.id}><small>{i + 1}ª opção no cenário</small><strong>{r.name}</strong><span>Índice histórico: {percentage(r.score)}</span></div>)}</div>
    <p className="adapt-caveat">O índice é do arquétipo original, não desta lista nova: média ponderada de (vitórias + empates/3), com 20 partidas neutras para reduzir amostras pequenas. Ausência de dados recebe 50%, não uma vitória inventada. Cobertura com ao menos 10 partidas: {percentage(a.assessment.coverage)}.</p>
    <h4>O que mudou nas 60 cartas</h4>{a.changes.length === 0 && <p>Não foi encontrada uma troca compatível com evidência suficiente; nenhuma carta foi forçada.</p>}
    {a.changes.map((change, i) => <article className="tech-change" key={i}><strong>{change.name}</strong><div className="tech-slots"><span>Entra: {change.added.map(c => `${c.quantity} ${c.name}`).join(" + ")}</span><span>Sai: {change.removed.map(c => `${c.quantity} ${c.name}`).join(" + ")}</span></div><p>{change.reason}</p><small>Alvos: {change.targets.join(", ")}. Cortes conservadores apoiados na doadora; custo: menos cópias dos slots removidos.</small><div><a href={change.cardSource} target="_blank" rel="noreferrer">Texto da carta ↗</a><a href={change.source.url} target="_blank" rel="noreferrer">Lista doadora: {change.source.player} ↗</a></div></article>)}
    {a.retained.length > 0 && <details><summary>Techs já presentes e mantidas ({a.retained.length})</summary>{a.retained.map(r => <p key={r.name}><strong>{r.name}:</strong> {r.reason}</p>)}</details>}
    {a.warnings.map((warning, i) => <p className="adapt-warning" key={i}>{warning}</p>)}
    <h4>Confrontos que o plano precisa enfrentar</h4><p>Histórico das famílias de decks, sem medir o efeito das techs. Confira especialmente os resultados abaixo de 50% e as lacunas.</p>
    <div className="matchup-table-wrap" role="region" aria-label="Tabela de confrontos" tabIndex={0}><table className="matchup-table"><thead><tr><th>Adversário</th><th>Peso esperado</th><th>Partidas</th><th>Histórico</th><th>Fonte</th></tr></thead><tbody>{a.assessment.matchups.filter(r => r.weight > 0).sort((x, y) => y.weight - x.weight).map(r => <tr key={r.id}><th>{r.name}</th><td>{percentage(r.weight)}</td><td>{r.matches || "—"}</td><td className={r.historical !== null && r.historical < 50 ? "matchup-risk" : ""}>{r.historical === null ? "Sem dados" : percentage(r.historical)}{r.matches > 0 && r.matches < 10 && <small> amostra pequena</small>}</td><td>{r.sources[0] ? <a href={r.sources[0]} target="_blank" rel="noreferrer">Limitless ↗</a> : "—"}</td></tr>)}</tbody></table></div>
    <p className="adapt-caveat">Eventos: {a.events.map(e => `${e.name} (${e.date})`).join(" · ") || "Sem eventos disponíveis"}. Consulta: {new Date(a.matchupsFetchedAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })}. Variantes são agrupadas por família; adversários fora do ranking não entram no cenário.</p>
    {a.matchupsStale && <p className="stale-warning">Confrontos em snapshot ou consulta parcial. Confira a data e as fontes antes de decidir.</p>}
  </section>;
}
