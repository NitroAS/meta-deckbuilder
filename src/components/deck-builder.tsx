"use client";

import Image from "next/image";
import { MetaAdapter, AdaptationReport } from "./meta-adapter";
import { hasDeckEdits } from "@/lib/deck-edits";
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BarChart3, Bookmark, Check, ChevronDown, CircleHelp, Copy, ExternalLink, FlaskConical, Grid2X2, Layers3, List, Loader2, Minus, Plus, Search, ShieldCheck, Sparkles, Trash2, Trophy, X, Zap } from "lucide-react";
import { categories, countCards, exportDeck, validateDeck } from "@/lib/decks";
import { addSaved, readSaved, savedDecksKey, updateSaved, type Saved } from "@/lib/saved-decks";
import { isGenerated, isMeta, normalizeSearch, requestJson } from "@/lib/client-data";
import type { Archetype, Card, Generated, Meta, Mode } from "@/lib/types";
import type { BuildStrategy } from "@/lib/adaptation-types";

const modes: { id: Mode; title: string; description: string }[] = [
  { id: "consensus", title: "Lista representativa", description: "Uma lista real com escolhas próximas às demais da amostra." },
  { id: "competitive", title: "Melhor resultado", description: "A melhor colocação entre as listas analisadas." },
  { id: "explore", title: "Explorar variações", description: "Veja outras listas disponíveis para o mesmo deck." },
];
const formatDate = (date: string) => new Date(date).toLocaleDateString("pt-BR", { timeZone: "UTC" });
function Sprite({ archetype }: { archetype: Archetype }) { return <span className="sprites">{archetype.sprites.slice(0, 2).map(src => <Image key={src} src={src} alt="" width={42} height={42} unoptimized />)}</span>; }

