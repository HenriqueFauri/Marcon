# Padrão visual do Marcon

Leia antes de criar ou mudar qualquer tela. O padrão foi definido pelo dono em 2026-10-07: **essência Apple, minimalista, nada com cara de genérico**. A tela **Início** (`src/app/(app)/page.tsx`) é a referência: quando houver dúvida, copie o jeito dela.

## Princípios

1. **Ajustes do iPhone, não painel web.** Conteúdo em grupos brancos de cantos bem arredondados sobre o fundo cinza-gelo, com título de seção pequeno em maiúsculas por cima (`text-[13px] uppercase text-ink-muted`, `px-4`).
2. **Pouco texto.** Sem frase explicativa embaixo do título da página ("sobrancelha"): o `PageHeader` só recebe `description` quando ela é um dado (nome do cliente, categoria do produto). Explicação curta, quando precisar, vai no rodapé do grupo (`text-[13px] text-ink-muted`, `px-4`) ou dentro do cartão. Rodapé, ajuda e dica só com dado (cota, limite, contagem, estado, erro), com consequência que não aparece na tela e evita erro (o que o cliente vê, dinheiro, apagar) ou com gesto que não dá para adivinhar. Proibido: dizer o que o botão faz, repetir "quem envia é você", contar onde fica outra função, listar exemplos óbvios e frase de vazio com mais de uma linha. Teste: tirando o texto, o dono ainda sabe o que acontece? Então sai.
3. **Uma cor de marca.** Terracota só como preenchimento (botão principal, ícone de destaque); como texto, `text-brand-text`. Verde, amarelo e vermelho só para estado (positivo, aviso, perigo), e nunca só pela cor.
4. **Celular primeiro.** Testar em 375 px de largura antes de considerar pronto: nada pode passar da largura nem cortar texto importante.

## Fonte única de cores

- As cores vivem só em `src/design/tokens.css` (claro e escuro). O app importa em `globals.css`; a extensão recebe no build (`extensao/css.mjs`).
- Nunca `:root` com cor fora desse arquivo, nunca hex em `.tsx`, `.ts` ou `painel.css`. Exceções com teste: `COR_BARRA` (`theme-toggle.tsx`) e `FUNDO` (`painel-embutido.ts`), que precisam da cor antes do CSS carregar.
- Foco de campo: `--focus-ring`. Botão principal e botão pequeno de destaque: um padrão só, `.bg-botao` (terracota cheia `--brand`, chapada, texto branco, fio de luz em cima, fio escuro embaixo, sombra curta neutra, canto 9px). Nada de degradê, brilho ou sombra colorida; não criar variação (decisão do dono 11/12); `--brand-gradient` (`.bg-brand-fill`) segue na extensão (`.btn-principal`). Menu no celular (13/12): barra de vidro embaixo com Início, Vendas, **+** (nova venda) no meio, Produtos e Menu, item atual em `.bg-botao`; o Menu sobe de baixo com o mesmo layout da barra lateral do computador (`app-nav.tsx`).

## Peças a usar

