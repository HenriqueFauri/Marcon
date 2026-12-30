# Padrão visual do Marcon

Leia antes de criar ou mudar qualquer tela. O padrão foi definido pelo dono em 2026-10-07: **essência Apple, minimalista, nada com cara de genérico**. Este guia descreve o que já existe no código depois dos redesenhos de 12/2026. O que ainda segue o padrão antigo está em **Pendente**: não copie de lá.

## Telas de referência

Quando houver dúvida, copie o jeito da tela do mesmo tipo.

| Tipo de tela | Copie | Arquivo |
| --- | --- | --- |
| Painel | Início | `src/app/(app)/page.tsx` |
| Lista com período e filtro | Vendas (o Caixa segue a mesma ordem) | `src/app/(app)/vendas/page.tsx` |
| Catálogo com busca | Produtos | `src/app/(app)/produtos/page.tsx` |
| Um item | Produto (Estoque e Anúncio) | `src/app/(app)/produtos/[id]/page.tsx` |
| Análise com gráficos | Relatórios | `src/app/(app)/relatorios/page.tsx` |
| Área de configurar e publicar | Vitrine e Editar loja | `src/app/(app)/vitrine/page.tsx`, `vitrine/editar/editar-loja.tsx` |
| Conexão com outro app | Muse | `src/app/(app)/configuracoes/muse/conectar.tsx` |

## Princípios

1. **Apple e minimalista, não painel web genérico.** Conteúdo em cartões brancos de cantos bem arredondados sobre o fundo cinza-gelo. Tela nova não inventa essência, direção visual nem componente.
2. **Pouco texto.** Sem frase explicativa embaixo do título da página ("sobrancelha"): o `PageHeader` só recebe `description` quando ela é um dado. Explicação curta, quando precisar, vai no rodapé do grupo (`text-[13px] text-ink-muted`, `px-4`) ou dentro do cartão. Rodapé, ajuda e dica só com dado (cota, limite, contagem, estado, erro), com consequência que não aparece na tela e evita erro (o que o cliente vê, dinheiro, apagar) ou com gesto que não dá para adivinhar. Proibido: dizer o que o botão faz, repetir "quem envia é você", contar onde fica outra função, listar exemplos óbvios e frase de vazio com mais de uma linha. Teste: tirando o texto, o dono ainda sabe o que acontece? Então sai.
3. **Uma cor de marca.** Terracota só como preenchimento (botão principal, ícone de destaque); como texto, `text-brand-text`. Verde, amarelo e vermelho só para estado (positivo, aviso, perigo), e nunca só pela cor.
4. **Celular primeiro.** Testar em 375 px de largura antes de considerar pronto: nada pode passar da largura nem cortar texto importante.
5. **Ação onde está a informação.** Botão na própria linha (Pagar, Receber, Copiar); o resto no menu "…".
6. **Sem previsão de prazo.** Nada de "dura uns X dias" ou data estimada de acabar, em lugar nenhum (decisão do dono, 11/12).

## Fonte única de cores

- As cores vivem só em `src/design/tokens.css` (claro e escuro). O app importa em `globals.css`.
- Nunca `:root` com cor fora desse arquivo, nunca hex em `.tsx` ou `.ts`. Exceção com teste: `COR_BARRA` (`theme-toggle.tsx`), que precisa da cor antes do CSS carregar.
- Foco de campo: `--focus-ring`. Botão principal e botão pequeno de destaque: um padrão só, `.bg-botao` (terracota cheia `--brand`, chapada, texto branco, fio de luz em cima, fio escuro embaixo, sombra curta neutra, canto 9px). Nada de degradê, brilho ou sombra colorida; não criar variação (decisão do dono 11/12); Menu no celular (13/12): barra de vidro embaixo com Início, Vendas, **+** (nova venda) no meio, Produtos e Menu, item atual em `.bg-botao`; o Menu sobe de baixo com o mesmo layout da barra lateral do computador (`app-nav.tsx`).
- Só na landing (decisão do dono 14/12): `.bg-botao-chapado` (`--botao`, `#bd4f22` no claro e `#c4552a` no escuro), cor cheia, sem fio de luz nem sombra, canto 9px. Não usar dentro do app, que segue com `.bg-botao`.

