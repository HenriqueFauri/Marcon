# Caixa e Relatórios: diagnóstico e proposta (fase 1)

Só leitura. Nenhum código de app, nenhuma migration. Base: `staging` (commit 1e01adb), docs/DESIGN.md, AMBIENTES.md, REVISAO.md.
Números de produção abaixo são só agregados (projeto `ouvxsfebfegqcvwmdume`, consulta de contagem, 2026-12-12).

## Resposta curta

1. **Não são duas telas iguais. São três jeitos de olhar o mesmo dinheiro**, e hoje eles se contradizem em nomes e em alguns números.
2. **Caixa tem uma parte que o revendedor usa todo dia** (saldo, lançar gasto, receber parcela). **Relatórios tem 3 telas e metade é ruído** para quem só quer "quanto tenho, entrou, lucrei, devo receber".
3. **Dá para unificar a pergunta, sem mexer em banco.** Os dois lados já leem as mesmas tabelas e usam o mesmo cálculo de lucro. O problema é de nome, período e repetição, não de dado.
4. **Achei 1 divergência real de lucro** (Produtos x Vendas) e 2 latentes (Extrato ignora `afeta_caixa`; "Resultado" com três significados).

---

## (a) O que cada tela faz hoje

### Caixa (3 abas, mesmo topo)

Menu: item "Caixa" (`/fluxo-de-caixa`), agrupado em "Dinheiro" com Relatórios. `/caixa` só redireciona para `/fluxo-de-caixa`.
Topo comum (`caixa/topo.tsx`): título, **Saldo em caixa** (RPC `saldo_caixa` até hoje, só `afeta_caixa`), movimento de hoje, abas Extrato | A receber | A pagar.

| Aba | Rota | Lê | Ações |
|---|---|---|---|
| Extrato | `/fluxo-de-caixa` | `lancamentos_caixa` (lista até 300), RPC `resumo_caixa` (entradas, saídas, top 5 categorias), RPC `saldo_caixa` | Novo lançamento manual (entrada ou saída), editar e excluir lançamento manual; abre a venda ou produto de origem |
| A receber | `/contas-a-receber` | `parcelas` + `vendas` + `clientes` | Receber (total ou parcial), desfazer recebimento, cobrar no WhatsApp |
| A pagar | `/contas-a-pagar` | `contas_a_pagar` + `fornecedores` | Criar, editar, excluir conta, Pagar, desfazer pagamento, recorrência |

Extrato: filtro de período (`SeletorPeriodo tipo="caixa"`: mês, 3, 6, 12 meses, tudo, datas), filtro Tudo/Entradas/Saídas, 3 a 4 cartões (Entradas, Saídas, Resultado, Saldo no fim do período se já passou), grupo "Para onde foi o dinheiro", lista por dia (celular) ou tabela (desktop).

Quem usa: só o dono da conta (RLS por `owner_id`). Sem trava de plano na leitura. Plano grátis tem "Estoque, vendas a prazo e caixa" incluso; o limite é 20 vendas por mês (`PLANO_GRATIS`), não o caixa. Importar caixa é do plano pago.

Quem alimenta o caixa sozinho: venda à vista, recebimento de parcela, entrada de estoque e pedido de compra, cancelamento (estorno), conta paga, lançamento do assistente do WhatsApp (`lib/whatsapp/lancamentos.ts`, `recebimento.ts`).

Entradas externas para as rotas (não podem quebrar): notificação push de contas (`/contas-a-pagar`), cobrança diária (`/contas-a-receber`), Início (`/contas-a-receber?status=atrasadas`, `/contas-a-pagar`, `/fluxo-de-caixa`), ficha do cliente, venda, importador, WhatsApp. Também `proxy`/menu contam parcelas em aberto no item.

### Relatórios (3 abas)

Menu: item "Relatórios" (`/relatorios`).

| Aba | Rota | Pergunta | Lê |
|---|---|---|---|
| Resumo | `/relatorios` | "Como foi o período?" | vendas concluídas, itens, `lancamentos_caixa`, produtos com estoque, clientes (tudo paginado e somado no app) |
| Produtos | `/relatorios/produtos` | "Qual produto rende?" | itens de venda (ordem: vendidos, lucro, margem; até 50) |
| Fechamento | `/relatorios/fechamento` (+ `/pdf`) | "Quanto sobrou no mês?" | vendas, caixa, a pagar, a receber, estoque a custo |

