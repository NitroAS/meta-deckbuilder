"use client";

import { useState } from "react";
import { ArrowRight, Loader2, SlidersHorizontal, Sparkles } from "lucide-react";
import type { Meta } from "@/lib/types";
import type { BuildStrategy } from "@/lib/adaptation-types";
export { AdaptationReport } from "./adaptation-report";

type Props = { meta: Meta; busy: boolean; onGenerate: (id: string, weights: Record<string, number> | undefined, strategy: BuildStrategy) => Promise<void>; onCancel: () => void };

export function MetaAdapter({ meta, busy, onGenerate, onCancel }: Props) {
  const [archetypeId, setArchetypeId] = useState("auto");
  const [strategy, setStrategy] = useState<BuildStrategy>("rebuild");
  const [error, setError] = useState("");
  const [weights, setWeights] = useState<Record<string, number> | undefined>();
  const defaults = Object.fromEntries(meta.archetypes.map(a => [a.id, a.share]));
  function preset(id: string) {
    const rest = meta.archetypes.filter(a => a.id !== id).reduce((n, a) => n + a.share, 0);
    setWeights(Object.fromEntries(meta.archetypes.map(a => [a.id, a.id === id ? 60 : Math.round(a.share / rest * 400) / 10])));
  }
  async function generate() {
    setError("");
    try {
      await onGenerate(archetypeId, weights, strategy);
    } catch (error) { setError(error instanceof TypeError ? "Falha de conexão. Verifique sua internet e tente novamente." : error instanceof Error ? error.message : "Não foi possível adaptar a lista."); }
  }
  const total = Object.values(weights ?? defaults).reduce((n, w) => n + w, 0);
  return <section className="meta-adapter" aria-labelledby="adapt-title">
    <div className="adapt-intro"><span className="section-kicker">NOVO / CONSTRUA PARA O CAMPO</span><h2 id="adapt-title">O meta mudou.<br /><span>Reconstrua sua lista.</span></h2><p>Crie uma composição para o campo esperado, não apenas uma cópia publicada. Combine uma estrutura competitiva completa com ajustes apoiados em outras listas reais do mesmo arquétipo, ou faça apenas techs pontuais.</p><p className="adapt-example">Muito Basic Box? A linha Dunsparce + Dudunsparce ex pode vir com uma nova distribuição de Pokémon e energias. Você vê as imagens, o que entra, o que sai e cada fonte.</p></div>
    <div className="adapt-controls"><label className="field-label" htmlFor="adapt-archetype">QUAL DECK VOCÊ QUER ADAPTAR?</label><select id="adapt-archetype" value={archetypeId} onChange={e => setArchetypeId(e.target.value)} disabled={busy}><option value="auto">Recomendar pelo meta inteiro</option>{meta.archetypes.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}</select>
      <fieldset className="build-strategy" disabled={busy}><legend>COMO CONSTRUIR?</legend><label><input type="radio" name="build-strategy" value="rebuild" checked={strategy === "rebuild"} onChange={() => setStrategy("rebuild")} /><span><strong>Reestruturar para o meta</strong><small>Pacote completo de Pokémon, energias e motor; novos ajustes de slots.</small></span></label><label><input type="radio" name="build-strategy" value="tech" checked={strategy === "tech"} onChange={() => setStrategy("tech")} /><span><strong>Adicionar techs pontuais</strong><small>Mantenha a estrutura e faça poucas trocas compatíveis.</small></span></label></fieldset>
      <div className="field-presets"><button disabled={busy} onClick={() => setWeights(undefined)} aria-pressed={!weights}>Meta do Limitless</button><button disabled={busy} onClick={() => preset("339")}>Muito Basic Box</button><button disabled={busy} onClick={() => preset("284")}>Muito Dragapult</button></div>
      <details className="field-editor"><summary><SlidersHorizontal size={15} /> Ajustar meu meta esperado</summary><p>Pesos relativos, normalizados para 100%. O padrão usa pontos de torneio como aproximação, não participação real de jogadores.</p><div className="field-weight-grid">{meta.archetypes.map(a => <label key={a.id}><span>{a.name}</span><input type="number" min={0} max={100} step="any" aria-label={`Peso de ${a.name}`} value={(weights ?? defaults)[a.id] ?? 0} disabled={busy} onChange={e => setWeights({ ...(weights ?? defaults), [a.id]: Number(e.target.value) })} /></label>)}</div></details>
      {error && <p role="alert">{error}</p>}
      {busy && <button onClick={onCancel}>Cancelar consulta</button>}
      <button className="generate-button" onClick={generate} disabled={busy || total <= 0}>{busy ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}{busy ? "Analisando o meta..." : "Gerar nova lista"}<ArrowRight size={17} /></button><p className="adapt-disclaimer">60 cartas Standard, fontes rastreáveis e novidade conferida contra a amostra. Se não houver combinação segura, o relatório avisa e não inventa trocas. Precisa de teste em partidas.</p>
    </div>
  </section>;
}