| Precisa de | Use | Onde |
| --- | --- | --- |
| Título da página | `PageHeader` (sem `description`, `back` vira "‹ Anterior" na cor da marca) | `src/components/ui.tsx` |
| Número de destaque | `StatCard` (a dica quebra em 2 linhas, não corta) | `src/components/ui.tsx` |
| Filtro que muda a URL | `Segmentos` (controle segmentado que divide a largura) | `src/components/ui.tsx` |
| Escolha dentro de formulário ou troca de aba sem URL | `Segmentado` | `src/components/ajustes.tsx` |
| Escolha visual em grade (formato, letra, parcelas) | `Opcao` | `src/components/ajustes.tsx` |
| Grupo de campos ou lista | `Grupo` (título pequeno em cima, rodapé opcional) | `src/components/ajustes.tsx` |
| Liga/desliga | `Interruptor` (switch verde do iOS, `bg-positive`) | `src/components/ajustes.tsx` |
| Linha que navega | `LinhaLink` (ícone em quadrado colorido, detalhe cinza, `›`) | `src/components/ajustes.tsx` |
| Botões | `btnPrimary` (terracota cheia, canto 10px), `btnSecondary`, `btnGhost` | `src/components/ui.tsx` |
| Ação dentro de uma linha (Pagar, Receber, Copiar) | `btnSmall` (pílula pequena, some a cor) ou `btnSmallNeutro` (cinza pronto) | `src/components/ui.tsx` |
| Período (mês, meses, datas) | `SeletorPeriodo` com `tipo="caixa"`, `"relatorio"` ou `"mes"` (único no app) | `src/components/seletor-periodo.tsx` |
| Quatro números de um mesmo período | `FaixaNumeros` (uma faixa só; com `href`, o número leva à lista dele; o primeiro é o principal; no celular o primeiro ocupa a linha e os outros dividem duas colunas). Em lista com período e filtro, não use grade de `StatCard` | `src/components/ui.tsx` |
| Período em lista (mês com setas e menu: Este mês, 3, 6, 12 meses, Tudo, Escolher datas) | `PeriodoMenu` (no lugar do `SeletorPeriodo` segmentado quando a tela tem busca e filtro; Vendas) | `src/components/seletor-periodo.tsx` |
| Filtro ou período que abre por cima (lista suspensa no computador, folha de baixo no celular) | `MenuPopover` com `ItemMenu` (links que mudam a URL) | `src/components/menu-popover.tsx` |
| Escolher uma opção numa linha de formulário (forma de pagamento, canal) | `SelecaoLinha` (seletor do aparelho no celular, lista no padrão do app no computador). O cartão pai precisa de `[&>div]:overflow-visible` | `src/components/selecao-linha.tsx` |
| Lista ou relatório vazio | `EmptyState` (`ilustracao="grafico"` nos relatórios) | `src/components/ui.tsx` |
| Carregamento da rota | `loading.tsx` com `EsqueletoLista` ou `EsqueletoDetalhe` | `src/components/esqueleto.tsx` |
| Explicação de um cartão | prop `rodape` do `Card` (texto embaixo, fora do cartão; nunca `description` com frase) | `src/components/ui.tsx` |
| Borda fina de cartão | utilitário `hairline` (aceita `sm:`) | `src/app/globals.css` |
| Linha de lista no painel da extensão (288px) | Ícone, título e detalhe de uma linha, 1 ação à vista, `Foto` ao passar o mouse e botão `…` com o resto. Clicar na linha não faz nada | `extensao/src/painel-linhas.ts` |
| Campo de texto, número, data, select | `inputClass` (única classe de campo) | `src/components/ui.tsx` |
| Rótulo e dica de campo | `Field` (`as="div"` quando o bloco tem botões ou mais de um controle) | `src/components/ui.tsx` |
| Busca que muda a URL | `SearchInput` | `src/components/search-input.tsx` |
| Busca na própria tela (sem URL) | `CampoBusca` | `src/components/search-input.tsx` |
| Linha de formulário com rótulo à esquerda e valor à direita | `LinhaCampo` + `valorLinha` | `src/components/ajustes.tsx`, `src/components/ui.tsx` |
| Valor em reais (preço, custo, frete, caixa) | `CampoDinheiro`: começa pelos centavos (digitar 1 mostra 0,01) e o formulário recebe o valor limpo. Nunca `inputMode="decimal"` solto para dinheiro. Na Nova venda, o equivalente em `valorLinha` usa `mascaraDinheiro` | `src/components/campo-dinheiro.tsx` |
| Linha só de leitura | `LinhaInfo` | `src/components/ajustes.tsx` |
| Lista para escolher um item (produto, passo, saída) | `ListaEscolha` + `ItemEscolha` | `src/components/ajustes.tsx` |
| Janela, folha do celular, confirmação | `Modal` (`folha` no celular) | `src/components/modal.tsx` |
| Erro de formulário | `ErrorMessage` | `src/components/ui.tsx` |
| Cartão com título | `Card` (ou `Grupo` com `titulo`) | `src/components/ui.tsx`, `src/components/ajustes.tsx` |
| Números do Início (vendas, vendas por dia, lucro) | `CartaoVendas` (curva macia com Dia, Semana e Mês), `VendasPorDia` (cápsulas dos últimos 14 dias) e `CartaoLucro` (meio arco da margem). Estilo em `.cartao-vivo` e `vivo-*`, só com tokens | `src/app/(app)/painel-periodo.tsx`, `src/app/globals.css` |
| Configurações (listas por assunto, sem resumo em gráfico na entrada) | `Grupo`, `LinhaLink`; gráficos só dentro de cada ajuste (`Rosca`, `Barras`) | `src/app/(app)/configuracoes/page.tsx`, `cartoes.tsx` |
| Voltar para a lista numa tela de item | `LinkVoltar` (o `PageHeader` já usa) | `src/components/ui.tsx` |
| Três números lado a lado de um mesmo item | `TresNumeros` (rótulo, valor, dica) | `src/components/ui.tsx` |
| Marcar um ou mais itens curtos (estado, entrega) | `Chip` dentro de um `flex flex-wrap` (nunca rolagem lateral) | `src/components/ajustes.tsx` |
| Quantidade grande com menos e mais | `Contador` | `src/components/contador.tsx` |
| Situação do estoque | `SeloEstoque` (Faltam N, Zerado, Acabando, N un). Estoque negativo é venda sem estoque, não erro | `src/components/selo-estoque.tsx` |
| Foto de produto | `FotoProduto` com `tamanho` `compacta`, `media`, `grande` ou `cheia` (preenche o pai) | `src/components/foto-produto.tsx` |
| Menu "…" com ações | `MenuPopover` com `classeBotao` e `rotuloAcessivel`, `ItemMenu substituir={false}` e `BotaoMenu` (`perigo` para excluir) | `src/components/menu-popover.tsx` |
| Entrada, saída ou contagem de estoque | `BotaoEstoque` dentro de `MexerEstoqueProvider` (uma janela só, abre no modo pedido) | `src/app/(app)/produtos/_components/mexer-estoque.tsx` |
| Trocar entre lista e fotos | `TrocaVista` (só ícones; para opções com texto, `Segmentado`) | `src/app/(app)/produtos/_components/troca-vista.tsx` |
| Escrever direto na folha (título e descrição do anúncio) | `AutoTextarea` sem fundo, com a classe `campo` do editor. Só onde o texto aparece igual ao resultado; em formulário, `inputClass` | `src/app/(app)/produtos/[id]/anuncio/anuncios-editor.tsx` |
| Fila de tarefas e produto em cartão de foto | `PedeAtencao` e `GaleriaProdutos` | `src/app/(app)/produtos/_components/lista-produtos.tsx` |
| Cartão com gráfico (Relatórios) | `CartaoGrafico`: assunto pequeno em cima e a conclusão como título ("Seu pico: sexta, das 14h às 16h"), nunca só o nome do gráfico. Partes de um todo com `classeDaParte` (terracota para a maior, "Outros" listrado) | `src/components/graficos/cartao.tsx` |
| Do vendido até o que sobrou | `CaminhoDoDinheiro`: fitas com a largura do valor, prejuízo em vermelho | `src/components/graficos/caminho-dinheiro.tsx` |
| Linha de gráfico | Sempre arredondada: `ligarPontos` e, para saldo que muda aos degraus, `suavizarSaldo`. O valor ao tocar é o verdadeiro. Proibido gráfico em degrau | `src/lib/curva.ts` |
| Chip da barra de favoritos | ícone com a cor do tipo (a mesma da capa nos Itens), fundo cinza | `extensao/src/barra.ts` |

