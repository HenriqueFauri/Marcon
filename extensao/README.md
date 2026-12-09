# Extensão do Marcon para o WhatsApp Web

Painel ao lado do WhatsApp Web que busca os produtos do Marcon e coloca na caixa de mensagem um texto pronto (nome, preço, "Disponível" ou "Sob consulta" e o link da vitrine quando ele vale). Fora os **fluxos automáticos** (abaixo, desde a 0.6.0, só com o interruptor "Fluxos ligados"), **quem envia é o dono**, com o clique dele. A extensão não guarda conversas e nunca faz disparo em massa nem agendamento.

## Facebook e Marketplace (0.7.0, 30/11/2026)

O mesmo painel vale na conversa do `www.facebook.com` (chat flutuante, Mensagens e Marketplace): mensagens, produtos, fotos, vídeos, documentos, áudios e venda rápida. **No Facebook a extensão nunca envia:** insere na caixa ou põe na prévia, e quem envia é o dono. Fluxos automáticos, barra de favoritos e o painel embutido são só do WhatsApp.

- **Destino** (`src/destino.ts`): a aba à vista. Com outra aba à vista, vale a única aberta; com WhatsApp e Facebook, ou duas abas do Facebook, e nenhuma à vista, nada é feito.
- **Caixa** (`src/conversa-fb.ts`): só dentro da região "Compositor do Threads" (comentário e publicação usam o mesmo editor, fora dela). Com várias conversas abertas, vale a última caixa em que o dono clicou ou digitou; se ela fechou, ou sem isso, nada é escrito. O aviso diz o nome da conversa.
- **Texto:** uma colagem só, sem segunda tentativa (para nunca escrever em dobro); se não der para confirmar, o aviso manda conferir a caixa. Os sinais `*`, `_` e `~` do WhatsApp saem.
- **Anexo:** foto colada; áudio, vídeo e documento pelo `input[type=file][accept="*/*"]` da própria conversa (áudio colado é ignorado sem aviso, com o evento marcado como tratado). Um anexo por vez; só conta quando a prévia ganha um item com o nome do arquivo (foto: item ou miniatura nova).
- **Conversa do clique:** a aba e a conversa são guardadas no clique (`alvo`), antes de baixar ou converter, e conferidas de novo antes de entregar. Se mudou, nada é anexado (vale também no WhatsApp, pela identidade da WA-JS).
- **Áudio** (`src/wav.ts`): qualquer áudio vira WAV mono de 24 kHz (até 5 min) e é anexado; depois de enviado aparece como áudio com onda. Não usa microfone nem permissão. O botão mostra "Anexar áudio"; se a conversa à vista mudar para o WhatsApp antes do clique, nada é feito.
- **Venda rápida:** com o Facebook à vista, o canal já vem Marketplace ou Facebook, se existir na conta.
- **Não confirmado no real:** a tela de conversas do Marketplace, o Facebook em outro idioma (a região foi vista em português; o rótulo em inglês é suposição) e como o áudio aparece para quem recebe.

## Fluxos automáticos (0.6.0, decisão do dono em 29/11/2026)

O dono monta o fluxo no app (`/zap/fluxos`, editor visual de passos) e liga. Com o **WhatsApp Web aberto** e o interruptor geral **Fluxos ligados** na aba **Fluxos** do painel (padrão: desligado), a extensão escuta as mensagens novas, confere as condições do Iniciar e roda os passos sozinha.

