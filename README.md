# MetaLab

Gerador de decklists Pokémon TCG em português, baseado em resultados reais do [Limitless TCG](https://limitlesstcg.com/decks?time=1months&format=standard&division=ma). Projeto independente inspirado nas integrações Limitless e visualização de cartas de [NitroAS/pokemon](https://github.com/NitroAS/pokemon).

## Executar

Node.js 22 ou superior, sem chaves ou banco de dados.

```sh
npm ci
npm run dev
```

`npm run build && npm start` executa a versão de produção. `PORT` controla a porta. Deploy compatível com Vercel (preset Next.js), sem variáveis obrigatórias.

## Funcionalidades

- Ranking dos 16 principais arquétipos Standard Masters dos últimos 30 dias.
- Geração com três objetivos: lista mais representativa, melhor colocação e exploração de variantes.
- Listas completas de 60 cartas com jogador, evento, data e link original.
- Visualização por lista/cartas, ampliação, ajuste de quantidades, restauração, cópia e download para TCG Live.
- Decks pessoais salvos no localStorage do navegador (sem conta; não sincroniza entre dispositivos).

## Método e limites

O share é a **participação nos pontos de torneio**, não taxa de vitória nem presença nas mesas. O servidor lê páginas públicas do Limitless (não há API pública oficial para esse ranking). Parsing usa Cheerio e somente caminhos Limitless fixos/IDs validados; o cliente não envia URLs de terceiros.

Para cada arquétipo, são analisadas até 8 listas **únicas** com as melhores colocações em resultados Standard Masters dos últimos 30 dias (dias UTC, incluindo hoje). Standard japonês é excluído explicitamente. A ordenação por colocação e depois data ocorre **antes** da deduplicação e do limite: IDs de lista compartilhados preservam a melhor colocação, com desempate pelo resultado mais recente. Assim, um resultado vencedor mais antigo não é descartado só porque há oito listas no torneio mais recente. A amostra limitada e orientada a resultados não representa a frequência de uso, todos os jogadores nem todos os torneios; colocações de eventos diferentes não medem a mesma dificuldade.

**Lista representativa:** por nome, calcula a quantidade média de cada carta na amostra e escolhe a lista publicada com a menor soma das distâncias absolutas para essas médias. Empate favorece a melhor colocação. Não cria uma lista híbrida nem usa IA.

**Melhor resultado:** menor colocação da amostra, com desempate pela data mais recente. **Explorar variações:** percorre as listas únicas ordenadas por representatividade; sem variantes, repete a única opção.

Só listas com 60 cartas, pelo menos um Pokémon Básico e até 4 cópias por nome (exceto energia básica) entram na geração. As regras são consultadas por impressão (coleção/número) no catálogo internacional do Limitless: Standard atual, reimpressões válidas, ACE SPEC (uma carta no deck inteiro, incluindo Energia), Pokémon Radiante (um no deck) e Prism Star (um por nome). Não se presume legalidade pela coleção ou pelo evento antigo. Impressões desconhecidas, nomes inconsistentes ou verificação com mais de 24 horas bloqueiam geração, salvamento e exportação até nova consulta. Cartas removidas (quantidade zero) não contam.

A geração atualiza os metadados necessários na fonte, com cache de uma hora. O snapshot de regras permite uso temporário sem a fonte, mas não mantém legalidade antiga indefinidamente; decks salvos precisam ser gerados novamente quando a verificação expira. `npm run card-rules` atualiza explicitamente o catálogo das impressões do snapshot; `npm run snapshot` atualiza listas e catálogo. Mudanças futuras de regras dependem da atualização do catálogo da fonte; consulte as [regras oficiais](https://www.pokemon.com/us/play-pokemon/about/tournaments-rules-and-resources) e a [rotação 2026](https://www.pokemon.com/us/news/2026-pokemon-tcg-standard-format-rotation-announcement) para o dia do torneio. Uma marca antiga pode continuar válida por reimpressão, como Pokégear 3.0 SVI 186.

Exportação usa os cabeçalhos ingleses do TCG Live, contagem de entradas por seção, quantidade total calculada, código de promo `SVP → PR-SV` e nomes de Energia básica com símbolos (`Basic {P} Energy`, por exemplo). Quantidades editadas são revalidadas antes de salvar, copiar ou baixar; a própria função de exportação recusa listas inválidas.

Respostas e páginas de origem usam cache de uma hora. Se Limitless falhar ou não retornar listas completas, o site usa um snapshot datado e mostra aviso; não trata dados antigos como atuais. `npm run snapshot` atualiza o fallback de forma explícita, consultando as fontes (não roda no build). A data exibida é a de consulta/cache, não a do último torneio. Imagens de cartas e sprites são servidas pelo CDN Limitless; dependem da disponibilidade externa.

## Verificação

```sh
npm run typecheck
npm test
npm run build
```

Testes cobrem integridade das listas do snapshot, limite de cópias por nome, Pokémon Básico, ACE SPEC entre nomes e categorias, regras especiais, metadados desconhecidos/expirados, reimpressões, exportação completa, seleção de listas reais e exclusão do formato japonês. Os testes do snapshot usam a data de verificação registrada, para não expirar a suíte conforme o relógio avança. CI executa as verificações em cada PR/push. `postcss` tem override para a versão corrigida compatível com Next 15.

## Créditos

Dados e imagens: Limitless TCG. Pokémon e suas marcas pertencem à The Pokémon Company, Nintendo, Creatures e Game Freak. O projeto não é afiliado a essas organizações.