As peças de `ajustes.tsx` nasceram na vitrine (`vitrine/campos.tsx` só reexporta). Peça nova que servir a mais de uma área vai direto para `src/components/`.

## Padrão de página

Toda tela segue a mesma ordem, de cima para baixo. O que não tiver uso, fica de fora.

1. **Cabeçalho:** `PageHeader` com **no máximo uma ação** (`action`). Duas ações? A segunda vai para o corpo ou para o detalhe.
2. **Números (opcional):** `StatCard` em grade (`grid grid-cols-2 gap-3 lg:grid-cols-4`), só quando o número ajuda a decidir.
3. **Filtros:** `Segmentos` (até 4 opções numa fileira; mais que isso, `colunasCelular`) e, se a lista for longa, a busca embaixo. Período sempre com `SeletorPeriodo`.
4. **Corpo:** `Grupo`s separados por `gap-7` (`flex flex-col gap-7`), cada um com título de 13 px em maiúsculas (o próprio `titulo` do `Grupo`).
5. **Formulário:**
   - Sim ou não: `Interruptor`. Nunca checkbox solto nem dois botões.
   - Escolha de até 4 opções: `Segmentado`. Mais que 4: linha com o valor à direita e `›`, que abre a lista.
   - Linha com `›` (`LinhaLink`) para o que abre outra tela.