- **Passos:** Iniciar (palavra é igual a, contém, começa com, não contém, palavras inteiras sem diferenciar maiúsculas e acentos; pelo menos uma condição positiva com palavra, "qualquer mensagem" não existe; contatos salvos e não salvos, e contato que não dá para saber se é salvo só dispara com os dois ligados; grupos desligado por padrão; dias e horário de Brasília), Esperar (fixo ou aleatório, até 24 h), Aguardar resposta (prazo, "respondeu", "não respondeu" e caminhos por palavra), Aleatório (2 a 5 caminhos) e os envios: Texto (com as variáveis), Mensagem salva, Áudio (sai como voz), Foto ou vídeo, Documento e Produto (nome, preço, "Disponível", nunca a quantidade).
- **Antes de ligar** o grafo é validado (`../src/lib/fluxos.ts`, o mesmo arquivo no app e na extensão): um Iniciar, nenhum passo solto, nenhum ciclo sem Esperar ou Aguardar, cada passo completo. O motor valida de novo antes de rodar.
- **Travas:** interruptor geral no painel (com o selo "AUTO" ou o número de conversas rodando no ícone); uma execução por conversa (também no banco); o mesmo fluxo não recomeça para o mesmo contato antes do intervalo do fluxo (padrão 24 h, também no banco); **o dono escrever na conversa pausa** o fluxo dela (Retomar e Parar no painel); 200 mensagens automáticas por dia e 30 por execução (banco); 5 s entre envios na extensão e 2 s no banco; nunca status, lista de transmissão ou canal; grupo só com "Grupos" ligado no Iniciar; a conversa não é marcada como lida.
- **Nunca reenvia:** cada envio é registrado no banco (`fluxo_envios`) ANTES de sair. O estado de cada conversa fica em `chrome.storage.local`; ao recarregar a página, envio que estava saindo encerra a execução sem repetir, e espera ou aguardo retomam se a página voltou em até 15 minutos depois do prazo (senão encerram sem enviar). Ao reabrir, se o dono escreveu na conversa com a página fechada, a execução pausa antes de qualquer envio. Execução que a extensão perdeu (outro computador, rede caiu) aparece no histórico do painel com Encerrar, e o banco encerra sozinho a que ficou parada mais de 25 h quando um fluxo novo começa na mesma conversa (0080). Sair da conta desliga os Fluxos ligados.
- **Painel, aba Fluxos:** o interruptor geral, "Rodando agora" (conversa, fluxo, passo, quanto falta, Parar e Retomar), os fluxos com liga e desliga, o que aconteceu agora há pouco e o histórico do banco.
- **Falha fechada (0.6.1, 0081):** depois de registrar o envio no banco, o motor confere de novo se a conversa ainda roda e se os fluxos ainda estão ligados; o dono pausou ou desligou nesse meio tempo, nada sai. Se não der para ler a conversa ao reabrir, conta como "o dono escreveu" e pausa. Só mensagens de conteúdo (texto, foto, vídeo, documento, áudio, figurinha, localização, contato) começam, respondem ou pausam. A mesma pessoa em `@lid` e em número@c.us é uma conversa só (chave pelo número, `getPnLidEntry`). O banco recusa envio de fluxo desligado ou apagado, e desligar ou apagar um fluxo interrompe as execuções dele. Se outra aba usar "Usar aqui", esta aba solta a vez sem encerrar nada e a outra assume: espera e aguardo seguem de onde estavam, mas a conversa que estava para enviar justo na troca fica pausada ("O WhatsApp desta aba não estava conectado") e só volta com Retomar no painel. O estado do "Fluxos ligados" fica guardado na conta, uma linha por navegador (0083, regravado de 10 em 10 minutos; o app mostra Sim se algum navegador recente diz Sim e Não só se todos dizem Não) e aparece no app, em WhatsApp, Fluxos; sem informação dos últimos 30 minutos, o app mostra "Não sei". Mensagem minha pausa em qualquer tipo, menos os avisos do sistema. No @lid, "salvo" só com o campo de agenda (syncToAddressbook) do getPnLidEntry; sem ele, vale como dúvida. A execução que começa num número guarda o @lid da pessoa como apelido; mensagem minha num @lid sem número e sem execução achada pausa as execuções em número sem apelido. Logo antes de cada envio o motor confere que a aba ainda é a conectada (modo MAIN); se não for, pausa a conversa e não deixa nada na fila.
- **Peças:** `src/motor.ts` (motor puro, sem Chrome nem WA-JS), `src/fluxos-aba.ts` (liga o motor na aba; só uma aba roda, por `navigator.locks`), `src/pagina.ts` (escutar, enviarAuto e respostaDesde pela WA-JS), `src/fluxos-db.ts` (banco), `src/painel-fluxos.ts` (aba do painel). O script da aba só pede ao service worker os pedidos `motor*`.