## Peças a usar

| Precisa de | Use | Onde |
| --- | --- | --- |
| Título da página | `PageHeader` (sem `description`, `back` vira "‹ Anterior" na cor da marca) | `src/components/ui.tsx` |
| Filtro de lista | `MenuPopover` com `ItemMenu` num botão "Filtro" (mostra o nome do filtro ativo). Nunca barra segmentada | `src/components/menu-popover.tsx` |
| Seções de uma mesma área (Aparência, Vendas, Loja) | Abas sublinhadas (`role="tablist"`, fio terracota na ativa) | `src/app/(app)/vitrine/editar/editar-loja.tsx` |
| Escolha dentro de formulário ou troca de vista sem URL | `Segmentado` | `src/components/ajustes.tsx` |
| Escolha visual em grade (formato, letra, parcelas) | `Opcao` | `src/components/ajustes.tsx` |
| Grupo de campos ou lista | `Grupo` (título pequeno em cima, rodapé opcional) | `src/components/ajustes.tsx` |
| Liga/desliga | `Interruptor` (switch verde do iOS, `bg-positive`) | `src/components/ajustes.tsx` |
| Linha que navega | `LinhaLink` (ícone em quadrado colorido, detalhe cinza, `›`) | `src/components/ajustes.tsx` |
| Logo de app conectado (oficial, em `public/logos`, sempre no quadro branco) | `LogoMuse` | `src/components/logo-muse.tsx` |
| Conectar ou usar outro app | `EmptyState` com o logo em `ilustracao`: um cartão só, uma frase e um botão por estado; o passo ("1 de 2") vai em cima do título. Nunca lista de passos com vários botões | `src/app/(app)/configuracoes/muse/conectar.tsx` |
| Copiar um texto e abrir o Muse no mesmo toque | `CopiarEAbrirMuse` | `src/components/abrir-muse.tsx` |
| Botões | `btnPrimary` (terracota cheia, chapada, canto 9px), `btnSecondary`, `btnGhost`, `btnDanger` | `src/components/ui.tsx` |
| Ação dentro de uma linha (Pagar, Receber, Copiar) | `btnSmall` (botão pequeno, some a cor) ou `btnSmallNeutro` (cinza pronto) | `src/components/ui.tsx` |
| Copiar um texto pronto | `BotaoCopiar` (copia e avisa) | `src/components/botao-copiar.tsx` |
| Quatro números de um mesmo período | `FaixaNumeros` (uma faixa só; com `href`, o número leva à lista dele; o primeiro é o principal; no celular o primeiro ocupa a linha e os outros dividem colunas). Nunca grade 2x2 de cartões | `src/components/ui.tsx` |
| Período | `PeriodoMenu` (mês com setas e menu: Este mês, 3, 6, 12 meses, Tudo, Escolher datas) e `FormDatas` para o intervalo | `src/components/seletor-periodo.tsx` |
| Qualquer menu que abre por cima (lista suspensa no computador, folha de baixo no celular) | `MenuPopover` com `ItemMenu` (links que mudam a URL; `contagem` mostra quantos) | `src/components/menu-popover.tsx` |
| Escolher uma opção numa linha de formulário (forma de pagamento, canal) | `SelecaoLinha` (seletor do aparelho no celular, lista no padrão do app no computador). O cartão pai precisa de `[&>div]:overflow-visible` | `src/components/selecao-linha.tsx` |
| Lista ou relatório vazio | `EmptyState` (`ilustracao="grafico"` nos relatórios) | `src/components/ui.tsx` |
| Carregamento da rota | `loading.tsx` com `EsqueletoLista` ou `EsqueletoDetalhe` | `src/components/esqueleto.tsx` |
| Explicação de um cartão | prop `rodape` do `Card` (texto embaixo, fora do cartão; nunca `description` com frase) | `src/components/ui.tsx` |
| Borda fina de cartão | utilitário `hairline` (aceita `sm:`) | `src/app/globals.css` |
| Campo de texto, número, data, select | `inputClass` (única classe de campo) | `src/components/ui.tsx` |
| Rótulo e dica de campo | `Field` (`as="div"` quando o bloco tem botões ou mais de um controle) | `src/components/ui.tsx` |
| Busca que muda a URL | `SearchInput` | `src/components/search-input.tsx` |
| Busca na própria tela (sem URL) | `CampoBusca` | `src/components/search-input.tsx` |
| Linha de formulário com rótulo à esquerda e valor à direita | `LinhaCampo` + `valorLinha` | `src/components/ajustes.tsx`, `src/components/ui.tsx` |
| Valor em reais (preço, custo, frete, caixa) | `CampoDinheiro`: começa pelos centavos (digitar 1 mostra 0,01) e o formulário recebe o valor limpo. Nunca `inputMode="decimal"` solto para dinheiro. Na Nova venda, o equivalente em `valorLinha` usa `mascaraDinheiro` | `src/components/campo-dinheiro.tsx` |
| Linha só de leitura | `LinhaInfo` | `src/components/ajustes.tsx` |
| Lista para escolher um item (produto, passo, saída) ou vários (`marcado` no item, um botão com a contagem no fim). Quando o normal é querer todos, a lista abre com tudo marcado e tem "Desmarcar todos" | `ListaEscolha` + `ItemEscolha` | `src/components/ajustes.tsx` |
| Janela, folha do celular, confirmação | `Modal` (`folha` no celular) | `src/components/modal.tsx` |
| Erro de formulário | `ErrorMessage` | `src/components/ui.tsx` |
| Cartão com título | `Card` (ou `Grupo` com `titulo`) | `src/components/ui.tsx`, `src/components/ajustes.tsx` |
| Cartões do Início | `CartaoVendas` (curva macia com Dia, Semana e Mês), `CartaoLucro` (meio arco da margem), `CartaoAtencao` e `UltimasVendas` | `src/app/(app)/painel-periodo.tsx`, `src/app/(app)/inicio-blocos.tsx` |
| Cartão de destaque da tela (um número grande ou a curva principal) | classe `.cartao-vivo` com `entra-cartao` e `vivo-*`, só com tokens, claro e escuro. No máximo um bloco de destaque por vista | `src/app/globals.css` |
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
| Linha de gráfico | Sempre arredondada: `curvaMacia` nos cartões de destaque (Início, Vitrine, admin), `ligarPontos` nos demais e, para saldo que muda aos degraus, `suavizarSaldo`. O valor ao tocar é o verdadeiro. Proibido gráfico em degrau | `src/lib/curva.ts` |