6. **Botão principal:** um só `btnPrimary` visível por estado da tela. O resto é `btnSecondary`, `btnGhost` ou `btnSmall`.
7. **Excluir e cancelar:** no fim da tela, como texto vermelho discreto (`text-danger`). Nunca lixeira na linha da lista.
8. **Vazio:** `EmptyState` com título, uma frase e o próximo passo como ação.
9. **Carregando:** `loading.tsx` em toda rota que busca dados (`EsqueletoLista` para listas, `EsqueletoDetalhe` para detalhe e formulário).
10. **Progresso:** nunca bolinha numerada (1, 2, 3). O andamento vai no título do grupo: "Primeiros passos · 1 de 3".

### Peças novas (assinaturas)

- `btnSmall`: classe base da pílula pequena, sem cor. Uso: `` `${btnSmall} bg-fill text-ink hover:bg-fill-strong` `` ou `btnSmallNeutro` pronto. Destaque: `` `${btnSmall} bg-brand-fill text-on-brand` ``, no máximo uma por linha.
- `SeletorPeriodo` (`@/components/seletor-periodo`), tudo na URL:
  - `{ tipo: "caixa", periodo: PeriodoCaixa, basePath, params? }`: Mês, 3, 6 e 12 meses, Tudo, Datas. Lê `resolverPeriodo` de `lib/periodo`.
  - `{ tipo: "relatorio", periodo: PeriodoRelatorio, basePath, params? }`: 7 dias, 30 dias, Este mês, Mês passado, Ano, Outro. Lê `resolverPeriodoRelatorio` de `lib/relatorios`.
  - `{ tipo: "mes", mes: "AAAA-MM", basePath, params? }`: só as setas de mês.
  - `params`: filtros da página que acompanham a troca de período (ex.: `{ tipo }`).
- `Segmentos` ganhou `colunasCelular?: number`: com mais opções que isso, quebra em fileiras no celular e volta a uma fileira a partir de `sm`.
- `EmptyState` ganhou `ilustracao?: "grafico" | ReactNode`; `title` aceita `ReactNode`. As ações ocupam a largura no celular. `EstadoVazio` (graficos/vazio) ficou obsoleto.
- `Grupo` ganhou `className?: string` (ex.: `"lg:hidden"`) e `id?: string` (âncora da seção).

## Proibido (vira retrabalho no PR)

- Classe de input própria (copiar ou estender o `inputClass` numa string local).
- Wrapper de rótulo paralelo ao `Field` (`Campo`, `Rotulo`, `span` com classe de rótulo).
- Cartão montado na mão (`hairline rounded-3xl bg-surface`) fora de `Card`, `Grupo`, `StatCard`, `EmptyState`, `Table`. Exceção: o quadro de desenho do editor de fluxo.
- Lista de escolha montada na mão (`hairline rounded-2xl` + botões) fora de `ListaEscolha`.
- Busca montada na mão (`IconSearch` + input).
- Caixa cinza (`bg-fill`, `bg-fill/50`) dentro de cartão branco.
- Modal fora de `src/components/modal.tsx`.
- Composição de peças do kit numa tela é permitida (ex.: `SelectOuTexto`); estilo novo não.

## Extensão (painel.css)