**Riscos que o dono aceitou (29/11/2026):**

- **Bloqueio do número:** mensagem automática é o que o WhatsApp mais vigia. Resposta automática a muitos contatos, ou a quem não puxou conversa, pode levar à restrição ou ao banimento do número. As travas reduzem, não zeram.
- **Termos do WhatsApp:** automatizar o WhatsApp Web com funções internas (WA-JS) não é permitido pelos termos dele.
- **A WA-JS pode quebrar quando o WhatsApp atualizar:** os fluxos (e o áudio de voz) param até sair uma WA-JS nova e um build novo da extensão. Sintoma: o painel mostra "Esperando o WhatsApp Web terminar de carregar" ou as execuções terminam em "O WhatsApp não aceitou o envio".
- **Só roda com o navegador aberto** e o WhatsApp Web aberto numa aba. Fechou, nada sai; a mensagem que chegou com tudo fechado não começa fluxo depois.
- **Qualquer script da página** (outra extensão instalada) consegue falar com a ponte da WA-JS. Instale só extensões de confiança.


Desde a 0.5.0 o painel tem três abas: **Produtos**, **Itens** e **Vender**. **Itens** é uma lista única (como a área WhatsApp do app, em `/zap`) com mensagens (respostas prontas, com as variáveis já preenchidas), áudios, fotos e vídeos, e documentos, com busca (nome, texto ou `/atalho`), filtros por tipo e o interruptor **Só favoritos**. O **coração** de cada item põe o item na **barra de favoritos**. **Adicionar** cria mensagem, sobe arquivo do computador (foto, vídeo MP4 até 16 MB, PDF, Word, Excel, PowerPoint, CSV, TXT ou áudio; o resto até 10 MB), ou grava áudio. A edição rápida continua no painel: **Editar** em cada item, **Apagar** no fim do editor sempre com confirmação. As regras e os limites são os do app (as funções `conferir*` de `../src/lib`) e o banco confere tudo de novo. A ordem se organiza no app. Estudo do fluxo do ZapVoice que inspirou isso: `docs/referencia-zapvoice.md`.

**Barra de favoritos** (`barra.html`, num quadro que `conteudo.ts` põe por cima da página, logo acima da caixa de mensagem da conversa aberta; não entra no DOM do WhatsApp e só olha onde fica o rodapé da conversa): chips com os itens favoritos. Um clique faz uma coisa só: mensagem vai para a caixa, foto, vídeo e documento abrem a prévia do WhatsApp, áudio vai como voz depois da confirmação com o nome da conversa. O `×` da barra e **Ajustes** escondem a barra.

No menu da conta (topo): **Gerenciar** abre a área WhatsApp do app no ambiente desta extensão (`BASE_LOJA/zap`: Staging ou produção) e **Ajustes** tem "Perguntar antes de enviar áudio" (padrão ligado; desligado, o clique no áudio já envia a voz para a conversa aberta), a barra ligada ou desligada e o tema. Os ajustes ficam em `chrome.storage.local` (`src/ajustes.ts`) e valem na hora para o painel, a barra e a aba.


Na aba **Vender** o dono registra uma venda rápida à vista sem sair da conversa: produtos (com variação), quantidade, preço editável, forma de pagamento e canal da conta (WhatsApp já escolhido, se existir), cliente opcional. Depois, abre a venda no app ou insere o link do recibo na caixa (sem enviar). Prazo, parcelas, desconto e encomenda ficam no app.