export function DeckBuilder({ initialMeta }: { initialMeta: Meta }) {
  const [meta, setMeta] = useState(initialMeta);
  const [selected, setSelected] = useState(initialMeta.archetypes[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>("consensus");
  const [tab, setTab] = useState<"builder" | "saved">("builder");
  const [query, setQuery] = useState("");
  const [generated, setGenerated] = useState<Generated | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [metaStatus, setMetaStatus] = useState<"loading" | "ready" | "error">("loading");
  const [metaAttempt, setMetaAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const [help, setHelp] = useState(false);
  const [view, setView] = useState<"list" | "grid">("grid");
  const [zoom, setZoom] = useState<Card | null>(null);
  const [deckName, setDeckName] = useState("");
  const iterations = useRef<Record<string, number>>({});
  const resultRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const generationRef = useRef<AbortController | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const archetype = meta.archetypes.find(a => a.id === selected);
  const issues = generated ? validateDeck(cards) : [];
  const total = countCards(cards);
  const modified = generated !== null && hasDeckEdits(cards, generated.deck.cards);
  const search = normalizeSearch(query);
  const visibleArchetypes = meta.archetypes.filter(a => normalizeSearch(a.name).includes(search));

  useEffect(() => {
    const controller = new AbortController();
    setMetaStatus("loading");
    requestJson("/api/meta", isMeta, { signal: controller.signal, timeout: 15000 }).then(next => {
      if (controller.signal.aborted) return;
      setMeta(next); setSelected(current => next.archetypes.some(a => a.id === current) ? current : next.archetypes[0].id); setMetaStatus("ready");
    }).catch(() => { if (!controller.signal.aborted) { setMetaStatus("error"); setMeta(current => ({ ...current, stale: true })); } });
    return () => controller.abort();
  }, [metaAttempt]);
  useEffect(() => {
    const syncSaved = () => { try { setSaved(readSaved(localStorage)); setStorageError(""); } catch { setStorageError("Não foi possível ler seus decks salvos. Os dados existentes não foram alterados. Verifique as permissões do navegador ou use uma cópia exportada."); } };
    syncSaved();
    const onStorage = (event: StorageEvent) => { if (event.key === savedDecksKey || event.key === null) syncSaved(); };
    window.addEventListener("storage", onStorage);
    setStorageReady(true);
    return () => { window.removeEventListener("storage", onStorage); generationRef.current?.abort(); };
  }, []);
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [error]);
  useEffect(() => { if (help) dialogRef.current?.showModal(); else dialogRef.current?.close(); }, [help]);
  useEffect(() => { if (zoom) previewRef.current?.showModal(); else previewRef.current?.close(); }, [zoom]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), savedNotice ? 8000 : 4000); return () => clearTimeout(timer); }, [notice, savedNotice]);

  function cancelGeneration() { generationRef.current?.abort(); generationRef.current = null; setBusy(false); }
  function selectArchetype(id: string) { cancelGeneration(); setSelected(id); setError(""); }
  function selectMode(next: Mode) { cancelGeneration(); setMode(next); setError(""); }
  function persist(update: (latest: Saved[]) => Saved[]) { try { setSaved(updateSaved(localStorage, update)); setError(""); return true; } catch { setError("Não foi possível salvar neste navegador. Exporte a lista para guardar uma cópia."); return false; } }
  async function generate() {
    if (!archetype || generationRef.current) return;
    const controller = new AbortController();
    generationRef.current = controller;
    setBusy(true); setError("");
    try {
      const index = iterations.current[selected] ?? 0;
      const params = new URLSearchParams({ id: selected, mode, index: String(index) });
      const data = await requestJson(`/api/generate?${params}`, isGenerated, { signal: controller.signal });
      if (controller.signal.aborted || generationRef.current !== controller) return;
      setGenerated(data); setCards(data.deck.cards); setDeckName(archetype.name);
      if (mode === "explore") iterations.current[selected] = index + 1;
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Erro ao buscar listas."); }
    finally { if (generationRef.current === controller) { generationRef.current = null; setBusy(false); } }
  }
  function adjust(id: string, delta: number) {
    setCards(current => current.map(card => card.id === id ? { ...card, quantity: Math.max(0, Math.min(card.basicEnergy ? 60 : 4, card.quantity + delta)) } : card));
  }
  async function generateAdapted(archetypeId: string, weights?: Record<string, number>, strategy: BuildStrategy = "rebuild") {
    cancelGeneration();
    const controller = new AbortController(); generationRef.current = controller;
    setBusy(true); setError("");
    try {
      const data = await requestJson("/api/adapt", isGenerated, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archetypeId, strategy, ...(weights ? { weights } : {}) }), signal: controller.signal, timeout: 55000 });
      if (controller.signal.aborted || generationRef.current !== controller) return;
      if (!data.adaptation) throw new Error("O serviço retornou uma adaptação incompleta. Tente novamente.");
      setGenerated(data); setCards(data.deck.cards); setDeckName(`${data.adaptation.archetypeName} adaptado`); setSelected(data.adaptation.archetypeId);
      setView("grid");
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (error) { if (!controller.signal.aborted) throw error; }
    finally { if (generationRef.current === controller) { generationRef.current = null; setBusy(false); } }
  }
  function save() {
    if (!generated) return;
    const currentIssues = validateDeck(cards);
    if (currentIssues.length) { setError(currentIssues.join(" ")); return; }
    const item: Saved = { key: crypto.randomUUID(), name: deckName.trim() || "Meu deck", generated, cards, savedAt: new Date().toISOString() };
    try { setSaved(addSaved(localStorage, item)); setError(""); setNotice("Deck salvo neste navegador."); setSavedNotice(true); }
    catch (e) { setError(e instanceof Error && e.message.includes("50 decks") ? e.message : "Não foi possível salvar neste navegador. Exporte a lista para guardar uma cópia."); }
  }
  async function copy() {
    const currentIssues = validateDeck(cards);
    if (currentIssues.length) { setError(currentIssues.join(" ")); return; }
    try { await navigator.clipboard.writeText(exportDeck(cards)); setSavedNotice(false); setNotice("Lista copiada! Pronta para importar no TCG Live."); }
    catch { setError("A cópia foi bloqueada pelo navegador. Use Baixar .txt."); }
  }
  function download() {
    const currentIssues = validateDeck(cards);
    if (currentIssues.length) { setError(currentIssues.join(" ")); return; }
    const url = URL.createObjectURL(new Blob([exportDeck(cards)], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${deckName.replace(/[^\p{L}\p{N}-]/gu, "-") || "deck"}.txt`; link.click(); URL.revokeObjectURL(url);
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="MetaLab início"><span className="brand-icon"><FlaskConical size={23} /></span>meta<span className="brand-light">lab</span><span className="brand-dot">.</span></a>
      <div className="workspace-label">SEU LABORATÓRIO DE DECKS</div>
      <nav aria-label="Navegação principal">
        <button className={tab === "builder" ? "nav-item active" : "nav-item"} aria-current={tab === "builder" ? "page" : undefined} onClick={() => setTab("builder")}><Layers3 size={19} />Gerador de decks<span className="nav-marker" /></button>
        <button className={tab === "saved" ? "nav-item active" : "nav-item"} aria-current={tab === "saved" ? "page" : undefined} onClick={() => { cancelGeneration(); setTab("saved"); window.scrollTo({ top: 0 }); }}><Bookmark size={19} />Meus decks<span className="nav-count">{saved.length}</span></button>
        <a className="nav-item" href={meta.source} target="_blank" rel="noreferrer"><BarChart3 size={19} />Meta no Limitless<ArrowUpRight size={15} className="nav-external" /></a>
      </nav>
      <div className="sidebar-bottom"><div className="tip-icon"><Zap size={19} /></div><h3>Menos teoria.<br />Mais jogo.</h3><p>O próximo deck da sua jornada começa com dados reais.</p><button onClick={() => setHelp(true)}>Como funciona <ArrowRight size={15} /></button></div>
      <div className="sidebar-footer"><span className="online-dot" /> Pokémon TCG · Standard</div>
    </aside>

    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb">Meu espaço <span>/</span> <strong>{tab === "builder" ? "Gerador de decks" : "Meus decks"}</strong></div><button className="help-button" onClick={() => setHelp(true)}><CircleHelp size={17} /> Como funciona</button><span className="avatar" aria-label="Treinador">T</span></header>
      <main>
        {storageError && <div role="alert" className="error-message">{storageError}</div>}
        {tab === "builder" && <div className="request-status" role="status">{metaStatus === "loading" ? "Atualizando ranking… Você já pode gerar com os dados disponíveis." : metaStatus === "error" ? <>Não foi possível atualizar o ranking. Exibindo dados de {formatDate(meta.fetchedAt)}. <button onClick={() => setMetaAttempt(current => current + 1)}>Tentar novamente</button></> : meta.stale ? <>Limitless indisponível. Exibindo snapshot de {formatDate(meta.fetchedAt)}.</> : "Ranking atualizado."}</div>}
        {tab === "builder" ? <>
          <section className="hero">
            <div className="hero-copy"><div className="eyebrow"><span /> META ATUAL. POSSIBILIDADES REAIS.</div><h1>Seu próximo deck<br />começa no <span>meta.</span></h1><p>Monte seu primeiro baralho com uma lista real de torneio.<br className="desktop-break" /> O meta é o conjunto de decks em destaque nas competições.</p><a className="hero-start primary-button" href="#generator">Começar meu primeiro deck <ArrowRight size={16} /></a><div className="hero-pills"><span><ShieldCheck size={15} /> Listas reais de torneios</span><span><Layers3 size={15} /> Sempre 60 cartas na geração</span></div></div>
            <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="art-spark spark-one">✦</div><div className="art-spark spark-two">+</div><div className="hero-card card-back"><div className="card-back-circle" /><FlaskConical size={36} /></div><div className="hero-card front-card"><Image src="https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/TWM/TWM_130_R_EN_LG.png" alt="" width={180} height={252} unoptimized priority /></div><div className="floating-label"><span><Trophy size={16} /></span><div>Jogue com referência<strong>Construa sua próxima vitória.</strong></div></div></div>
          </section>

          <section className="first-deck-guide" aria-labelledby="first-deck-title"><h2 id="first-deck-title">Seu primeiro deck em 3 passos</h2><ol><li><strong>Escolha um deck</strong><span>Já deixamos um selecionado. O ranking não mede facilidade nem preço.</span></li><li><strong>Gere a lista de 60 cartas</strong><span>Comece com “Lista representativa” e conheça as cartas antes de ajustar.</span></li><li><strong>Copie e experimente</strong><span>Importe no Pokémon TCG Live para treinar antes de comprar cartas.</span></li></ol></section>

          <section className="stats-strip" aria-label="Dados do meta"><div><span className="stat-icon"><BarChart3 size={20} /></span><p>Arquétipos no radar<strong>{meta.archetypes.length} <small>principais decks</small></strong></p></div><div><span className="stat-icon"><Trophy size={20} /></span><p>Base competitiva<strong>Últimos 30 dias</strong></p></div><div><span className="stat-icon"><ShieldCheck size={20} /></span><p>Formato de jogo<strong>Standard <small>· Masters</small></strong></p></div><a href={meta.source} target="_blank" rel="noreferrer"><span className={meta.stale ? "snapshot-dot" : "online-dot"} />{meta.stale ? "Dados de referência" : "Fonte: Limitless TCG"}<ArrowUpRight size={15} /></a></section>

          <MetaAdapter meta={meta} busy={busy} onGenerate={generateAdapted} onCancel={cancelGeneration} />
          <div className="builder-layout">
            <section className="meta-section"><div className="section-heading"><div><span className="section-kicker">01 / EXPLORE</span><h2>O que está em jogo<span> agora</span></h2><p>Arquétipo é um tipo de deck, geralmente identificado pelos Pokémon principais.</p></div><span className="small-tag">STANDARD</span></div>
              <div className="mobile-selection"><span>Selecionado<strong>{archetype?.name ?? "Escolha um arquétipo"}</strong></span><a href="#generator">Criar lista <ArrowRight size={16} /></a></div>
              <div className="search-field"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar um deck..." aria-label="Buscar um deck" maxLength={200} /><span>{visibleArchetypes.length}</span>{query && <button className="clear-search" onClick={() => setQuery("")} aria-label="Limpar busca"><X size={16} /></button>}</div>
              <div className="table-header"><span>TIPO DE DECK</span><span>% DOS PONTOS <CircleHelp size={12} aria-label="Percentual dos pontos de torneio, não taxa de vitória" /></span></div>
              <div className="archetype-list">{visibleArchetypes.map((a, index) => <button key={a.id} className={`archetype ${selected === a.id ? "selected" : ""}`} onClick={() => selectArchetype(a.id)} aria-pressed={selected === a.id}><span className="rank">{String(a.rank).padStart(2, "0")}</span><Sprite archetype={a} /><span className="archetype-name">{a.name}{index === 0 && !search && <span className="leader-label">LÍDER DO RANKING</span>}</span><span className="share-value">{a.share.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%<span className="share-track"><span style={{ width: `${Math.min(a.share * 2, 100)}%` }} /></span></span><span className="radio-indicator">{selected === a.id && <span />}</span></button>)}</div>
              {!visibleArchetypes.length && <div className="empty-search" role="status">Nenhum deck encontrado. Tente outro nome.</div>}
              <div className="data-note"><span className="online-dot" /><span>Consulta: {formatDate(meta.fetchedAt)} · Ranking por pontos, não por taxa de vitória.</span><a href={meta.source} target="_blank" rel="noreferrer" aria-label="Ver ranking no Limitless"><ExternalLink size={13} /></a></div>
            </section>

            <aside className="generator-panel" id="generator" tabIndex={-1} aria-label="Gerar minha primeira lista"><div className="panel-topline"><span className="section-kicker">02 / CRIE SUA LISTA</span><span className="mini-flask"><FlaskConical size={17} /></span></div><h2>Do meta para a mesa.</h2><p className="panel-intro">Não sabe qual escolher? Experimente o deck já selecionado. Você pode trocar depois.</p><label className="field-label" htmlFor="archetype">DECK ESCOLHIDO</label><div className="select-wrap"><select id="archetype" value={selected} onChange={e => selectArchetype(e.target.value)}>{meta.archetypes.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select><ChevronDown size={16} /></div><span className="field-label preference-label">QUAL É O SEU OBJETIVO?</span><div className="mode-options" role="radiogroup" aria-label="Objetivo da lista">{modes.map(option => <label key={option.id} className={`mode-option ${mode === option.id ? "chosen" : ""}`}><input className="radio-indicator mode-radio" type="radio" name="deck-objective" value={option.id} checked={mode === option.id} onChange={() => selectMode(option.id)} /><span><strong>{option.title}</strong><small>{option.description}</small></span>{option.id === "consensus" && <Sparkles size={16} />}</label>)}</div><button className="generate-button" onClick={generate} disabled={busy || !selected}>{busy ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}{busy ? "Analisando listas..." : "Gerar minha lista"}{!busy && <ArrowRight size={18} />}</button>{busy && <p className="pending-request" role="status">Consultando listas. Você pode cancelar ou trocar de opção. <button onClick={cancelGeneration}>Cancelar consulta</button></p>}<p className="generation-note"><ShieldCheck size={13} /> Listas publicadas. Sem cartas inventadas.</p><div className="panel-footer"><span className="mini-info">i</span><p>A geração seleciona uma lista real de 60 cartas. A amostra reúne até 8 listas com melhores colocações no período.</p></div></aside>
          </div>
        </> : <section className="saved-section"><span className="section-kicker">SUA COLEÇÃO</span><h1>Meus decks<span>.</span></h1><p>Suas listas ficam salvas somente neste navegador.</p>{storageReady && !saved.length && !storageError ? <div className="empty-state"><Bookmark size={38} /><h2>Sua próxima ideia mora aqui.</h2><p>Gere uma lista e salve para ajustar antes da próxima partida.</p><button className="primary-button" onClick={() => setTab("builder")}>Explorar o meta <ArrowRight size={16} /></button></div> : <div className="saved-grid">{saved.map(item => <article className="saved-card" key={item.key}><span><Layers3 size={22} /></span><h2>{item.name}</h2><p>{countCards(item.cards)} cartas · Salvo em {formatDate(item.savedAt)}</p><div><button onClick={() => { cancelGeneration(); setError(""); setTab("builder"); setGenerated(item.generated); setCards(item.cards); setDeckName(item.name); setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 100); }}>Abrir lista <ArrowUpRight size={16} /></button><button aria-label={`Excluir ${item.name}`} onClick={() => persist(latest => latest.filter(d => d.key !== item.key))}><Trash2 size={16} /></button></div></article>)}</div>}</section>}

        {error && <div ref={errorRef} role="alert" className="error-message">{error}<button onClick={() => setError("")} aria-label="Fechar erro"><X size={16} /></button></div>}
        {generated && tab === "builder" && <section className="result-section" ref={resultRef}><div className="result-heading"><div><span className="section-kicker">SUA PRÓXIMA JOGADA</span><div className="deck-name"><input aria-label="Nome do deck" value={deckName} maxLength={100} onChange={e => setDeckName(e.target.value)} /><span className={issues.length ? "invalid-count" : "valid-count"}>{total}/60</span></div><p>{modified ? "Lista personalizada" : generated.adaptation ? "Adaptação ao meta" : modes.find(m => m.id === generated.mode)?.title} · {generated.sampleSize} listas analisadas · {generated.uniqueLists} listas únicas</p></div><div className="view-toggle"><button className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="Visualizar lista"><List size={18} /></button><button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} aria-label="Visualizar cartas"><Grid2X2 size={18} /></button></div></div>
          <div className="source-banner"><Trophy size={19} /><div><strong>{generated.adaptation?.changes.length ? "Síntese MetaLab · base: " : ""}{generated.deck.player} · {generated.deck.place}º lugar</strong><span>{generated.deck.event} · {formatDate(generated.deck.date)}</span></div><a href={generated.deck.url} target="_blank" rel="noreferrer">{generated.adaptation ? "Ver lista-base" : "Ver original"} <ArrowUpRight size={15} /></a></div>
          {generated.stale && <p className="stale-warning">O Limitless não retornou listas recentes nesta consulta. Exibindo dados de referência de {formatDate(generated.fetchedAt)}; confira a fonte antes de competir.</p>}
          <div className="result-footer"><p><ShieldCheck size={16} />{issues.length ? "Ajuste a lista para exportar." : "Standard · 60 cartas · Básico, cópias e regras conferidos"}<small>Standard consultado nas últimas 24 h. Gere novamente para atualizar a verificação.</small></p><div className="result-actions"><button onClick={() => { setCards(generated.deck.cards); }} disabled={!modified}>Restaurar</button><button onClick={save} disabled={issues.length > 0}><Bookmark size={16} />Salvar no navegador</button><button onClick={download} disabled={issues.length > 0}><ArrowDownToLine size={16} />Baixar .txt</button><button className="primary-button" onClick={copy} disabled={issues.length > 0}><Copy size={16} />Copiar lista</button></div></div>
          <details className="export-guide"><summary>Como usar esta lista no Pokémon TCG Live?</summary><ol><li>Clique em <strong>Copiar lista</strong> para copiar as 60 cartas.</li><li>No Editor de Baralho do Pokémon TCG Live, crie um baralho e escolha <strong>Importar</strong> para usar o texto copiado.</li><li>Confira as cartas que faltam na sua coleção antes de jogar. Importar a lista não concede as cartas.</li></ol><p><strong>Baixar .txt</strong> guarda uma cópia: abra o arquivo e copie todo o texto quando quiser importar. <strong>Salvar no navegador</strong> guarda aqui, apenas neste navegador.</p></details>
          {generated.adaptation && <><p className="adapt-caveat">As trocas do MetaLab não foram jogadas pelo autor da base nem têm taxa de vitória medida.</p><AdaptationReport adaptation={generated.adaptation} edited={modified} onPreview={setZoom} /></>}
          {issues.length > 0 && <div className="validation-errors" role="alert">{issues.map(issue => <p key={issue}>{issue}</p>)}</div>}
          <div className="list-guide"><h3>Entenda sua lista</h3><p>Um baralho completo precisa ter 60 cartas. Use + e − para ajustar; clique no nome ou na imagem para ampliar a carta.</p><p>Os nomes e as imagens vêm do Limitless em inglês, como no texto de exportação. A sigla e o número abaixo do nome identificam a coleção e a carta; use-os para encontrar a versão em português.</p></div>
          <div className={`deck-sections ${view}`}>{categories.map(category => <div className="deck-category" key={category.id}><h3><span className={`category-dot ${category.id}`} />{category.label}<span>{countCards(cards.filter(c => c.category === category.id))}</span></h3><div className="category-cards">{cards.filter(c => c.category === category.id).map(card => <div className={`deck-card-entry ${card.quantity === 0 ? "removed-card" : ""}`} key={card.id}>{view === "grid" && <button className="card-image-button" onClick={() => setZoom(card)} aria-label={`Ampliar ${card.name}`}><Image src={card.image || "/icon.svg"} alt={card.name} width={170} height={238} unoptimized /></button>}<button className="card-entry-name" onClick={() => setZoom(card)}><strong>{card.name}</strong><small>{card.set} {card.number}</small></button><div className="quantity-control"><button aria-label={`Remover uma ${card.name}`} disabled={card.quantity === 0} onClick={() => adjust(card.id, -1)}><Minus size={12} /></button><span>{card.quantity}</span><button aria-label={`Adicionar uma ${card.name}`} disabled={card.quantity >= (card.basicEnergy ? 60 : 4)} onClick={() => adjust(card.id, 1)}><Plus size={12} /></button></div></div>)}</div></div>)}</div>
        </section>}
        <footer className="page-footer"><span className="footer-brand">meta<strong>lab.</strong></span><p>Feito para quem joga. Baseado em quem compete.</p><a href="https://limitlesstcg.com" target="_blank" rel="noreferrer">Dados por Limitless TCG <ArrowUpRight size={13} /></a><small>Projeto independente. Não afiliado à Pokémon, Nintendo, Creatures ou Limitless. Imagens e marcas pertencem aos seus respectivos titulares.</small></footer>
      </main>
    </div>
    {notice && <div className="toast" role="status"><Check size={18} /><span>{notice}</span>{savedNotice && <button onClick={() => { cancelGeneration(); setTab("saved"); setNotice(""); window.scrollTo({ top: 0 }); }}>Ver em Meus decks <ArrowRight size={16} /></button>}</div>}
    <dialog ref={dialogRef} aria-labelledby="help-title" onCancel={() => setHelp(false)} onClick={e => { if (e.target === e.currentTarget) setHelp(false); }}><button className="modal-close" onClick={() => setHelp(false)} aria-label="Fechar explicação"><X size={20} /></button><span className="section-kicker">DADOS, NÃO ADIVINHAÇÃO</span><h2 id="help-title">Do primeiro deck à primeira partida.</h2><h3>Entenda os termos</h3><p><strong>Deck (baralho):</strong> as 60 cartas usadas para jogar. <strong>Meta:</strong> os decks em destaque nas competições. <strong>Arquétipo:</strong> um tipo de deck, identificado pelos Pokémon principais.</p><p><strong>Standard (Padrão):</strong> formato em que só determinadas coleções são permitidas; elas mudam com a rotação. <strong>Masters:</strong> categoria etária dos torneios usados como referência, não um nível de dificuldade.</p><p>O MetaLab consulta o ranking Standard Masters dos últimos 30 dias no Limitless TCG. O percentual exibido é a participação nos pontos de torneio — não uma taxa de vitória ou de uso.</p><h3>Como a lista é escolhida?</h3><p><strong>Lista representativa:</strong> compara as quantidades por nome em até 8 listas com melhores colocações no período e escolhe a lista real mais próxima da média (menor distância absoluta). Não monta uma mistura de cartas.</p><p><strong>Melhor resultado:</strong> escolhe a melhor colocação da amostra; empate favorece o evento mais recente.</p><p><strong>Explorar variações:</strong> percorre as listas únicas disponíveis. Amostras pequenas podem retornar a mesma lista.</p><h3>Atualização e transparência</h3><p>Consultas ficam em cache por até uma hora. Se a fonte falhar, uma base salva, com a data visível, mantém o site utilizável com aviso. Listas de Standard japonês são excluídas. O gerador não usa IA nem promete vantagem competitiva.</p><p>Você pode ajustar quantidades, copiar para o TCG Live e baixar a lista. Decks salvos ficam apenas neste navegador; limpar os dados do site os remove.</p><a className="text-link" href={meta.source} target="_blank" rel="noreferrer">Conferir dados originais <ExternalLink size={14} /></a></dialog>
    <dialog aria-label="Detalhes da carta" className="card-preview" ref={previewRef} onCancel={() => setZoom(null)} onClick={e => { if (e.target === e.currentTarget) setZoom(null); }}><button className="modal-close" onClick={() => setZoom(null)} aria-label="Fechar carta"><X size={20} /></button>{zoom && <><Image src={zoom.image || "/icon.svg"} alt={zoom.name} width={350} height={490} unoptimized /><h2>{zoom.name}</h2><p>{zoom.set} {zoom.number}</p></>}</dialog>
  </div>;
}