Resumo tem 12 blocos: 6 cartões (Faturamento, Lucro, Margem, Ticket médio, Vendas, com variação contra período anterior), Evolução (gráfico), Mais vendidos, Mais lucrativos, Margem por canal, Forma de pagamento, Despesas por categoria (rosca), Entradas e saídas do caixa, Dinheiro parado, Margem baixa, Clientes no período, Quem mais comprou, Sumiram há 60 dias (botão de WhatsApp).
Fechamento tem: "Sobrou no mês", conta passo a passo (vendas − custo − gastos = lucro; − despesas = sobrou), dia a dia, despesas por categoria, entradas e saídas, "Olhando pra mês seguinte" (a pagar, a receber, estoque), mais rentáveis, tabela mês contra mês com 10 linhas, **PDF** para contador.
Período: `SeletorPeriodo tipo="relatorio"` (7 dias, 30 dias, este mês, mês passado, ano, outro) no Resumo e Produtos; Fechamento só mês.
Ações: nenhuma de dinheiro. Só leitura, PDF e WhatsApp de cliente sumido. Sem trava de plano.

### Onde os mesmos números já aparecem fora das duas telas

Início (saldo, a receber, a pagar 7 dias, faturamento e lucro por período, metas), Vendas (cartões Vendido, Lucro, Margem), Produtos, assistente do WhatsApp (`saldo_caixa_como`, `resumo_caixa_como`).

### Uso real em produção (agregado)

| Medida | Valor |
|---|---|
| Contas com venda alguma vez / vendendo nos últimos 30 dias | 5 / 3 |
| Contas com lançamento no caixa / com lançamento manual | 6 / 5 |
| Contas que já usaram **A pagar** | **0** |
| Contas com parcelas (**A receber**) | **1** (1 parcela aberta; 1 venda a prazo de 102) |
| Lançamentos no caixa | 246 (122 não afetam lucro; 0 não afetam caixa; 0 futuros) |
| Vendas concluídas / com outros gastos (motoboy, embalagem) | 102 / 28 |

Leitura: amostra pequena (5 contas), mas o recado é claro. **Caixa é usado como extrato e lançamento manual.** A pagar e A receber quase não foram testados no mundo real. Não decidir por volume, decidir por clareza.

---

## (b) O que se repete ou se sobrepõe

| Pergunta | Caixa responde | Relatórios responde | Início/Vendas |
|---|---|---|---|
| Quanto tenho? | **Saldo em caixa** (topo) | Não (só entrou e saiu) | Saldo em caixa |
| Quanto entrou e saiu? | Entradas, Saídas, Resultado (cartões) | "Entradas e saídas do caixa" (Resumo) e "Entrou no caixa, Saiu do caixa, Resultado do caixa" (Fechamento) | |
| Para onde foi? | "Para onde foi o dinheiro" (top 5 categorias, **todas as saídas**) | "Despesas por categoria" (rosca, **só despesas**), 2 vezes (Resumo e Fechamento) | |
| Quanto lucrei? | Não | Lucro, Margem (Resumo), Lucro das vendas, Sobrou (Fechamento) | Lucro (Início e Vendas) |
| O que devo receber? | **A receber** (lista) | Fechamento: "a receber do mês seguinte" | Início: A receber |
| O que devo pagar? | **A pagar** (lista) | Fechamento: "a pagar do mês seguinte" | Início: A pagar 7 dias |

Repetições concretas:
- **"Entradas e saídas do caixa"** aparece em 3 lugares (Extrato, Resumo, Fechamento) com a mesma conta.
- **Despesas por categoria** em 3 lugares (Extrato com outro recorte, Resumo, Fechamento).
- **Cartões de lucro e margem**: Início, Vendas, Resumo e Fechamento calculam do mesmo jeito (`valor_total − custo_total`).
- **Dois seletores de período diferentes** para dados da mesma tabela: Caixa (mês, 3/6/12 meses, tudo, datas) e Relatórios (7/30 dias, este mês, mês passado, ano, outro). Na prática o dono precisa aprender duas barras.
- **Fechamento do mês x Resumo com "Este mês"**: quase o mesmo, o Fechamento só acrescenta a conta do "Sobrou", o PDF e "mês seguinte".

---

## (c) Usável x ruído (para quem vende todo dia)

As 4 perguntas do revendedor: **quanto tenho / quanto entrou / quanto lucrei / o que devo receber**.