Na aba **Produtos**, **Anexar foto** manda a capa do produto e **Fotos** abre as outras para escolher. **Foto, vídeo e documento: Anexar só abre a prévia de anexo do próprio WhatsApp** (foto colando, vídeo e documento soltando na conversa); quem confere e envia, na prévia, é o dono. **Áudio: Enviar áudio de voz** manda uma mensagem de voz (a bolinha com onda) direto na conversa aberta, depois de o dono confirmar o nome dela (ver "Áudio de voz" abaixo).

Decisão e regras de negócio: vault, `negocios/usemarcon/extensao-whatsapp.md`. Partes 1 (produtos), 2 (respostas prontas), 3 (fotos, arquivos e áudios) e 5 (venda rápida). A parte 4 (sequências) saiu na 0.8.1.

## Como funciona

| Peça | Arquivo | O que faz |
| --- | --- | --- |
| Service worker | `src/sw.ts` | Sessão própria em `chrome.storage.local` (supabase-js, chave anon, PKCE), login por e-mail e senha e Google, renovação, sair (só na extensão), busca e entrega do texto à aba do WhatsApp |
| Busca | `src/busca.ts` | `produtos` com `ilike` em nome, marca, SKU e código de barras (cada palavra), SKU de variação, capa assinada (`produto_capas`), link só para o que `vitrine_publica` devolve |
| Texto | `src/formatar.ts` | Monta a mensagem. Preço único (`preco_varejo` ou preço da variação). Nunca a quantidade |
| Respostas prontas | `src/respostas-db.ts`, `src/respostas.ts` | Lista da conta (`respostas_prontas`, migration 0073, RLS do dono) e dados que preenchem as variáveis: nome do negócio, Pix, endereço e telefone (metadados da conta, lidos com `getUser`) e link da loja só quando `vitrine_publica` devolve a loja. As regras das variáveis, da busca e do atalho vivem em `../src/lib/respostas.ts`, o mesmo arquivo do app |
| Criar, editar e apagar | `src/gestao-db.ts`, `src/midias-db.ts` (`subirMidia`, `salvarMidia`, `ligarMidia`, `apagarMidia`), `src/editores.ts` | Respostas e arquivos com o login do dono (RLS, gatilho de posse e limites por conta das migrations 0073 e 0074). As travas de tamanho e formato são as mesmas funções das server actions do app (`conferirResposta`, `conferirTituloMidia`, `conferirArquivo`). Arquivo novo: primeiro o Storage, depois o registro; erro no registro tira o arquivo. Apagar arquivo: registro e depois o Storage, como no app |
| Venda rápida | `src/venda.ts`, `../src/lib/venda-rapida.ts`, rota `../src/app/api/extensao/venda/route.ts` | Formas, canais e clientes da conta (RLS do dono). A venda vai à rota do Marcon com o token do dono (Bearer, conferido no Supabase Auth; CORS só para o ID da extensão), que chama `registrar_venda_unica` (migration 0075) e manda o aviso no celular só quando a venda é nova. Cada tentativa leva uma chave (uuid): repetir a mesma venda (rede caiu, clique de novo) devolve a mesma venda, sem duplicar; mudou qualquer coisa, chave nova. Data no fuso do Brasil, calculada no servidor |
| Painel | `src/painel.ts`, `painel.css`, `src/icones.ts`, `src/conta-db.ts` | Tela do dono com o visual do app: os mesmos tokens de cor de `src/app/globals.css`, a fonte Geist (pacote oficial `geist`, licença OFL copiada junto no build), os ícones de `src/components/icons.tsx`, Grupo, Segmentos, botões e campos de `docs/DESIGN.md`. Claro por padrão, Escuro só com a escolha do dono (como no app). A conta fica num lugar só, no topo: quadrado com a inicial, nome do negócio e nome do dono (o e-mail só quando a conta não tem nome); o toque abre o menu com o e-mail, Seu plano (selo de `src/lib/assinatura.ts`, o mesmo do app), Claro e Escuro e Sair. Sem rodapé. Peças de tela em `src/ui.ts`; editores em `src/editores.ts`. A aba Produtos abre com os produtos da conta em ordem de nome, 30 por vez. No painel lateral do navegador ou, sem ele, embutido na aba do WhatsApp |
| Na aba do WhatsApp | `src/conteudo.ts`, `src/inserir.ts` | Coloca o texto na caixa (evento de colar, depois `execCommand insertText`), confere que entrou, avisa claro se o WhatsApp mudou |
| Mídia | `src/midias-db.ts`, `src/anexar.ts`, `src/base64.ts` | Lista da biblioteca (`midias`, migration 0074) e fotos do produto (`produto_fotos`) com URL assinada; baixa só o arquivo que o dono pediu e manda à aba, que abre a prévia de anexo numa tentativa só (foto: colar; documento: o método de `metodoDoArquivo`, hoje colar; prazo de 4 s para foto e 8 s para documento). Só diz "na prévia" quando a legenda da prévia apareceu; aviso do WhatsApp por cima é recusa. Regras de tipo, tamanho e nome em `../src/lib/midias.ts`, o mesmo arquivo do app |
| Gravador | `src/painel.ts`, `src/microfone.ts` | MediaRecorder em M4A (AAC), até 2 minutos. `microfone.html` abre numa aba para liberar o microfone quando o painel lateral não mostra o pedido |
| Áudio de voz | `src/ogg-opus.ts`, `src/voz.ts`, `src/pagina.ts`, `src/config-wa.ts`, WA-JS (`wa.js`) | O painel converte o áudio (gravado ou da biblioteca) para OGG/Opus mono 48 kHz (WebCodecs + páginas Ogg). A aba pergunta à página o nome da conversa aberta, o painel pede confirmação e só então a página manda UMA mensagem de voz pela WA-JS, se a conversa ainda é a mesma |
| Volta do Google pela aba | `src/retorno.ts` | Plano B do login com Google quando o navegador não tem `chrome.identity.launchWebAuthFlow` |