- Raios: 24 contêiner, 16 agrupador e aviso, 12 controle, 10 miniatura, 10 para botões (`btnBase`), pílula para chips, abas e `btnSmall`.
- Campos: `.campo` (caixa) ou `.campo-linha` e `.seletor` (dentro do cartão). Todo campo tem foco visível. Nada de classe nova de campo.
- Largura: Lateral 288, Recolhido 48 (altura toda). Só no WhatsApp há também "Só na caixa" (pílula Marcon no cabeçalho da conversa). Abaixo de 1500px de janela o painel nasce Recolhido. Proibido `@media` de largura abaixo de 288: ajuste de painel estreito vai em `body.lateral`.
- Foco: borda terracota e anel de 2px no campo; dentro do cartão, só a borda. Mais fino que no app porque o painel tem 268px de conteúdo.
- Cores só por token; o tema (Automático por padrão, Claro e Escuro no menu da conta) é conferido no painel embutido aberto e recolhido.
- **Recuo:** 12px na Lateral (`--recuo`, definido no `#app`; 16px fora dela) em título de grupo, rodapé, título da aba e conteúdo de linha. Cartão, busca e segmentado ocupam a largura toda. O rodapé do Vender lê `--app-px` e `--app-pb` do mesmo `#app`.
- **Altura de linha:** linha sozinha num cartão tem pelo menos 52px (o raio é 24: com 48px ou menos vira pílula). Linhas em sequência (`.cartao.lista-linhas`, raio 16) têm pelo menos 44px. Interruptor e linha de fluxo têm 56px.
- **Linha com `…`:** uma ação principal à vista (`Inserir`, `Anexar`, `Voz`), `Foto` só no hover e no foco, e o resto no menu `…`. Exceções à vista: `Ouvir` no áudio; a escolha de variação abre embaixo da linha. Guardado (0088) mostra só o selo.
- **Abas:** 4 botões; o inativo só tem ícone, o ativo mostra ícone e nome.
- **Barra do WhatsApp:** sempre **acima** da caixa de mensagem, nesta ordem: confirmação de voz, Desfazer (5 s), chips. Chips numa fileira, sem quebra à vista nem rolagem: o que não cabe fica escondido. Os 4 primeiros favoritos levam `Alt 1` a `Alt 4`.
- **Filtros:** a lista de Responder não tem filtro; a busca casa também o tipo (áudio, imagem, vídeo, documento, produto) e os favoritos vêm primeiro. Até 4 opções, pílula `.segmentado`.
- **Estilo e cor:** zero `style` inline no `painel.ts`. A única cor fixa no `painel.css` é o `#fff` do botão do switch (branco nos dois temas, como no iOS).
- **Cabeçalho de aba:** `cabecaSecao()` (em `cabeca.ts`), com o selo de ambiente. Fluxos usa; Responder, Produtos e Vender começam direto no conteúdo (a aba ativa já diz o nome).

## Glossário

Use sempre a palavra da esquerda.

| Use | Não use |
| --- | --- |
| Acabando, Zerado | Estoque baixo, Sem estoque |
| Repor estoque | O que comprar |
| Lucro | Lucro bruto |
| Caixa, Saldo em caixa | Dinheiro em caixa |
| Avulsa (venda ou gasto sem cadastro) | Outros termos para o mesmo caso |
| Duplicar | Repetir venda |
| Com anúncio, Sem anúncio | Outros rótulos para o filtro de anúncio |
| Análises | Insights |
| Editar loja (na Vitrine) | Ajustes da loja, Personalizar |
| Começar grátis | Teste grátis, Cadastre-se |

- Plural por extenso ("1 produto", "2 produtos"), nunca "produto(s)".
- Campo vazio: "Nada" ou omitir a linha. Nunca "—".

## Regras de layout