**Usável, manter e pôr em primeiro plano**
- Saldo em caixa e movimento de hoje.
- Lançar gasto ou entrada manual (a ação mais usada: 5 de 6 contas).
- Lista do extrato por dia, com link para a venda.
- Receber parcela e cobrar no WhatsApp (A receber).
- Lucro, faturamento e margem do período, contra o período anterior.
- "Sobrou no mês" com a conta passo a passo (é a única tela que responde "no fim, quanto ficou no meu bolso") e o PDF.
- Mais vendidos / Mais lucrativos (acionável: repor, anunciar).
- Dinheiro parado (acionável e único).

**Útil mas secundário (um toque a mais)**
- Margem por canal, margem baixa, forma de pagamento, tabela mês contra mês.

**Ruído (pouco acionável, repetido, ou o dono não entende sem explicação)**
- **Três "Resultado"** (ver divergências): confunde.
- Cartão "Resultado do período" no Extrato e "Resultado do caixa" nos Relatórios: dizem "entrou menos saiu", que inclui compra de estoque e é diferente de lucro. O dono lê como lucro.
- Variação em % em todo cartão (Resumo tem 5, Fechamento tem 10 linhas com variação): poluição visual.
- Ticket médio e Vendas como cartões grandes (cabe em linha de texto).
- Clientes no período, Quem mais comprou, Sumiram há 60 dias: é assunto de **Clientes**, já existe `/clientes/insights` com o mesmo "sumidos". Duplicado.
- Aba **Produtos** dos relatórios: é uma lista longa com 3 ordens; poderia morar em Produtos ("Mais vendidos" como ordem da lista).
- A pagar: 0 contas usam. Não é ruído em ideia (é a outra metade do "o que devo"), mas hoje é tela sem uso.
- Dois gráficos de rosca e barras para a mesma divisão de despesas.

---

## Divergências de cálculo encontradas

Verificado no código (lib/relatorios.ts, relatorios-dados.ts, fechamento.ts, migrations 0016 e 0022, fluxo-de-caixa/page.tsx, vendas/page.tsx, page.tsx).

| # | Achado | Gravidade |
|---|---|---|
| D1 | **Lucro de produto não é o lucro da venda.** `produtosVendidos` calcula lucro por item (`receita do item com desconto rateado − quantidade × custo_unitario`) e **não desconta `outros_gastos`** (motoboy, embalagem). O lucro do Resumo/Vendas/Início usa `valor_total − custo_total`, que **desconta**. Soma de "Mais lucrativos" e lucro da aba Produtos fica **maior** que o Lucro do cartão. Em produção, 28 de 102 vendas têm outros gastos, então o efeito existe. Margem por canal diz "já desconta os outros gastos"; margem por produto não. | **Média** (número diferente na mesma tela) |
| D2 | **Fonte da verdade do lucro é uma só:** `vendas.valor_total` e `vendas.custo_total` gravados pelo banco, status `concluida`, filtrados por `vendas.data`. Início, Vendas, Resumo, Fechamento e PDF usam isso. Cancelada sai do lucro e do faturamento. OK. | sem problema |
| D3 | **`resumo_caixa` (Extrato e assistente do WhatsApp) e `caixaDoPeriodo` (Relatórios) ignoram `afeta_caixa`; `saldo_caixa` respeita.** Se um lançamento tiver `afeta_caixa = false`, ele entra em Entradas e Saídas mas não no saldo: "Saldo no fim do mês" não bate com "Começou com + Resultado". Hoje em produção são **0 lançamentos assim**, então é latente. Qualquer feature futura que use `afeta_caixa = false` (ex.: "estoque que já era seu" na 0022 evita criar o lançamento, então o campo está praticamente sem uso) quebra a conta. | Baixa hoje, **ALTO para corrigir** (muda RPC no banco) |
| D4 | **"Resultado" tem 3 significados:** Extrato "Resultado do mês" e Relatórios "Resultado do caixa" = entradas − saídas **totais** (inclui comprar estoque). Fechamento "Sobrou" = lucro das vendas − despesas (**exclui** compra de estoque, estornos e retiradas). O dono vê "Resultado do caixa R$ X" e "Sobrou R$ Y" na mesma tela do Fechamento com valores diferentes. A explicação existe só no rodapé. | **Média** (confusão, não erro de conta) |
| D5 | **Competência x caixa misturados no "Sobrou".** Lucro é na data da venda (venda a prazo conta lucro inteiro no dia); despesa é na data do lançamento. Venda a prazo de R$ 1.000 vira "lucro" no mês da venda, mas o dinheiro só entra nas parcelas. Aceitável, mas não está dito. | Baixa |
| D6 | **"Para onde foi o dinheiro" (Extrato) x "Despesas por categoria" (Relatórios)** para o mesmo mês dão números diferentes: o Extrato soma **todas** as saídas (inclui "Fornecimento", estornos, gastos de venda); Relatórios só despesas. O Extrato também limita a 5 categorias, Relatórios mostra todas. | Média (mesmo tema, dois números) |
| D7 | **Dois sistemas de período** (`lib/periodo.ts` e `lib/relatorios.ts`) com opções diferentes. Link entre as duas áreas perde o período. | Baixa (UX) |
| D8 | **Arredondamento:** o banco usa `numeric`; o app soma em `number` (ponto flutuante) sem arredondar e rateia o desconto por item na proporção (`desconto × bruto / total`). Pode dar 1 centavo de diferença entre a soma dos produtos e o total da venda; exibido por `Intl` (2 casas), então raramente aparece. REVISAO.md item 17 pede inteiro ou helper. | Baixa |
| D9 | **Fuso:** `hojeISO()` usa `America/Sao_Paulo`, e a venda e o lançamento manual passam essa data ao banco. Os intervalos são datas puras. OK no caminho do app. O `default current_date` do banco é UTC e só vale se alguém inserir sem data (assistente do WhatsApp deve ser conferido na fase 2). | Baixa, **verificar** |
| D10 | **Saldo é só a soma dos lançamentos**, sem "saldo de abertura". Quem começa a usar o app com dinheiro já na mão precisa lançar uma entrada manual. Não há campo nem texto que oriente isso. | Média (UX) |
| D11 | **Desempenho:** Relatórios baixam todas as vendas, itens e lançamentos do período e somam no app (paginado a cada 1000). Com "Ano" ou datas até 731 dias vai ficar lento em contas grandes. O Extrato já soma no banco. | Baixa hoje |