Permissões (mínimas): `storage`, `identity` e acesso só a `https://web.whatsapp.com/*` e `https://www.facebook.com/*`. Sem painel lateral do navegador. Nada de chave de serviço: o banco aplica a mesma RLS do site. A conta (e-mail, plano, tema e Sair) fica no menu do topo do painel.

ID fixo da extensão: `paecegdlhpfepcjinghnhgghpkidpfna` (campo `key` do manifest, gerado de `chave.json`, que só tem a chave pública).

## Build

Dependências só nesta pasta. O build lê do arquivo de ambiente apenas `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`, confere o `ref` (Staging `odgvhqwqyxtnaxgqiynb`, produção `ouvxsfebfegqcvwmdume`) e recusa chave que não seja a anon.

```bash
cd extensao
npm install
node build.mjs --amb staging  --env ../.env.staging   # dist/staging
node build.mjs --amb producao --env ../.env.local     # dist/producao
```

As duas versões têm o mesmo ID: instale uma de cada vez no mesmo navegador.

## Instalar no Brave (modo desenvolvedor)

1. Gere a pasta (acima). Para o uso do dia a dia, `dist/producao`.
2. No Brave, abra `brave://extensions`.
3. Ligue **Modo do desenvolvedor** (canto de cima, à direita).
4. **Carregar sem compactação** e escolha a pasta `extensao/dist/producao`.
5. Fixe o ícone do Marcon na barra (ícone de quebra-cabeça, alfinete).
6. Abra `https://web.whatsapp.com`, clique no ícone do Marcon e entre com e-mail e senha ou Google.
7. Abra uma conversa, busque o produto e clique em **Inserir**. Revise o texto na caixa e envie você mesmo.

Respostas: crie no painel (**Nova resposta**) ou no app em Configurações, Respostas prontas. No painel, aba **Respostas**, busque por título, texto ou `/atalho` e clique em **Inserir** (ou **Copiar**). A lista recarrega ao abrir a aba, ao voltar ao painel e no botão **Atualizar**. Linha com variável sem dado na conta (ex.: `Chave: {pix}` sem Pix cadastrado) sai do texto.