- **Filtros e abas:** controle segmentado que divide a largura. Nunca uma fileira de chips com `overflow-x-auto`: corta no celular ("Todo" e "Inativo" cortados foram o motivo desta regra). Rótulos curtos que caibam ("Zerados", não "Sem estoque", com 4 opções).
- **Tabelas:** só em tela larga. No celular, lista agrupada: nome em `text-[17px]`, detalhe em `text-[13px] text-ink-muted`, valor à direita, `›` no fim. Padrão: lista `sm:hidden` + tabela dentro de `hidden sm:block` (Vendas, Produtos), ou cabeçalho `hidden sm:table-header-group` (Clientes).
- **Tela grande:** a caixa do app tem `max-w-6xl` e, a partir de `2xl`, `max-w-[100rem]` (1600 px), centralizada; nunca `max-w-none`. Formulário e detalhe mantêm o limite próprio (`max-w-2xl` a `4xl`). Em `2xl`, grades de cartões ganham colunas (`2xl:grid-cols-*`) e tabelas fixam a largura das colunas de número, data, selo e ação (`2xl:w-*` no `th`), deixando a coluna de nome absorver a sobra. Ajuste de tela grande sempre com prefixo `2xl:`, para não mexer em celular nem em 1280 px.
- **Muitas seções numa área:** no celular, uma tela de entrada com lista agrupada (como o Ajustes) e cada seção com "‹ Voltar"; no computador, abas segmentadas no topo (ver `src/app/(app)/zap/abas.tsx`). Antes de criar seções, veja se cabe numa tela só: a Vitrine é uma tela (visitas, pedidos e produtos) mais "Editar loja" com três abas sublinhadas.
- **Ações de um item:** atalhos em fileira com ícone em cima do nome (como Contatos do iPhone), uma ação principal em destaque (`btnPrimary`, largura toda no celular). Ação destrutiva (excluir, cancelar) no **fim da tela**, como texto vermelho discreto, nunca ao lado das ações do dia a dia.
- **Formulários:** campos agrupados por assunto em `Grupo`; botão de salvar com largura toda no celular. Sem caixa cinza dentro de cartão branco (um nível de contêiner só).
- **Selos (`Badge`):** com moderação. Se o mesmo selo aparece em quase todo item, troque por texto discreto na linha de detalhe.
- **Painel da extensão:** 268px úteis. Testar na Lateral de 288px e no Recolhido de 48px.
- **Inputs de data:** já corrigidos globalmente para o iPhone em `globals.css`; não dar largura fixa.

## Tipografia e espaçamento

- Geist. Títulos de página `text-[28px] font-bold tracking-tight`; texto de lista `text-[17px]`; detalhe e rótulo `text-[13px]`.
- Grupos separados por `gap-7`; cartões `rounded-3xl`, linhas internas `px-4 py-3` com `divide-y divide-line`.

## Textos (regras de copy)

- Nunca travessão nem hífen como pausa (" - "). Use dois-pontos, vírgula ou ponto.
- Tom próximo e informal ("pra", "Zap", "tá"), valor antes do preço.
- Não usar "pelo celular", "sacoleira", "fiado".
- Detalhes e decisões de marca: vault, `negocios/usemarcon/identidade-visual.md` e `regras-de-copy-e-publico.md`.

## Antes de abrir o PR de uma tela

- [ ] Abriu em 375 px: nada passa da largura, nada importante cortado
- [ ] Abriu em 1280 px e 1920 px: nada esticado, nada sobrando dos lados em 1920
- [ ] Sem frase sob o título; explicações no rodapé do grupo
- [ ] Filtros segmentados, listas no celular, destrutivo no fim
- [ ] Tema escuro conferido (tokens, nunca cor fixa)
- [ ] Sem travessão nem hífen como pausa nos textos
- [ ] Cada rodapé, ajuda e dica passa no teste do "Pouco texto" (dado, consequência ou gesto)
- [ ] Só peças do kit (tabela acima); nenhum item da lista "Proibido"
- [ ] Nenhuma cor fora de `src/design/tokens.css`
- [ ] Conferido em 375 e 1280 (app) ou 288 e 48 (extensão), claro e escuro

## Carregamento

Toda espera tem de aparecer na tela. Peças prontas, sem biblioteca:

- **Navegação:** a barra fina no topo (`BarraDeProgresso`, no layout do app) liga sozinha em qualquer clique em link interno e termina quando o endereço muda. Nada a fazer por tela.
- **Linha que navega:** termine o `Link` com `<SetaLink />` (o "›" vira spinner) e some `linkPendente` à classe do `Link` (a linha escurece). Tem de estar dentro do `Link` (`useLinkStatus`). `LinhaLink` já faz isso.
- **Botão que chama server action:** `useAction()` e `disabled={isPending}`; o texto vai em `<RotuloAcao pendente={isPending} ocupado="Salvando...">Salvar</RotuloAcao>`, que mostra spinner sem mudar a largura do botão.
- **Rota lenta:** crie `loading.tsx` com `EsqueletoLista` ou `EsqueletoDetalhe` (`src/components/esqueleto.tsx`). Sem ele, vale o esqueleto genérico de `(app)/loading.tsx`.
- Movimento respeita `prefers-reduced-motion` (`motion-reduce:`). Exceção: os cartões vivos do Início mantêm a entrada completa (número subindo do zero, curva desenhando, cápsulas crescendo), porque o carregamento faz parte da leitura do painel (decisão do dono, 11/12).