---

## (d) Opções

Nenhuma prescrição. Três caminhos, do menor ao maior.

### Opção A: manter as duas áreas, com papéis claros (só visual)

- **Caixa = "onde está meu dinheiro agora"**: Saldo, Extrato, A receber, A pagar. Sai tudo que é análise (cartões de resultado e "Para onde foi" ficam em Relatórios).
- **Relatórios = "como foi o período"**: Resumo enxuto (lucro, faturamento, mais vendidos, dinheiro parado, despesas), Fechamento (com "Sobrou"). Sai o bloco de clientes (já existe em Clientes), Produtos vira link para a lista de Produtos.
- Um só seletor de período nas duas.
- Renomear "Resultado" para dois nomes distintos: "Entrou menos saiu" (caixa) e "Sobrou" (lucro − despesas).

Impacto: **sem banco, sem plano, sem rota nova.** Rotas e links antigos intactos. **Risco BAIXO** (visual e texto). Trabalho: médio. Resolve D4, D6, D7 e parte do ruído. D1 e D3 ficam.

### Opção B: unificar em uma área "Dinheiro" com 3 telas

- **Hoje** (saldo, entrou hoje e no mês, o que receber, o que pagar, lançar). Vira a abertura da área e o destino de "Saldo em caixa" do Início.
- **Extrato** (lista completa, lançar, filtros).
- **Resultado do mês** (hoje Fechamento, com período livre e PDF; absorve Resumo).
- A pagar e A receber viram seções de "Hoje" (sem aba própria), com "Ver todas".
- Aba Produtos e blocos de clientes saem.
- Item de menu único "Dinheiro" (ou continua "Caixa").

Impacto: **sem tabela nova.** Rotas antigas (`/fluxo-de-caixa`, `/contas-a-receber`, `/contas-a-pagar`, `/relatorios`, `/relatorios/fechamento`, `/relatorios/fechamento/pdf`) **precisam continuar** ou redirecionar, porque push, cobrança diária, WhatsApp, Início e ficha do cliente apontam para elas. Redirect resolve; PDF fica na mesma URL. **Risco BAIXO se for só recomposição visual e redirects.** Sobe para **MÉDIO** assim que mexer em lógica (nova conta de lucro, mudança de período). Trabalho: grande. Resolve D4, D6, D7, ruído.

### Opção C: B + corrigir a conta no banco (D1 e D3)