As peças de `ajustes.tsx` nasceram na vitrine (`vitrine/campos.tsx` só reexporta). Peça nova que servir a mais de uma área vai direto para `src/components/`.

## Padrão de página

Toda tela segue a mesma ordem, de cima para baixo. O que não tiver uso, fica de fora.

1. **Cabeçalho:** `PageHeader` com o botão principal da tela em `action`. Um `btnSecondary` ao lado só quando abre outra tela ou baixa arquivo (Vitrine: Editar loja e Divulgar). O Início e o Produto têm cabeçalho próprio (saudação; foto, nome e preço).
2. **Controles da lista:** uma fileira só. Com período: `PeriodoMenu` e o botão "Filtro" (`MenuPopover`). Catálogo: busca, "Filtro" e, se houver, `TrocaVista`.
3. **Números (opcional):** só quando ajudam a decidir. Quatro: `FaixaNumeros`. Três de um item: `TresNumeros`. Um principal: cartão de destaque (`.cartao-vivo`). No catálogo (Produtos), o resumo vem antes da busca.
4. **Corpo:**
   - Lista por dia: título do dia em `text-[13px] uppercase text-ink-muted` com contagem e total à direita, e um cartão `rounded-3xl` com linhas (Vendas).
   - Formulário e ajustes: `Grupo`s separados por `gap-7`, cada um com título de 13 px em maiúsculas (o próprio `titulo` do `Grupo`).
   - Cartões de painel e gráfico: `Card` ou `CartaoGrafico`, título em caixa normal.