Atualizar depois de um build novo: em `brave://extensions`, botão de recarregar do card do Marcon, e recarregue a aba do WhatsApp (F5).

## Login com Google (Supabase)

Precisa de duas Redirect URLs no Supabase, Staging primeiro e produção depois. Passo a passo em `docs/AMBIENTES.md`, seção "Extensão do WhatsApp Web". E-mail e senha funcionam sem isso.

## Testes

```bash
npm test                                            # formatador, variáveis, mídia, lista única de itens e ajustes (unitário)
npm run typecheck
node teste/busca-staging.ts ../.env.staging         # login, renovação, busca e sair no Staging, conta de teste
node teste/respostas-staging.ts ../.env.staging     # cria, carrega, preenche, reordena e apaga uma resposta no Staging
node teste/venda-staging.ts ../.env.staging <conta-b.json> [--rota]   # venda sem duplicar, estoque, caixa, conta B, sem login; --rota testa a rota no ar
node teste/gestao-staging.ts ../.env.staging        # criar, editar, apagar e ordenar pelo painel: A faz tudo, atalho repetido e passo vazio recusados, conta B (criada e apagada aqui) e anon não mexem no que é de A
npx esbuild teste/painel-staging.ts --bundle --platform=node --format=esm --packages=external --outfile=teste/dist/painel-staging.mjs
node teste/dist/painel-staging.mjs ../.env.staging  # lista de produtos, fotos do estoque, dados da conta e renomear áudio
node teste/midias-staging.ts ../.env.staging        # mídia pela API: conta A sobe e baixa, conta B (criada e apagada aqui) e anon não leem nada de A
node teste/area-staging.ts ../.env.staging          # 0077: favorito, vídeo e documento, limite por tipo, duplicar, uso_whatsapp, conta B e anon sem acesso
node teste/favoritos-staging.ts ../.env.staging     # coração e barra pela API: marcar, conta B e anon não mexem
node teste/zap-acoes-staging.ts ../.env.staging     # server actions da área /zap (código do app, trocando só next/cache, next/navigation e o cliente do servidor): reordenar e criar, duplicar, trocar metade do passo, descartarEnvio, redirecionamentos
node teste/fluxos-staging.ts ../.env.staging        # fluxos (0079) pela API: A liga, o motor de verdade roda contra o banco com um WhatsApp falso, uma execução por conversa, sem reinício, pausada não envia; conta B (criada e apagada aqui) e anon sem acesso
node teste/servir.mjs                               # simulação em http://127.0.0.1:4317 (caixa e prévia do painel); /fluxos.html = WhatsApp falso com a ponte e o motor de verdade (window.marconFluxos)
```

A simulação (`teste/simulacao.html`) tem uma caixa parecida com a do WhatsApp com quatro modos (editor que trata o colar, caixa simples, sem conversa aberta e layout mudado) e expõe `window.marcon.inserir()`, `window.marcon.inserirTexto(texto)` e `window.marcon.estado()` (inclui quantos envios aconteceram, que tem de ser sempre 0). `painel.html` na mesma porta é a prévia do painel com itens falsos; a página principal mostra também a barra de favoritos (o mesmo `barra-aba.ts`), e `window.marcon.barra()` diz se ela está visível e encostada na caixa; `window.marconUltimo.acoes` lista cada inserir e anexar que o painel pediu (um por clique).

A mesma página simula a prévia de anexo do WhatsApp (por cima da conversa, com Enviar que só o clique envia) em três modos: abre ao colar, abre só pelo método de documento (colar), não abre. `window.marcon.anexar(nome, mime, tamanho)` passa pelo mesmo `anexarArquivo` da extensão; `estado()` traz `naPrevia` e `enviosDeArquivo` (sempre 0).

## Áudio de voz (27/11/2026, pedido do dono depois do teste no WhatsApp real)