- `resumo_caixa` e `resumo_caixa_como` passam a respeitar `afeta_caixa` (mudança de função SQL).
- Lucro por produto passa a ratear `outros_gastos` (nova coluna ou nova RPC, ou rateio no app).
- Possível RPC única de "resumo do período" somando no banco (resolve D11).

Impacto: **migration** (Staging primeiro, depois produção), mexe em função usada pelo assistente do WhatsApp. **Risco ALTO** (banco, dinheiro): só vai à produção com OK do dono. Trabalho: grande, e deve ser PR separado do visual (REVISAO.md: nunca misturar).

### Comparação rápida

| | A: papéis claros | B: unificar | C: B + banco |
|---|---|---|---|
| Banco | não | não | sim (migration) |
| Planos e limites | não | não | não |
| Rotas e links antigos | iguais | redirects | redirects |
| Risco | BAIXO | BAIXO a MÉDIO | **ALTO** |
| Resolve D1 | não | não | sim |
| Resolve D3 | não | não | sim |
| Resolve confusão de "Resultado" | sim | sim | sim |
| Menos telas | não | sim (5 viram 3) | sim |
| Esforço | médio | grande | grande + revisão |

### Alternativas visuais para a tela de entrada (para o dono escolher)

**V1, "Saldo em cima, lista embaixo" (estilo extrato do banco).** Número grande do saldo, linha "hoje + R$ X". Dois botões lado a lado: Lançar entrada, Lançar saída. Abaixo: A receber (3 próximas parcelas) e A pagar (3 próximas contas) como `LinhaLink`; depois o extrato do dia.

**V2, "Quatro números" (as 4 perguntas).** Grade 2x2 com `StatCard`: Quanto tenho (saldo), Entrou no mês, Lucrei no mês, A receber. Cada um leva à sua lista. Foco em responder sem rolar.

**V3, "Conta do mês" (estilo Fechamento no topo).** Abre direto na conta: Vendi, Custo, Despesas, **Sobrou**; saldo e a receber como rodapé. Mais contábil.

Pergunta de cada alternativa em 1 linha: V1 prioriza o dia a dia, V2 responde as 4 perguntas, V3 prioriza o fechamento. Mock visual não foi feito (fase 1 é sem código); posso montar os três no Staging se o dono quiser comparar.

---

## (e) Perguntas para o dono decidir

1. **Unificar ou manter dois lugares?** (A, B ou C acima.) Recomendação para pensar, não decisão: começar por A, que não toca banco, e só ir para B depois de ver o resultado.
2. **Qual é "o lucro"?** Lucro da venda (já desconta motoboy e embalagem) é o oficial. Confirma que o lucro do produto deve descontar esses gastos também (D1)? Isso decide se mexe em cálculo.
3. **"Resultado do caixa" fica?** Mantém "Entrou menos saiu" separado do "Sobrou", ou só um dos dois aparece?
4. **A pagar e A receber:** ficam como abas, viram seções da tela principal, ou saem do menu até alguém usar (0 contas usam A pagar em produção)?
5. **Clientes no Relatório:** tirar "Quem mais comprou" e "Sumiram" (já existem em Clientes) ou manter um resumo?
6. **Aba Produtos dos relatórios:** vira ordem na lista de Produtos, ou continua?
7. **Período:** um só seletor para tudo (qual? Mês, 7 dias, 30 dias, ano, datas) ou dois?
8. **PDF do Fechamento** tem quem use (contador)? Se sim, mantém exatamente a URL atual.
9. **Saldo de abertura (D10):** quer um campo "Saldo inicial" no Caixa, ou basta lançar uma entrada manual?
10. **Corrigir D3 e D1 agora (C, risco ALTO)** ou só quando o visual estiver aprovado?
11. **Nome do item de menu e da área:** "Caixa" e "Relatórios" ficam, ou vira "Dinheiro"? (Glossário do DESIGN.md já fixa "Caixa" e "Saldo em caixa".)

## Próximos passos (se o dono escolher)

- Fase 2: PR(s) contra `staging`, só visual primeiro (BAIXO), `/revisar-marcon`, teste em 390 px e 1280 px, claro e escuro.
- Qualquer coisa de D1, D3 ou RPC sai em PR separado, ALTO, migration em Staging primeiro (`node scripts/run-migrations.mjs .env.staging`), produção só com OK do dono.
- Antes de qualquer fase 2, conferir D9 (data gravada pelo assistente do WhatsApp).