5. **Formulário:**
   - Sim ou não: `Interruptor`. Nunca checkbox solto nem dois botões.
   - Escolha de até 4 opções: `Segmentado` (é escolha de valor, não filtro de lista). Mais que 4: linha com o valor à direita e `›`, que abre a lista.
   - Linha com `›` (`LinhaLink`) para o que abre outra tela.
6. **Botão principal:** um só `btnPrimary` visível por estado da tela. O resto é `btnSecondary`, `btnGhost` ou `btnSmall`.
7. **Excluir e cancelar:** no menu "…" do item (`BotaoMenu perigo`, como no Produto) ou, sem menu, no fim da tela em texto vermelho discreto (`text-danger`). Nunca lixeira na linha da lista.
8. **Vazio:** `EmptyState` com título, uma frase e o próximo passo como ação.
9. **Carregando:** `loading.tsx` em toda rota que busca dados (`EsqueletoLista` para listas, `EsqueletoDetalhe` para detalhe e formulário).
10. **Progresso:** nunca bolinha numerada (1, 2, 3). O andamento vai no título do grupo: "Primeiros passos · 1 de 3".

### Peças novas (assinaturas)

- `btnSmall`: classe base da botão pequeno, sem cor. Uso: `` `${btnSmall} bg-fill text-ink hover:bg-fill-strong` `` ou `btnSmallNeutro` pronto. Destaque: `` `${btnSmall} bg-botao` ``, no máximo uma por linha.
- `SeletorPeriodo` (`@/components/seletor-periodo`), tudo na URL. É a peça antiga: em tela nova use `PeriodoMenu`:
  - `{ tipo: "caixa", periodo: PeriodoCaixa, basePath, params? }`: Mês, 3, 6 e 12 meses, Tudo, Datas. Lê `resolverPeriodo` de `lib/periodo`.
  - `{ tipo: "relatorio", periodo: PeriodoRelatorio, basePath, params? }`: 7 dias, 30 dias, Este mês, Mês passado, Ano, Outro. Lê `resolverPeriodoRelatorio` de `lib/relatorios`.
  - `{ tipo: "mes", mes: "AAAA-MM", basePath, params? }`: só as setas de mês.
  - `params`: filtros da página que acompanham a troca de período (ex.: `{ tipo }`).
- `Segmentos` é peça antiga (não use como filtro). Tem `colunasCelular?: number`: com mais opções que isso, quebra em fileiras no celular e volta a uma fileira a partir de `sm`.
- `EmptyState` ganhou `ilustracao?: "grafico" | ReactNode`; `title` aceita `ReactNode`. As ações ocupam a largura no celular. `EstadoVazio` (graficos/vazio) ficou obsoleto.
- `Grupo` ganhou `className?: string` (ex.: `"lg:hidden"`) e `id?: string` (âncora da seção).

## Proibido (vira retrabalho no PR)

- Classe de input própria (copiar ou estender o `inputClass` numa string local).
- Wrapper de rótulo paralelo ao `Field` (`Campo`, `Rotulo`, `span` com classe de rótulo).
- Cartão montado na mão (`hairline rounded-3xl bg-surface`) fora de `Card`, `Grupo`, `StatCard`, `EmptyState`, `Table`, `FaixaNumeros`, `TresNumeros` e `CartaoGrafico`. Exceção: o cartão do dia numa lista (Vendas).
- Lista de escolha montada na mão (`hairline rounded-2xl` + botões) fora de `ListaEscolha`.
- Busca montada na mão (`IconSearch` + input).
- Caixa cinza (`bg-fill`, `bg-fill/50`) dentro de cartão branco.
- Modal fora de `src/components/modal.tsx`.
- Composição de peças do kit numa tela é permitida (ex.: `SelectOuTexto`); estilo novo não.
- Barra segmentada para filtrar lista (rejeitada pelo dono).
- Grade 2x2 de números (rejeitada pelo dono).
- Gráfico em degrau: linha de gráfico é sempre arredondada.
- Degradê, brilho ou sombra colorida em botão.
- Previsão de prazo ("dura uns X dias").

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