No teste do dono, o M4A colado e solto foi recusado pelo WhatsApp ("não é compatível"), nos dois caminhos. Áudio agora vai como **mensagem de voz** (PTT), não como arquivo:

1. O painel converte o áudio para OGG/Opus (`src/ogg-opus.ts`: `AudioEncoder` do navegador e páginas Ogg montadas à mão, testadas em `teste/ogg-opus.test.ts` e decodificadas de volta no navegador na simulação).
2. Pergunta à aba qual conversa está aberta e mostra **"Enviar áudio de voz? Para: <nome>"**. Cancelar não manda nada.
3. Só no clique em **Enviar** da confirmação, a página manda UMA mensagem de voz por `WPP.chat.sendFileMessage(..., { type: "audio", isPtt: true, delay: 0 })` (WA-JS), e só se a conversa aberta ainda for a confirmada. Sem fila, sem atraso, sem "gravando..." simulado, sem envio em massa; um segundo clique enquanto o primeiro vai é recusado.

**Riscos que o dono precisa saber:**

- **Usa funções internas do WhatsApp Web** pela biblioteca WA-JS (`@wppconnect/wa-js`, Apache 2.0, a mesma base de várias extensões do mercado). Quando o WhatsApp atualiza, isso pode parar até a WA-JS ser atualizada e um build novo da extensão sair. Sintoma: "O WhatsApp ainda está carregando" ou "não aceitou o envio" sempre.
- **A WA-JS carrega em toda abertura do WhatsApp Web**, para todo mundo que tem a extensão, mesmo quem nunca manda áudio, e se pendura em funções internas da página (inclusive a que trata mensagem recebida). Se uma atualização do WhatsApp quebrar a WA-JS, o próprio WhatsApp Web pode falhar, não só o áudio. Remédio imediato: desligar a extensão em `brave://extensions` e recarregar a aba. Alternativa a decidir: deixar o áudio de voz desligado por padrão e ligar só para quem ativar (pede a permissão `scripting`).
- **Termos do WhatsApp:** mexer nas funções internas do WhatsApp Web não é permitido pelos termos dele. O risco vem de carregar a WA-JS, não só de enviar. Uso pessoal, um clique por mensagem, tem risco baixo, mas não zero, de o WhatsApp restringir a conta.
- **A ponte não sabe quem a chama.** A WA-JS fica na aba como `window.WPP` e a ponte (`pagina.ts`) atende qualquer script da página. Outra extensão instalada no mesmo navegador conseguiria mandar mensagens por elas sem o clique do dono. Instale só extensões de confiança.
- Enviar o áudio marca a conversa como lida (padrão da WA-JS), como acontece quando o dono responde pelo próprio WhatsApp.
- Se a caixa de mensagem tem texto ainda não enviado, a confirmação avisa: a voz sai na hora e chegaria antes do texto.
- Telemetria da WA-JS desligada (`src/config-wa.ts`: sem Google Analytics, sem os servidores de prévia de link de terceiros).
- O painel lê **só o nome da conversa aberta**, para a confirmação. Nenhuma mensagem é lida.

## Limitação: arquivo órfão no Storage

A política de envio do bucket `midias` soma `u.bytes + tamanho` com o que está no Storage (`midias_uso_storage()`), inclusive arquivo que subiu e não virou registro (erro no meio, aba fechada) ou que ficou de uma conta apagada. Esse arquivo órfão conta no limite de 50 MB e 200 arquivos, mas não aparece em nenhuma lista. O app e a extensão tiram o arquivo quando o registro falha (`descartarEnvio`), mas não há rotina que limpe o resto. A tarefa está no Notion (UseMarcon, Tarefas).

## 0.8.1: o que mudou

