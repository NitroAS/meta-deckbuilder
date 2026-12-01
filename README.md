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

### Adaptação ao meta inteiro

O painel **Gerar nova lista** é separado dos três seletores de listas publicadas. Permite recomendar um arquétipo pelo campo esperado ou adaptar um arquétipo escolhido. Os pesos iniciais usam share de **pontos**, apenas como aproximação editável: os presets e os campos numéricos alteram o cenário e o servidor normaliza os pesos para 100%.

**Reestruturar para o meta** (padrão): `synthesizeDeck` escolhe uma estrutura publicada do mesmo arquétipo com techs justificadas pelo campo. Copia juntos todos os Pokémon, energias e Treinadores de motor, preservando as impressões e quantidades de evolução, busca, compra, recuperação, estádio e ACE SPEC da doadora. Só redistribui slots de uma lista explícita de Treinadores flexíveis genéricos (gust, mobilidade e disrupção), dentro das quantidades observadas em duas listas reais, com soma fixa e validação completa. Munkidori com energia de Escuridão e Dusknoir com sua linha são considerados apenas como estruturas completas; nunca enxertados sem seus pré-requisitos. A escolha é uma hipótese mecânica, não uma taxa de vitória prevista.

A reestruturação exige uma mudança real de pelo menos três cartas no pacote de Pokémon/energias e uma composição final diferente de **todas as listas da amostra**, agregando quantidades por nome canônico: mudar arte/impressão não fabrica novidade. Se nenhuma mistura nova e segura existir, tenta techs conservadoras e avisa quando o resultado ainda é uma composição publicada. Não afirma ineditismo fora da amostra. No automático, consulta em paralelo no máximo os três melhores arquétipos com cobertura suficiente e prefere um resultado novo entre eles; a seleção explícita nunca muda de arquétipo.

Uma estrutura diferente só entra se aumentar a quantidade de alguma tech justificada pelo campo, não por conter a mesma tech já presente na base. Se o motor da base já responde ao cenário e a amostra não oferece outro pacote justificável, tenta uma composição nova apenas de slots flexíveis em torno desse motor e identifica o resultado como **proporções recalibradas**, não como reestruturação. Assim uma amostra ao vivo sem a variante Dusknoir não recebe automaticamente o mesmo pacote Dudunsparce ex nos dois presets. As mesmas travas de intervalo observado, soma fixa, validade e novidade continuam valendo.

O relatório mostra as etapas sucessivas (estrutura e depois slots flexíveis), imagens ampliáveis das cartas que entram/saem, núcleo preservado, Pokémon/energias da doadora, fontes e custos. As imagens do baralho também aparecem por padrão. A metadata opcional de síntese passa pelos validadores de persistência, preservando compatibilidade com decks salvos anteriores. `POST /api/adapt` aceita `strategy: "rebuild" | "tech"`; omitir usa `rebuild`.

**Adicionar techs pontuais** mantém o caminho conservador abaixo.

`POST /api/adapt` recebe `{ archetypeId: "auto" | "284" | ..., weights?: { "339": 60, ... } }`. O Limitless Labs fornece W/L/T de Masters dos três eventos concluídos mais recentes nos últimos 30 dias. IDs de famílias são mapeados explicitamente em `matchups.ts`; variantes adversárias são agrupadas. A taxa histórica usa os registros brutos: `(vitórias + empates/3) / registros`. A confiança usa partidas independentes (espelhos exatos contam uma vez, sem alterar a taxa da família): `(taxa * partidas + 10) / (partidas + 20)`, com taxa entre 0 e 1. O índice pondera esse resultado pelo campo; 20 partidas neutras reduzem confiança em amostras pequenas. Dados ausentes valem 50% no índice e aparecem como **Sem dados**. A escolha automática exige cobertura de pelo menos 70% do campo com dez partidas por confronto. Isso não é previsão de vitória da lista nova.

Partindo de uma lista-base real, `adaptDeck` faz no máximo duas adaptações. Cada carta precisa existir numa lista **do mesmo arquétipo**; os cortes só usam slots excedentes em relação à doadora, preservando ao menos uma cópia e sem cortar energias, atacantes principais, linhas de evolução ou busca/compra protegida. Cópias extras de suportes explicitamente permitidos podem ser reduzidas. Dunsparce + Dudunsparce ex pode entrar como linha completa mesmo que a base não a jogue; outras regras incluem Mist Energy contra efeitos de ataques, Psyduck contra habilidades de auto-nocaute (sem Dusknoir próprio) e Budew como hipótese de atraso de Itens. Texto das cartas, listas doadoras, entradas/saídas, custos e limitações ficam no relatório. Se não houver doadora/cortes seguros, a lista é mantida e o motivo aparece; não se força uma mistura. As estatísticas continuam sendo do arquétipo original, não são atribuídas ao autor da base nem às trocas.

O fallback de confrontos tem data própria, eventos e links de origem; falha parcial também é sinalizada. Para atualizá-lo explicitamente: `npx tsx scripts/matchups-snapshot.ts`. Não roda durante o build. A matriz não cobre automaticamente decks novos sem mapeamento nem adversários fora do ranking. As techs são heurísticas conservadoras e precisam de teste em jogo.

```sh
npm run typecheck
npm test
npm run build
```

Testes cobrem integridade das listas do snapshot, limite de cópias por nome, Pokémon Básico, ACE SPEC entre nomes e categorias, regras especiais, metadados desconhecidos/expirados, reimpressões, exportação completa, seleção de listas reais e exclusão do formato japonês. Os testes do snapshot usam a data de verificação registrada, para não expirar a suíte conforme o relógio avança. CI executa as verificações em cada PR/push. `postcss` tem override para a versão corrigida compatível com Next 15.

## Créditos

Dados e imagens: Limitless TCG. Pokémon e suas marcas pertencem à The Pokémon Company, Nintendo, Creatures e Game Freak. O projeto não é afiliado a essas organizações.