- **Filtros:** menu no botão "Filtro", que mostra o nome do filtro ativo e fica destacado. Nunca barra segmentada nem fileira de chips com `overflow-x-auto` (corta no celular). Seções de uma área são abas sublinhadas, não filtro.
- **Listas e tabelas:** as listas do dia a dia são cartões com linhas em qualquer largura (Vendas, Caixa, Produtos): nome em `text-[17px]`, detalhe em `text-[13px] text-ink-muted`, valor à direita, `›` no fim. `Table` só quando há muitas colunas para comparar, e no celular vira lista (`sm:hidden` mais tabela em `hidden sm:block`, ou cabeçalho `hidden sm:table-header-group`).
- **Tela grande:** a caixa do app tem `max-w-6xl` e, a partir de `2xl`, `max-w-[100rem]` (1600 px), centralizada; nunca `max-w-none`. Formulário e detalhe mantêm o limite próprio (`max-w-2xl` a `4xl`). Em `2xl`, grades de cartões ganham colunas (`2xl:grid-cols-*`) e tabelas fixam a largura das colunas de número, data, selo e ação (`2xl:w-*` no `th`), deixando a coluna de nome absorver a sobra. Ajuste de tela grande sempre com prefixo `2xl:`, para não mexer em celular nem em 1280 px.
- **Muitas seções numa área:** antes de criar seções, veja se cabe numa tela só. Relatórios é uma página só, sem abas. A Vitrine é uma tela (visitas, pedidos e produtos) mais "Editar loja" com três abas sublinhadas. Quando a área pede uma tela por assunto (Configurações), no celular é uma entrada em lista agrupada e cada seção tem "‹ Voltar".
- **Ações de um item:** uma ação principal em destaque (`btnPrimary`) e o resto no menu "…" ao lado dela (Produto: Vender e "…" com Editar, Duplicar e Excluir). Ação destrutiva nunca fica à vista ao lado das ações do dia a dia.
- **Formulários:** campos agrupados por assunto em `Grupo`; botão de salvar com largura toda no celular. Sem caixa cinza dentro de cartão branco (um nível de contêiner só).
- **Selos (`Badge`):** com moderação. Se o mesmo selo aparece em quase todo item, troque por texto discreto na linha de detalhe.
- **Inputs de data:** já corrigidos globalmente para o iPhone em `globals.css`; não dar largura fixa.

## Tipografia e espaçamento

- Fonte do sistema Apple, com Geist nos outros aparelhos. Título de página `text-[28px] font-bold tracking-tight` (saudação do Início `text-[34px]`); texto de lista `text-[17px]`; detalhe e rótulo `text-[13px]`; número grande em negrito, `tracking-tighter` e `tabular-nums`.
- Em cartão e lista, título em maiúsculas é o de `Grupo` e o de dia em lista. `Card` usa `text-[17px] font-semibold` em caixa normal; `CartaoGrafico` usa o assunto pequeno e a conclusão grande.
- Cantos: cartões `rounded-3xl` (24px), foto grande do produto 28px, campos 12px (`rounded-xl`), botões 9px, menus e filtros em pílula só onde a peça já traz.
- Grupos separados por `gap-7`; grade de cartões `gap-3` a `gap-4`; linhas internas `px-4 py-3` com `divide-y divide-line`.

## Textos (regras de copy)