- **WhatsApp Web:** o painel empurra a conversa para a esquerda a partir de 900px de janela (folha `#marcon-encolher`, só no `web.whatsapp.com`, removida ao fechar). Abaixo disso, e no Facebook, fica por cima.
- **Sequências saíram na 0.8.1 por decisão do dono. Os dados ficam no banco (migration 0076).** Saíram da extensão (painel, barra, ajustes) e do app (`/zap`). `/zap/sequencias` e `/configuracoes/sequencias` redirecionam para `/zap`. As tabelas `sequencias` e `sequencia_passos`, o RPC `uso_whatsapp` e os limites do plano seguem como estavam; voltar o recurso é reverter o PR.
- **Ouvir áudio:** baixa pelo mesmo caminho do envio de voz (`arquivoMidia`) e toca de um Blob URL local, liberado ao parar, ao acabar, ao trocar de áudio e no `pagehide`. O pedido `urlMidia` saiu.
- **Miniatura quebrada:** imagem com URL assinada que falha dá lugar ao ícone do tipo; URL com erro nem é guardada.
- **Fonte:** Geist em primeiro lugar no painel.

## Mídia: o que o pico técnico mostrou (27/11/2026)

Como pôr um arquivo na conversa sem enviar: o WhatsApp Web abre a **prévia de anexo** quando recebe um arquivo colado (Ctrl+V de um print) ou solto na conversa. A extensão faz o mesmo com evento sintético: `ClipboardEvent("paste")` com um `DataTransfer` que leva o `File`, na caixa de mensagem; se em 2 s a caixa não ficou coberta pela prévia, `dragenter`, `dragover` e `drop` no meio da conversa. Nunca aperta Enter nem clica em Enviar.

Conferido na simulação (Chromium 156): o evento chega à página com o arquivo (nome, tipo e tamanho certos; `isTrusted` falso), a prévia abre nos dois caminhos, o arquivo entra uma vez só, prévia já aberta não recebe outro, e envios = 0. O MediaRecorder grava `audio/mp4` (AAC), não grava OGG; WebM fica de fora porque o WhatsApp manda como documento.

**0.8.1, documento (PDF e DOCX):** o soltar sintético deixou de abrir a prévia de documento no WhatsApp Web atual (a foto, colando, segue certa). O código passou a escolher o método por `metodoDoArquivo(mime)` em `src/anexar.ts` e deixou o colar como método de documento (não depende de campo escondido do WhatsApp). O prazo de espera é 4 s para foto e 8 s para documento (a capa do PDF demora). Se a prévia não tiver caixa de legenda, vale como "abriu" um nome de arquivo novo à vista fora da lista de conversas e do painel. **Pico no WhatsApp real: pendente.** Falta o Dev testar no Staging, com o PDF de teste e um DOCX, um método por vez: (a) colar, (b) `input[type="file"]` já existente em `#main`, (c) soltar com `effectAllowed` e `dropEffect` "copy" e `dragover` repetido (já no código de `arrastar`). Registrar aqui qual abriu e a data; se não for o colar, trocar só `METODO_DOCUMENTO`.

Atualização depois do teste do dono: anexar agora é **uma tentativa por clique** (foto colando, PDF soltando) e só conta como "na prévia" quando a legenda da prévia aparece; o áudio saiu desse caminho (vai como mensagem de voz, acima).

**Só o dono confirma no WhatsApp de verdade** (sem conta de teste do WhatsApp aqui):

1. Se o WhatsApp aceita o colar sintético (`isTrusted` falso) ou só o soltar. Se nenhum abrir a prévia, o painel avisa e oferece **Baixar** para arrastar à mão.
2. Se a prévia aberta cobre a caixa de mensagem (é o sinal de "abriu"). Se não cobrir, a extensão tenta soltar também e o arquivo pode aparecer duas vezes na prévia: tire um antes de enviar.
3. Áudio: conferir que chega como mensagem de voz (bolinha com onda), que toca no celular e que a confirmação mostra o nome certo da conversa.
4. Se o painel embutido (navegador sem painel lateral) consegue usar o microfone dentro do WhatsApp; se não, use **Liberar microfone** ou grave no celular e suba no app.