- Zero travessão e zero hífen em texto visível, inclusive palavra composta: reescreva com vírgula, dois pontos, parênteses ou ponto. Exceção: URL e nome de arquivo.
- Nada de copy genérica ("solução completa", "revolucione"): diga o que faz e o ganho real.
- Tom próximo e informal ("pra", "Zap", "tá"), valor antes do preço.
- Não usar "pelo celular", "sacoleira", "fiado".
- Detalhes e decisões de marca: vault, `negocios/usemarcon/identidade-visual.md` e `regras-de-copy-e-publico.md`.

## Antes de abrir o PR de uma tela

- [ ] Abriu em 375 px: nada passa da largura, nada importante cortado
- [ ] Abriu em 1280 px e 1920 px: nada esticado, nada sobrando dos lados em 1920
- [ ] Sem frase sob o título; explicações no rodapé do grupo
- [ ] Filtro em menu, listas no celular, destrutivo no menu "…" ou no fim
- [ ] Tema escuro conferido (tokens, nunca cor fixa)
- [ ] Sem travessão nem hífen nos textos visíveis
- [ ] Cada rodapé, ajuda e dica passa no teste do "Pouco texto" (dado, consequência ou gesto)
- [ ] Só peças do kit (tabela acima); nenhum item da lista "Proibido"
- [ ] Nenhuma cor fora de `src/design/tokens.css`
- [ ] Conferido em 375 e 1280, claro e escuro

## Pendente (código no padrão antigo)

Conferido em 27/12/2026 no `staging`. Não é modelo: ao mexer numa dessas telas, leve para o padrão acima.

| Onde | Padrão antigo | Vai para |
| --- | --- | --- |
| A receber, A pagar | Grade de `StatCard` e filtro em `Segmentos` | `FaixaNumeros` e menu "Filtro" |
| Clientes | Abas Lista e Análises em `Segmentos` | Abas sublinhadas |
| Análises de clientes | Grade de `StatCard`, abas em `Segmentos` e `SeletorPeriodo` | `FaixaNumeros`, abas sublinhadas e `PeriodoMenu` |
| Detalhe da venda, detalhe do cliente, Indique | Grade de `StatCard` | `FaixaNumeros` ou `TresNumeros` |
| Detalhe do cliente | Atalhos em fileira com ícone em cima (`Atalho`) | Ação principal e menu "…" |
| Busca no app todo | Abre com `/`; o dono pediu Ctrl K | Aceitar Ctrl K também |

## Em aberto (perguntar ao dono antes de copiar)

- **Abas entre seções:** Editar loja usa abas sublinhadas; o Produto (Estoque e Anúncio) usa `Segmentos`. Até ele decidir, tela nova usa aba sublinhada.

## Carregamento

Toda espera tem de aparecer na tela. Peças prontas, sem biblioteca:

- **Navegação:** a barra fina no topo (`BarraDeProgresso`, no layout do app) liga sozinha em qualquer clique em link interno e termina quando o endereço muda. Nada a fazer por tela.
- **Linha que navega:** termine o `Link` com `<SetaLink />` (o "›" vira spinner) e some `linkPendente` à classe do `Link` (a linha escurece). Tem de estar dentro do `Link` (`useLinkStatus`). `LinhaLink` já faz isso.
- **Botão que chama server action:** `useAction()` e `disabled={isPending}`; o texto vai em `<RotuloAcao pendente={isPending} ocupado="Salvando...">Salvar</RotuloAcao>`, que mostra spinner sem mudar a largura do botão.
- **Rota lenta:** crie `loading.tsx` com `EsqueletoLista` ou `EsqueletoDetalhe` (`src/components/esqueleto.tsx`). Sem ele, vale o esqueleto genérico de `(app)/loading.tsx`.
- Movimento respeita `prefers-reduced-motion` (`motion-reduce:`). Exceção: os cartões vivos do Início mantêm a entrada completa (número subindo do zero, curva desenhando), porque o carregamento faz parte da leitura do painel (decisão do dono, 11/12).
