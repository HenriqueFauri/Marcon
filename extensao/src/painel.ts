// Painel do Marcon (painel lateral do navegador ou embutido no WhatsApp). Tela simples em DOM puro:
// todo texto vindo do banco entra por textContent, nunca como HTML.
import { AMBIENTE, BASE_LOJA } from "./config.ts";
import { estoqueTotal, formatarMensagem, formatarPreco, type ProdutoBusca } from "./formatar.ts";
import { pedir, type ResultadoAnexar, type Sessao } from "./mensagens.ts";
import { preencherVariaveis, type RespostaPronta } from "./respostas.ts";
import type { RespostasDaConta } from "./respostas-db.ts";
import {
  assinaturaDaVenda,
  canalPadrao,
  CANAIS_SUGERIDOS,
  emCentavos,
  filtrarClientes,
  FORMAS_SUGERIDAS,
  hojeBrasilISO,
  lerPreco,
  mascaraDinheiro,
  MAX_PARCELAS,
  MAX_QUANTIDADE,
  semAcento,
  soDigitos,
  somarMeses,
  sugestoesExtras,
  totalDaVenda,
  validarVendaRapida,
  type ClienteBusca,
  type DadosDaVenda,
  type ItemVendaRapida,
  type Opcao,
  type RespostaVenda,
  type TipoPagamento,
  type VendaFeita,
  type VendaRapida,
} from "./venda.ts";
import { ROTULO_TIPO, detalheDaMidia, rotuloDaMidia } from "./midias.ts";
import type { FotoProduto, MidiaPainel } from "./midias-db.ts";
import type { DadosConta } from "./conta-db.ts";
import { icone, type NomeIcone } from "./icones.ts";
import { avisar, botaoTexto, cabecaDoGrupo, cabecalhoEditor, confirmarApagar, criarAviso, grupo, h, menuFlutuante, segmentado } from "./ui.ts";
import { secaoFluxos } from "./painel-fluxos.ts";
import { FILTROS_ITEM, filtrarItens, juntarItens, type FiltroItem, type TipoItem } from "../../src/lib/itens-whatsapp.ts";
import { SEM_TEXTO, anexarComBotao, confirmarComecoDeSequencia, atualizarDestino, baixarArquivo, bytesDaMidia, copiar, enviarAudioDeVoz, inserirNaConversa, marcarBotaoDeAudio, pedirAnexo, rotuloAudio } from "./acoes.ts";
import { aplicarTema, avisarMudanca, CHAVE_TEMA_ABA, gravarAjustes, lerAjustes, temaAtual, temaGuardado } from "./ajustes.ts";
import {
  INICIO,
  acaoAtual,
  depoisDaAcao,
  montarRoteiro,
  pular,
  rotuloDaAcao,
  rotuloProgresso,
  terminou,
  voltar,
  type Acao,
  type Posicao,
  type Roteiro,
  type Sequencia,
} from "./sequencias.ts";

const app = document.getElementById("app")!;
const embutido = new URLSearchParams(location.search).get("modo") === "embutido";

// Tema como no app: Claro por padrão, Escuro só com a escolha do dono (guardada neste navegador)
aplicarTema(temaGuardado(), false);
// espelha o tema para o painel embutido nascer escuro (o script da aba não lê o localStorage daqui)
chrome.storage.local.set({ [CHAVE_TEMA_ABA]: temaGuardado() }).catch(() => {});

// Topo antes de entrar (ou enquanto carrega): a marca do Marcon
function topo() {
  return h(
    "header",
    { class: "topo" },
    h("div", { class: "marca-inicial", "aria-hidden": "true" }, "M"),
    h("div", { class: "marca-textos" }, h("p", { class: "marca-negocio" }, "Marcon")),
    seloAmbiente(),
    botaoFechar(),
  );
}

function seloAmbiente() {
  return AMBIENTE === "staging" ? h("span", { class: "selo", title: "Versão de teste, ligada ao Staging" }, "Staging") : null;
}
function botaoFechar() {
  return embutido ? h("button", { class: "fechar", type: "button", "aria-label": "Fechar painel", on: { click: () => pedir({ tipo: "fecharPainel" }) } }, icone("fechar")) : null;
}

// A conta num lugar só, ancorada no pé da faixa de ícones: inicial do negócio abre o menu com
// nome do negócio e do dono, email (uma vez), Seu plano, Claro e Escuro, Gerenciar, Ajustes e Sair.
function contaNaFaixa(email: string, aoSair: () => Promise<void>, aoAjustes: () => void, aoAbrirMenu?: () => void) {
  const botao = h(
    "button",
    { class: "trilho-btn conta-inicial", type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": "Conta", title: "Conta" },
    "M",
  );
  const negocio = h("p", { class: "marca-negocio" }, "Marcon");
  const dono = h("p", { class: "marca-dono", hidden: "" }, "");
  const cabeca = h("div", { class: "menu-cabeca" }, negocio, dono);
  const emailNoMenu = h("p", { class: "menu-email" }, email);
  const selo = h("span", { class: "selo-plano" }, "...");
  const plano = h("a", { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/assinatura`, target: "_blank", rel: "noopener" }, h("span", {}, "Seu plano"), selo);
  const botaoTema = (valor: "light" | "dark", rotulo: string) => {
    const b = h("button", { type: "button", "aria-pressed": String(temaAtual() === valor) }, icone(valor === "light" ? "sol" : "lua", 14), rotulo);
    b.addEventListener("click", () => {
      aplicarTema(valor);
      for (const x of tema.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
    });
    return b;
  };
  const tema = h("div", { class: "tema", role: "group", "aria-label": "Tema" }, botaoTema("light", "Claro"), botaoTema("dark", "Escuro"));
  const temaLinha = h("div", { class: "menu-tema" }, tema);
  const gerenciar = h(
    "a",
    { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" },
    h("span", { class: "com-icone" }, icone("externo"), "Gerenciar no Marcon"),
  );
  const ajustes = h("button", { class: "menu-linha", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("ajustes"), "Ajustes"));
  const sair = h("button", { class: "menu-linha sair", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("sair"), "Sair"));
  const menu = h("div", { class: "menu-conta no-pe", role: "menu", "aria-label": "Conta", hidden: "" }, cabeca, emailNoMenu, plano, temaLinha, gerenciar, ajustes, sair);

  if (aoAbrirMenu) {
    botao.addEventListener("click", () => {
      if (menu.hidden) aoAbrirMenu();
    });
  }
  const { fechar } = menuFlutuante(botao, menu);
  gerenciar.addEventListener("click", () => fechar());
  ajustes.addEventListener("click", () => {
    fechar();
    aoAjustes();
  });
  sair.addEventListener("click", async () => {
    sair.disabled = true;
    fechar();
    await aoSair();
  });

  return {
    botao,
    menu,
    fechar,
    mostrar(conta: DadosConta | null) {
      if (!conta) {
        plano.remove();
        return;
      }
      negocio.textContent = conta.nomeNegocio;
      botao.textContent = conta.nomeNegocio.trim().charAt(0).toUpperCase() || "M";
      const temNome = Boolean(conta.nome) && conta.nome !== conta.email;
      dono.hidden = !temNome;
      dono.textContent = temNome ? conta.nome : "";
      emailNoMenu.textContent = conta.email || email;
      if (!conta.plano) plano.remove();
      else {
        selo.textContent = conta.plano.texto;
        selo.className = `selo-plano tom-${conta.plano.tom}`;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Entrar

function telaEntrar(erroInicial?: string) {
  document.body.classList.remove("com-trilho", "recolhido");
  const email = h("input", { class: "campo-linha", type: "email", placeholder: "Email", autocomplete: "username", "aria-label": "Email" });
  const senha = h("input", { class: "campo-linha", type: "password", placeholder: "Senha", autocomplete: "current-password", "aria-label": "Senha" });
  const erro = h("p", { class: "erro-campo", role: "alert" }, erroInicial ?? "");
  const botao = h("button", { class: "btn btn-principal", type: "submit" }, "Entrar");
  const google = h(
    "button",
    {
      class: "btn btn-secundario",
      type: "button",
      on: {
        click: async () => {
          google.disabled = true;
          erro.textContent = "";
          const r = await pedir<Sessao | "aba">({ tipo: "entrarGoogle" });
          google.disabled = false;
          if (!r.ok) erro.textContent = r.erro;
          else if (r.dados === "aba") erro.textContent = "Termine o login na aba que abriu. Depois volte aqui.";
          else telaPrincipal(r.dados);
        },
      },
    },
    "Entrar com Google",
  );

  const form = h(
    "form",
    {
      class: "grupo",
      on: {
        submit: async (e) => {
          e.preventDefault();
          if (!email.value.trim() || !senha.value) {
            erro.textContent = "Preencha email e senha.";
            return;
          }
          botao.disabled = true;
          botao.textContent = "Entrando...";
          erro.textContent = "";
          const r = await pedir<Sessao>({ tipo: "entrar", email: email.value, senha: senha.value });
          senha.value = "";
          botao.disabled = false;
          botao.textContent = "Entrar";
          if (r.ok) telaPrincipal(r.dados);
          else erro.textContent = r.erro;
        },
      },
    },
    h("h2", { class: "grupo-titulo" }, "Sua conta do Marcon"),
    h("div", { class: "cartao" }, email, senha),
    erro,
    h("div", { style: "padding-top:10px" }, botao),
  );

  app.replaceChildren(topo(), form, h("div", { class: "grupo" }, h("p", { class: "ou" }, "ou"), google));
  email.focus();
}

// ---------------------------------------------------------------------------------------------
// Busca e resultados

function capa(p: ProdutoBusca) {
  if (p.capa) return h("img", { class: "capa", src: p.capa, alt: "", loading: "lazy" });
  return h("div", { class: "capa vazia", "aria-hidden": "true" }, (p.nome.trim()[0] ?? "?").toUpperCase());
}

function rotuloEstoque(qtd: number) {
  if (qtd <= 0) return h("span", { class: "estado-aviso" }, "Zerado");
  return h("span", { class: "estado-positivo" }, qtd === 1 ? "1 em estoque" : `${qtd} em estoque`);
}

function botaoInserir(texto: () => string, alvo: string) {
  const inserir = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Inserir ${alvo}` }, "Inserir");
  inserir.addEventListener("click", async () => {
    inserir.disabled = true;
    await inserirNaConversa(texto(), perderSessao);
    inserir.disabled = false;
  });
  return inserir;
}

function botaoCopiar(texto: () => string, alvo: string) {
  const copiarB = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Copiar ${alvo}` }, "Copiar");
  copiarB.addEventListener("click", async () => {
    if (!texto().trim()) return avisar(SEM_TEXTO, true);
    avisar((await copiar(texto())) ? "Texto copiado." : "Não deu para copiar.", false);
  });
  return copiarB;
}

// Foto do produto direto do estoque: Anexar foto (capa) e Fotos (n), que abre a grade embaixo do card.
let perderSessao: (erro: string) => void = () => {};

function fotosProduto(p: Pick<ProdutoBusca, "id" | "nome" | "capaPath" | "totalFotos">) {
  if (!p.capaPath) return null;
  const total = p.totalFotos ?? 1;
  const anexarCapa = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Anexar foto de ${p.nome}` }, "Anexar foto");
  anexarCapa.addEventListener("click", () => anexarComBotao({ tipo: "anexarFoto", path: p.capaPath!, nome: p.nome }, anexarCapa, perderSessao));
  if (total <= 1) return { botoes: [anexarCapa], el: null };

  const escolher = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-expanded": "false", "aria-label": `Escolher entre ${total} fotos de ${p.nome}` }, `Fotos (${total})`);
  const grade = h("div", { class: "fotos", hidden: "" });
  let carregou = false;

  async function alternar() {
    const abrir = grade.hidden;
    grade.hidden = !abrir;
    escolher.setAttribute("aria-expanded", String(abrir));
    if (!abrir || carregou) return;
    grade.replaceChildren(h("p", { class: "detalhe" }, "Carregando..."));
    const r = await pedir<FotoProduto[]>({ tipo: "fotosProduto", produtoId: p.id });
    if (!r.ok) {
      if (r.erro.includes("sessão")) return perderSessao(r.erro);
      grade.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    carregou = true;
    grade.replaceChildren(
      ...r.dados.map((f, i) => {
        const rotulo = `Anexar foto ${i + 1} de ${p.nome}${f.variacao ? `, ${f.variacao}` : ""}`;
        const b = h("button", { class: "foto", type: "button", "aria-label": rotulo, title: f.variacao ?? `Foto ${i + 1}` }, h("img", { src: f.url, alt: "", loading: "lazy" }));
        b.addEventListener("click", () => anexarComBotao({ tipo: "anexarFoto", path: f.path, nome: p.nome }, b, perderSessao));
        return b;
      }),
    );
  }

  escolher.addEventListener("click", () => void alternar());
  return { botoes: [anexarCapa, escolher], el: h("div", { class: "bloco-fotos" }, grade) };
}

function itemProduto(p: ProdutoBusca) {
  const total = estoqueTotal(p);
  const marcaSku = [p.marca, p.sku].filter(Boolean).join(" · ");
  const vitrine = p.link
    ? "Na vitrine"
    : !p.naVitrine
      ? "Fora da vitrine"
      : p.vitrineConferida === false
        ? "Na vitrine, link indisponível agora"
        : "Na vitrine, loja fora do ar";

  let preco = formatarPreco(p.preco);
  if (p.variacoes.length > 0) {
    const precos = p.variacoes.map((v) => v.preco);
    const menor = Math.min(...precos);
    preco = menor === Math.max(...precos) ? formatarPreco(menor) : `A partir de ${formatarPreco(menor)}`;
  }

  const fotos = fotosProduto(p);
  const textoProduto = () => formatarMensagem(p);

  let variacoesEl: HTMLElement | null = null;
  let abrirVariacoes: HTMLButtonElement | null = null;
  if (p.variacoes.length > 0) {
    const listaVars = h(
      "div",
      { class: "variacoes", hidden: "" },
      ...p.variacoes.map((v) => {
        const textoVar = () => formatarMensagem(p, v.id);
        const alvoVar = `${p.nome} ${v.nome}`.trim();
        return h(
          "div",
          { class: "variacao" },
          h("span", { class: "nome", title: v.nome }, v.nome),
          h("span", { class: "detalhe" }, `${formatarPreco(v.preco)} · `, rotuloEstoque(v.estoque)),
          h("div", { class: "acoes-linha" }, botaoInserir(textoVar, alvoVar), botaoCopiar(textoVar, alvoVar)),
        );
      }),
    );
    abrirVariacoes = h(
      "button",
      { class: "abrir-variacoes", type: "button", "aria-expanded": "false" },
      h("span", {}, `${p.variacoes.length} ${p.variacoes.length === 1 ? "opção" : "opções"}`),
      icone("abaixo", 16),
    );
    abrirVariacoes.addEventListener("click", () => {
      const abrir = listaVars.hidden;
      listaVars.hidden = !abrir;
      abrirVariacoes!.setAttribute("aria-expanded", String(abrir));
    });
    variacoesEl = listaVars;
  }

  const acoesLinha = h("div", { class: "acoes-linha" }, botaoInserir(textoProduto, p.nome), botaoCopiar(textoProduto, p.nome), ...(fotos?.botoes ?? []));

  return h(
    "div",
    { class: "produto" },
    capa(p),
    h("span", { class: "nome", title: p.nome }, p.nome),
    h(
      "div",
      { class: "info" },
      marcaSku ? h("span", { class: "detalhe" }, marcaSku) : null,
      h("span", { class: "preco" }, preco),
      h("span", { class: "detalhe" }, rotuloEstoque(total), ` · ${vitrine}`),
    ),
    acoesLinha,
    fotos ? fotos.el : null,
    abrirVariacoes,
    variacoesEl,
  );
}

function iconeLupa() {
  return icone("busca");
}

// ---------------------------------------------------------------------------------------------
// Sequências (parte 4), no topo da aba Respostas. O dono escolhe uma e avança passo a passo: cada
// clique faz UMA ação (põe o texto na caixa ou abre a prévia do anexo) e só depois que ela deu
// certo o painel aponta para a próxima. Nada de timer, nada anda sozinho, nada é enviado.

// a sequência aberta continua onde estava quando a lista recarrega (voltar ao painel, Atualizar)
let tocando: { seqId: string; pos: Posicao } | null = null;

// "Anexar PDF" vira "anexar PDF" (só a primeira letra)
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function blocoSequencias(aoPerderSessao: (erro: string) => void, aoMudarAberta?: (aberta: boolean) => void) {
  const el = h("div", { class: "grupo", hidden: "" });
  let conta: RespostasDaConta | null = null;
  let ocupado = false;

  function roteiroDe(seqId: string): Roteiro | null {
    const seq = conta?.sequencias?.find((s) => s.id === seqId);
    if (!seq || !conta) return null;
    const dados = conta.dados;
    const respostas = conta.respostas.map((r) => ({ id: r.id, titulo: r.titulo, texto: r.texto }));
    return montarRoteiro(seq, conta.passos ?? [], respostas, conta.arquivos ?? [], (t) => preencherVariaveis(t, dados));
  }

  // faz a ação do clique; devolve true se o texto entrou (ou foi copiado para o dono colar) ou a prévia abriu
  async function fazer(a: Acao, botao: HTMLButtonElement): Promise<boolean> {
    // copiou (sem a caixa): o dono cola com a própria mão e o painel já aponta para a ação seguinte
    if (a.tipo === "texto") return inserirNaConversa(a.texto, aoPerderSessao);
    // áudio: mensagem de voz direto na conversa, depois da confirmação com o nome dela
    if (a.midia.tipo === "audio") return enviarAudioDeVoz(a.midia.titulo, () => bytesDaMidia(a.midia.id), botao, aoPerderSessao);
    botao.textContent = "Anexando...";
    const r = await pedirAnexo({ tipo: "anexarMidia", id: a.midia.id });
    if (!r.ok) {
      if (r.erro.includes("sessão")) aoPerderSessao(r.erro);
      else avisar(r.erro, true);
      return false;
    }
    if (r.dados.anexou) {
      avisar(r.dados.mensagem);
      return true;
    }
    const arquivo = r.dados.arquivo;
    avisar(r.dados.mensagem, true, arquivo ? { rotulo: "Baixar", fazer: () => baixarArquivo(arquivo) } : undefined);
    return false;
  }

  // sem sequência aberta, o bloco some: a lista das sequências é a lista única de itens
  function lista() {
    el.hidden = true;
    el.replaceChildren();
  }

  function tocador(r: Roteiro, pos: Posicao) {
    const fim = terminou(r, pos);
    const acao = acaoAtual(r, pos);
    const passo = r.passos[pos.passo];
    const fechar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Fechar");
    fechar.addEventListener("click", () => {
      tocando = null;
      desenhar();
    });
    const voltarB = h("button", { class: "btn-pequeno neutro", type: "button" }, "Voltar");
    voltarB.addEventListener("click", () => mover(voltar(r, pos)));
    if (pos.passo === 0 && pos.acao === 0) voltarB.disabled = true;

    let corpo: Node[];
    if (fim || !acao || !passo) {
      const recomecar = h("button", { class: "btn btn-principal", type: "button" }, "Recomeçar");
      recomecar.addEventListener("click", () => mover(INICIO));
      corpo = [h("div", { class: "vazio" }, h("strong", {}, "Fim da sequência")), h("div", { class: "acoes-seq" }, recomecar), h("div", { class: "acoes" }, voltarB, fechar)];
    } else {
      const principal = h("button", { class: "btn btn-principal", type: "button" }, rotuloDaAcao(acao));
      // passo de áudio: o rótulo segue a conversa à vista (no Facebook só anexa)
      if (acao.tipo !== "texto" && acao.midia.tipo === "audio") marcarBotaoDeAudio(principal);
      principal.addEventListener("click", async () => {
        // um clique, uma ação: botão travado até a ação voltar (clique duplo não insere duas vezes)
        if (ocupado || !tocando) return;
        ocupado = true;
        principal.disabled = true;
        const deu = await fazer(acao, principal);
        ocupado = false;
        // a lista pode ter recarregado durante o clique: avança sobre o roteiro de agora
        const atual = deu && tocando ? roteiroDe(tocando.seqId) : null;
        if (atual && tocando) mover(depoisDaAcao(atual, tocando.pos));
        else desenhar();
      });
      const pularB = h("button", { class: "btn-pequeno neutro", type: "button" }, "Pular");
      pularB.addEventListener("click", () => mover(pular(r, pos)));
      const proxima = passo.acoes[pos.acao + 1];
      const conteudo =
        acao.tipo === "texto"
          ? h("span", { class: "texto-passo" }, acao.texto)
          : h("span", { class: "nome" }, `${rotuloDaMidia(acao.midia)}: ${acao.midia.titulo}`);
      corpo = [
        h(
          "div",
          { class: "passo-atual" },
          passo.titulo ? h("span", { class: "nome" }, passo.titulo) : null,
          conteudo,
          proxima
            ? h(
                "span",
                { class: "detalhe" },
                `Depois: ${proxima.tipo !== "texto" && proxima.midia.tipo === "audio" ? "o áudio" : minuscula(rotuloDaAcao(proxima))}${proxima.tipo === "texto" ? "" : ` (${proxima.midia.titulo})`}`,
              )
            : null,
        ),
        h("div", { class: "acoes-seq" }, principal),
        h("div", { class: "acoes" }, voltarB, pularB, fechar),
      ];
    }
    const rodape =
      r.pulados > 0
        ? r.pulados === 1
          ? "1 passo vazio ficou de fora."
          : `${r.pulados} passos vazios ficaram de fora.`
        : null;
    el.hidden = false;
    aoMudarAberta?.(true);
    el.replaceChildren(
      h("h2", { class: "grupo-titulo" }, `${r.titulo} · ${rotuloProgresso(r, pos)}`),
      h("div", { class: "cartao tocador", role: "group", "aria-label": `Sequência ${r.titulo}` }, ...corpo),
      ...(rodape ? [h("p", { class: "grupo-rodape" }, rodape)] : []),
    );
  }

  function mover(pos: Posicao) {
    if (!tocando) return;
    tocando = { ...tocando, pos };
    desenhar();
  }

  function desenhar() {
    if (ocupado) return;
    if (tocando) {
      const r = roteiroDe(tocando.seqId);
      // a sequência foi apagada no app, ou ficou sem passos: volta à lista
      if (!r || r.passos.length === 0) tocando = null;
      else {
        const pos = tocando.pos.passo > r.passos.length ? { passo: r.passos.length, acao: 0 } : tocando.pos;
        const acoes = r.passos[pos.passo]?.acoes.length ?? 0;
        tocando.pos = pos.acao >= acoes && pos.passo < r.passos.length ? { passo: pos.passo, acao: 0 } : pos;
        return tocador(r, tocando.pos);
      }
    }
    lista();
    aoMudarAberta?.(false);
  }

  return {
    el,
    atualizar(c: RespostasDaConta) {
      conta = c;
      desenhar();
    },
    comecar(seqId: string) {
      tocando = { seqId, pos: INICIO };
      desenhar();
    },
    // passos que vão para a conversa (os vazios ficam de fora)
    passosDe: (seqId: string) => roteiroDe(seqId)?.passos.length ?? 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Itens: mensagens, áudios, fotos e vídeos, documentos e sequências numa lista só (como a área
// WhatsApp do app), com busca, filtro por tipo e "Só favoritos". O coração põe o item na barra de
// favoritos, acima da caixa do WhatsApp. Cada clique faz uma coisa só; quem envia é o dono.

const ICONE_TIPO: Record<TipoItem, NomeIcone> = {
  mensagem: "mensagem",
  audio: "onda",
  imagem: "foto",
  video: "video",
  documento: "documento",
  sequencia: "lista",
};

function iconeDoItem(tipo: TipoItem) {
  return h("div", { class: `capa icone-tipo tipo-${tipo}`, "aria-hidden": "true" }, icone(ICONE_TIPO[tipo], 22));
}

// switch verde do iOS (o Interruptor do app)
function interruptor(titulo: string, ligado: boolean, aoMudar: (v: boolean) => void, ajuda?: string, compacto = false) {
  const entrada = h("input", { type: "checkbox", role: "switch" });
  entrada.checked = ligado;
  entrada.addEventListener("change", () => aoMudar(entrada.checked));
  return h(
    "label",
    { class: compacto ? "interruptor compacto" : "interruptor" },
    h("span", { class: "info" }, h("span", { class: "nome" }, titulo), ajuda ? h("span", { class: "detalhe" }, ajuda) : null),
    entrada,
    h("span", { class: "trilho", "aria-hidden": "true" }),
  );
}

function secaoItens(aoPerderSessao: (erro: string) => void) {
  const campo = h("input", { type: "search", placeholder: "Nome, texto ou /atalho", "aria-label": "Buscar item", autocomplete: "off" });
  const lista = h("div", { class: "grupo" });
  let conta: RespostasDaConta | null = null;
  let midias: MidiaPainel[] | null = null;
  let emCurso: Promise<void> | null = null;
  let tocandoAudio: { id: string; audio: HTMLAudioElement; botao: HTMLButtonElement } | null = null;

  const salvo = sessionStorage.getItem("marcon_filtro") as FiltroItem | null;
  let filtro: FiltroItem = FILTROS_ITEM.some((f) => f.valor === salvo) ? (salvo as FiltroItem) : "tudo";
  let soFavoritos = sessionStorage.getItem("marcon_so_favoritos") === "1";

  const atualizar = botaoTexto("Atualizar", () => carregar(true));

  // ---- filtros por tipo (duas fileiras de três, para nenhum rótulo cortar em 380 px) e Só favoritos
  const botoesFiltro = FILTROS_ITEM.map((f) => {
    const curto = f.rotulo === "Fotos e vídeos" ? "Fotos" : f.rotulo;
    const b = h(
      "button",
      {
        type: "button",
        "aria-pressed": String(f.valor === filtro),
        ...(curto !== f.rotulo ? { "aria-label": f.rotulo, title: f.rotulo } : {}),
      },
      curto,
    );
    b.addEventListener("click", () => {
      filtro = f.valor;
      sessionStorage.setItem("marcon_filtro", filtro);
      for (const x of botoesFiltro) x.setAttribute("aria-pressed", String(x === b));
      desenhar();
    });
    return b;
  });
  const filtros = h("div", { class: "filtros", role: "group", "aria-label": "Tipo de item" }, ...botoesFiltro);
  const soFav = interruptor(
    "Só favoritos",
    soFavoritos,
    (v) => {
      soFavoritos = v;
      sessionStorage.setItem("marcon_so_favoritos", v ? "1" : "0");
      desenhar();
    },
  );

  const sequencias = blocoSequencias(aoPerderSessao);

  // ---- Ouvir um áudio aqui no painel, antes de mandar
  async function ouvir(m: MidiaPainel, botao: HTMLButtonElement) {
    if (tocandoAudio) {
      tocandoAudio.audio.pause();
      tocandoAudio.botao.textContent = "Ouvir";
      const mesmo = tocandoAudio.id === m.id;
      tocandoAudio = null;
      if (mesmo) return;
    }
    const r = await pedir<string>({ tipo: "urlMidia", id: m.id });
    if (!r.ok) return avisar(r.erro, true);
    const audio = new Audio(r.dados);
    tocandoAudio = { id: m.id, audio, botao };
    botao.textContent = "Parar";
    audio.addEventListener("ended", () => {
      botao.textContent = "Ouvir";
      tocandoAudio = null;
    });
    audio.play().catch(() => {
      botao.textContent = "Ouvir";
      tocandoAudio = null;
      avisar("Não deu para tocar o áudio aqui.", true);
    });
  }

  // coração: muda na hora e volta se o banco recusar; a barra do WhatsApp recarrega. Vai no fim da linha de ações.
  function coracao(qual: "mensagem" | "midia" | "sequencia", alvo: { id: string; titulo: string; favorito?: boolean }) {
    const b = h("button", { class: "coracao", type: "button" }, icone("coracao", 18));
    const pintar = () => {
      b.setAttribute("aria-pressed", String(!!alvo.favorito));
      b.setAttribute("aria-label", alvo.favorito ? `Tirar ${alvo.titulo} dos favoritos` : `Pôr ${alvo.titulo} nos favoritos`);
      b.title = alvo.favorito ? "Favorito: está na barra do WhatsApp" : "Pôr na barra de favoritos";
    };
    pintar();
    b.addEventListener("click", async () => {
      if (b.disabled) return;
      const novo = !alvo.favorito;
      alvo.favorito = novo;
      pintar();
      b.disabled = true;
      const r = await pedir({ tipo: "favoritar", qual, id: alvo.id, favorito: novo });
      b.disabled = false;
      if (!r.ok) {
        alvo.favorito = !novo;
        pintar();
        if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
        return avisar(r.erro, true);
      }
      avisarMudanca();
      if (soFavoritos && !novo) desenhar();
    });
    return b;
  }

  function linhaMensagem(r: RespostaPronta, dados: RespostasDaConta["dados"]) {
    const texto = () => preencherVariaveis(r.texto, dados);
    const acoesLinha = h("div", { class: "acoes-linha" }, botaoInserir(texto, r.titulo), botaoCopiar(texto, r.titulo), coracao("mensagem", r));
    return h(
      "div",
      { class: "item" },
      iconeDoItem("mensagem"),
      h("span", { class: "nome", title: r.titulo }, r.titulo, r.atalho ? h("span", { class: "atalho" }, ` /${r.atalho}`) : null),
      h("div", { class: "info" }, h("span", { class: "previa" }, texto() || "Nada")),
      acoesLinha,
      ...(conta?.midias ?? [])
        .filter((m) => m.resposta_id === r.id)
        .map((m) => {
          const voz = m.tipo === "audio";
          const b = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Anexar ${m.titulo}` }, "Anexar");
          if (voz) marcarBotaoDeAudio(b, true, m.titulo);
          b.addEventListener("click", () =>
            voz ? enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), b, aoPerderSessao) : anexarComBotao({ tipo: "anexarMidia", id: m.id }, b, aoPerderSessao),
          );
          return h("div", { class: "anexo-ligado" }, h("span", { class: "detalhe" }, `${ROTULO_TIPO[m.tipo]}: ${m.titulo}`), b);
        }),
    );
  }

  function linhaArquivo(m: MidiaPainel) {
    const voz = m.tipo === "audio";
    const acao = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Anexar ${m.titulo}` }, "Anexar");
    if (voz) marcarBotaoDeAudio(acao, true, m.titulo);
    acao.addEventListener("click", () =>
      voz ? enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), acao, aoPerderSessao) : anexarComBotao({ tipo: "anexarMidia", id: m.id }, acao, aoPerderSessao),
    );
    let ouvirB: HTMLButtonElement | null = null;
    if (voz) {
      const tocandoEste = tocandoAudio?.id === m.id;
      const novoOuvir = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Ouvir ${m.titulo}` }, tocandoEste ? "Parar" : "Ouvir");
      novoOuvir.addEventListener("click", () => void ouvir(m, novoOuvir));
      if (tocandoEste && tocandoAudio) tocandoAudio.botao = novoOuvir;
      ouvirB = novoOuvir;
    }
    const acoesLinha = h("div", { class: "acoes-linha" }, acao, ouvirB, coracao("midia", m));
    return h(
      "div",
      { class: "item" },
      miniaturaMidia(m),
      h("span", { class: "nome", title: m.titulo }, m.titulo),
      h("div", { class: "info" }, h("span", { class: "detalhe" }, detalheDaMidia(m))),
      acoesLinha,
    );
  }

  function linhaSequencia(s: Sequencia) {
    const n = sequencias.passosDe(s.id);
    const comecar = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Começar ${s.titulo}` }, "Começar");
    if (n === 0) comecar.disabled = true;
    comecar.addEventListener("click", async () => {
      if (comecar.disabled) return;
      comecar.disabled = true;
      const sim = await confirmarComecoDeSequencia(s.titulo, n);
      comecar.disabled = false;
      if (!sim) return;
      sequencias.comecar(s.id);
      window.scrollTo(0, 0);
    });
    const acoesLinha = h("div", { class: "acoes-linha" }, comecar, coracao("sequencia", s));
    return h(
      "div",
      { class: "item" },
      iconeDoItem("sequencia"),
      h("span", { class: "nome", title: s.titulo }, s.titulo),
      h("div", { class: "info" }, h("span", { class: "detalhe" }, n === 0 ? "Sem passos" : n === 1 ? "1 passo" : `${n} passos`)),
      acoesLinha,
    );
  }

  function desenhar() {
    if (!conta || !midias) return;
    const respostas = conta.respostas;
    const seqs = conta.sequencias ?? [];
    const itens = juntarItens(respostas, midias, seqs);
    if (itens.length === 0) {
      const gerenciarVazio = h("a", { class: "btn btn-principal", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" }, "Gerenciar no Marcon");
      lista.replaceChildren(
        cabecaDoGrupo("Itens", atualizar),
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nada salvo ainda"),
            "Crie mensagens, arquivos e sequências no Marcon. Eles aparecem aqui.",
            h("div", { style: "padding-top:12px" }, gerenciarVazio),
          ),
        ),
      );
      return;
    }
    const achados = filtrarItens(itens, campo.value, filtro, soFavoritos);
    if (achados.length === 0) {
      const motivo = soFavoritos ? "Nenhum favorito aqui. Toque no coração de um item." : "Tente outra palavra ou outro tipo.";
      lista.replaceChildren(h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), motivo)));
      return;
    }
    const porResposta = new Map(respostas.map((r) => [r.id, r]));
    const porMidia = new Map(midias.map((m) => [m.id, m]));
    const porSeq = new Map(seqs.map((s) => [s.id, s]));
    const linhas = achados.map((i) =>
      i.tipo === "mensagem" ? linhaMensagem(porResposta.get(i.id)!, conta!.dados) : i.tipo === "sequencia" ? linhaSequencia(porSeq.get(i.id)!) : linhaArquivo(porMidia.get(i.id)!),
    );
    lista.replaceChildren(
      cabecaDoGrupo(achados.length === 1 ? "1 item" : `${achados.length} itens`, atualizar),
      h("div", { class: "cartao" }, ...linhas),
    );
  }

  // pedido que chega durante outro espera ele acabar e carrega de novo (item salvo agora aparece)
  async function carregar(manual = false): Promise<void> {
    if (emCurso) {
      await emCurso.catch(() => {});
      if (manual) return;
    }
    const agora = (async () => {
      atualizar.disabled = true;
      atualizar.textContent = "Atualizando...";
      if (!conta) lista.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
      const [r, m] = await Promise.all([pedir<RespostasDaConta>({ tipo: "respostas" }), pedir<MidiaPainel[]>({ tipo: "midias" })]);
      atualizar.disabled = false;
      atualizar.textContent = "Atualizar";
      const erro = !r.ok ? r.erro : !m.ok ? m.erro : null;
      if (erro) {
        if (erro.includes("sessão")) return aoPerderSessao(erro);
        if (conta) avisar(erro, true);
        else lista.replaceChildren(h("p", { class: "erro-campo" }, erro));
        return;
      }
      conta = r.ok ? r.dados : conta;
      midias = m.ok ? m.dados : midias;
      if (conta) sequencias.atualizar(conta);
      desenhar();
      if (manual) avisar("Lista atualizada.");
    })().finally(() => {
      if (emCurso === agora) emCurso = null;
    });
    emCurso = agora;
    return agora;
  }

  campo.addEventListener("input", desenhar);
  const el = h(
    "div",
    { class: "secao" },
    h(
      "div",
      { class: "topo-secao" },
      h("div", { class: "cabeca-secao" }, h("h1", { class: "titulo-editor" }, "Itens"), h("a", { class: "texto-marca pequeno", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" }, "Gerenciar no Marcon")),
      h("div", { class: "busca" }, iconeLupa(), campo),
      filtros,
    ),
    h("div", { class: "grupo" }, h("div", { class: "cartao" }, soFav)),
    sequencias.el,
    lista,
  );
  return {
    el,
    carregar,
    focar: () => campo.focus(),
    carregou: () => conta !== null && midias !== null,
    parar: () => tocandoAudio?.audio.pause(),
  };
}

// ---------------------------------------------------------------------------------------------
// Vender: espelho de "Nova venda" do app (lista inicial, variações recolhidas, carrinho com
// máscara de centavos, À vista / A prazo, Forma/Canal com sugestões, Desconto, Outros gastos, Data,
// lucro estimado e chave idempotente).

interface ItemCarrinho {
  chave: string; // produto ou produto:variação
  produtoId: string;
  variacaoId: string | null;
  nome: string;
  rotulo: string | null;
  foto: string | null;
  custo: number;
  estoque: number;
  quantidade: number;
  preco: string; // como está no campo ("49,90")
}

// A venda em andamento é da conta que a montou. Se a sessão cai e a mesma conta volta, tudo fica
// (carrinho, cliente e chave: tentar de novo não duplica). Outra conta ou Sair limpa tudo.
const carrinho: ItemCarrinho[] = [];
let tentativa: { chave: string; assinatura: string } | null = null;
let clienteDaVenda: { escolhido: ClienteBusca | null; texto: string } = { escolhido: null, texto: "" };
let contaDaVenda: string | null = null;

function limparVenda() {
  carrinho.length = 0;
  tentativa = null;
  clienteDaVenda = { escolhido: null, texto: "" };
}

function vendaDaConta(email: string) {
  if (contaDaVenda !== email) limparVenda();
  contaDaVenda = email;
}

function precoNoCampo(valor: number) {
  return (Math.round(valor * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function secaoVender(aoPerderSessao: (erro: string) => void) {
  const el = h("div", { class: "secao" });
  let dados: DadosDaVenda | null = null;
  let carregando: Promise<void> | null = null;
  let enviando = false;

  // Estado dos campos de pagamento e resumo
  let tipoPagamento: TipoPagamento = "a_vista";
  let formaEscolhida = false;
  let canalEscolhido = false;
  let vencimentoEditado = false;

  // Lista inicial de produtos (página 0, mostra 8 e soma 20 a cada "Mostrar mais produtos")
  let catalogo: ProdutoBusca[] = [];
  let paginaCatalogo = 0;
  let temMaisCatalogo = false;
  let visiveisCatalogo = 8;
  let carregandoProdutos = false;
  const abertasVars = new Set<string>();

  const campoBusca = h("input", { type: "search", placeholder: "Buscar produto, marca ou SKU", "aria-label": "Buscar produto para vender", autocomplete: "off" });
  const listaProdutosEl = h("div", { class: "grupo" });
  const itensEl = h("section", { class: "grupo" });

  // SelectOuTexto: cadastrados + sugestões ainda não cobertas + "Outro (digitar)"
  function criarSelectOuTexto(rotulo: string, placeholderOutro: string, sugestoesLista: readonly string[], aoMudar: () => void) {
    const sel = h("select", { class: "seletor", "aria-label": rotulo });
    const outroInput = h("input", { class: "campo", type: "text", placeholder: placeholderOutro, "aria-label": `${rotulo} (digitar)`, maxlength: "60", hidden: "" });
    let opcoesAtuais: Opcao[] = [];

    function popular(opcoes: Opcao[], valorInicial?: { id?: string | null; sug?: string | null }) {
      opcoesAtuais = opcoes;
      const extras = sugestoesExtras(opcoes, sugestoesLista);
      const antes = sel.value;
      sel.replaceChildren(
        h("option", { value: "" }, "Escolher"),
        ...opcoes.map((o) => h("option", { value: o.id }, o.nome)),
        ...extras.map((n) => h("option", { value: `sug:${n}` }, n)),
        h("option", { value: "__outro" }, "Outro (digitar)"),
      );
      if (valorInicial?.id && opcoes.some((o) => o.id === valorInicial.id)) sel.value = valorInicial.id;
      else if (valorInicial?.sug && extras.includes(valorInicial.sug)) sel.value = `sug:${valorInicial.sug}`;
      else if (valorInicial) sel.value = "";
      else if ([...sel.options].some((o) => o.value === antes)) sel.value = antes;
      outroInput.hidden = sel.value !== "__outro";
    }

    sel.addEventListener("change", () => {
      outroInput.hidden = sel.value !== "__outro";
      if (!outroInput.hidden) outroInput.focus();
      aoMudar();
    });
    outroInput.addEventListener("input", aoMudar);

    function ler(): { id: string | null; nome: string | null } {
      if (sel.value === "__outro") return { id: null, nome: outroInput.value.replace(/\s+/g, " ").trim() || null };
      if (sel.value.startsWith("sug:")) return { id: null, nome: sel.value.slice(4) };
      if (sel.value && opcoesAtuais.some((o) => o.id === sel.value)) return { id: sel.value, nome: null };
      return { id: null, nome: null };
    }

    function resetar() {
      sel.value = "";
      outroInput.value = "";
      outroInput.hidden = true;
    }

    const linha = h("div", {}, h("label", { class: "linha-seletor" }, h("span", {}, rotulo), sel), h("div", { class: "linha", hidden: "" }, outroInput));
    const wrapOutro = linha.lastElementChild as HTMLElement;
    const atualizarVisibilidadeOutro = () => (wrapOutro.hidden = sel.value !== "__outro");
    sel.addEventListener("change", atualizarVisibilidadeOutro);

    return {
      linha,
      sel,
      popular(opcoes: Opcao[], valorInicial?: { id?: string | null; sug?: string | null }) {
        popular(opcoes, valorInicial);
        atualizarVisibilidadeOutro();
      },
      ler,
      resetar() {
        resetar();
        atualizarVisibilidadeOutro();
      },
    };
  }

  const forma = criarSelectOuTexto("Forma", "Como o cliente pagou", FORMAS_SUGERIDAS, () => {
    formaEscolhida = true;
    atualizarResumo();
  });
  const canal = criarSelectOuTexto("Canal", "Onde você vendeu", CANAIS_SUGERIDOS, () => {
    canalEscolhido = true;
    atualizarResumo();
  });

  window.addEventListener("marcon-destino", (ev) => {
    const onde = (ev as CustomEvent<string | null>).detail;
    if (!dados || canalEscolhido || !onde || carrinho.length > 0) return;
    const isFb = onde === "facebook";
    const sugerido = canalPadrao(dados.canais, isFb ? "facebook" : "whatsapp");
    canal.popular(dados.canais, sugerido ? { id: sugerido.id } : { sug: isFb ? "Facebook Marketplace" : "WhatsApp" });
  });

  // Campos À prazo
  const entradaInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Entrada (R$)" });
  entradaInput.addEventListener("input", () => {
    entradaInput.value = mascaraDinheiro(entradaInput.value);
    atualizarResumo();
  });
  const parcelasInput = h("input", { class: "seletor", type: "number", min: "1", max: String(MAX_PARCELAS), step: "1", inputmode: "numeric", value: "2", "aria-label": "Parcelas" });
  parcelasInput.addEventListener("input", atualizarResumo);
  const vencimentoInput = h("input", { class: "seletor", type: "date", "aria-label": "Primeiro vencimento" });
  vencimentoInput.value = somarMeses(hojeBrasilISO(), 1);
  vencimentoInput.addEventListener("input", () => {
    vencimentoEditado = true;
    atualizarResumo();
  });
  const blocoPrazo = h(
    "div",
    { class: "grupo", hidden: "" },
    h(
      "div",
      { class: "cartao" },
      h("label", { class: "linha-seletor" }, h("span", {}, "Entrada (R$)"), entradaInput),
      h("label", { class: "linha-seletor" }, h("span", {}, "Parcelas"), parcelasInput),
      h("label", { class: "linha-seletor com-data" }, h("span", {}, "Primeiro vencimento"), vencimentoInput),
    ),
  );

  // Desconto, Outros gastos, Data da venda
  const descontoInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Desconto (R$)" });
  descontoInput.addEventListener("input", () => {
    descontoInput.value = mascaraDinheiro(descontoInput.value);
    atualizarResumo();
  });
  const outrosGastosInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Outros gastos (R$)" });
  outrosGastosInput.addEventListener("input", () => {
    outrosGastosInput.value = mascaraDinheiro(outrosGastosInput.value);
    atualizarResumo();
  });
  let dataEditada = false;
  const dataInput = h("input", { class: "seletor", type: "date", max: hojeBrasilISO(), "aria-label": "Data da venda" });
  dataInput.value = hojeBrasilISO();
  dataInput.addEventListener("input", () => {
    dataEditada = true;
    if (!vencimentoEditado) vencimentoInput.value = somarMeses(dataInput.value || hojeBrasilISO(), 1);
    atualizarResumo();
  });

  // Mais opções: Desconto, Outros gastos e Data da venda ficam recolhidos; abre sozinho quando algum tem valor
  const linhaDesconto = h("label", { class: "linha-seletor" }, h("span", {}, "Desconto (R$)"), descontoInput);
  const linhaOutros = h("label", { class: "linha-seletor" }, h("span", {}, "Outros gastos (R$)"), outrosGastosInput);
  const linhaData = h("label", { class: "linha-seletor com-data" }, h("span", {}, "Data da venda"), dataInput);
  const detalheMaisEl = h("span", { class: "detalhe" });
  const linhaMais = h("button", { class: "linha-mais", type: "button", "aria-expanded": "false", "aria-controls": "vender-extras" }, h("span", {}, "Mais opções"), detalheMaisEl, icone("abaixo", 16));
  const extrasEl = h("div", { class: "cartao", id: "vender-extras", hidden: "" }, linhaDesconto, linhaOutros, linhaData);
  let extrasFechadosPeloDono = false;
  function mostrarExtras(aberto: boolean) {
    extrasEl.hidden = !aberto;
    linhaMais.setAttribute("aria-expanded", String(aberto));
  }
  linhaMais.addEventListener("click", () => {
    extrasFechadosPeloDono = !extrasEl.hidden;
    mostrarExtras(extrasEl.hidden);
    atualizarMais();
  });
  // o que está valendo, para nada ficar escondido sem aviso
  function atualizarMais() {
    const valendo: string[] = [];
    if (emCentavos(lerCampoDinheiro(descontoInput)) > 0) valendo.push("Desconto");
    if (emCentavos(lerCampoDinheiro(outrosGastosInput)) > 0) valendo.push("Outros gastos");
    if (dataEditada) valendo.push("Data");
    if (valendo.length === 0) extrasFechadosPeloDono = false;
    else if (extrasEl.hidden && !extrasFechadosPeloDono) mostrarExtras(true);
    detalheMaisEl.textContent = extrasEl.hidden ? valendo.join(", ") : "";
  }

  // Cliente
  const campoCliente = h("input", { class: "campo-linha", type: "text", placeholder: "Nome ou telefone (opcional)", "aria-label": "Cliente", autocomplete: "off", maxlength: "120" });
  const sugestoes = h("div", {});
  const clienteRodape = h("p", { class: "grupo-rodape", hidden: "" }, "");

  // Resumo e rodapé; Cliente, Pagamento, Resumo e rodapé só aparecem com item no carrinho
  const resumoGrupoEl = h("section", { class: "grupo" });
  const erroEl = h("p", { class: "erro-campo", role: "alert" });
  const confirmar = h("button", { class: "btn btn-principal", type: "button" }, "Registrar venda");
  const grupoCliente = h("section", { class: "grupo" });
  const grupoPagamento = h("section", { class: "grupo" });
  const rodapeEl = h("div", { class: "rodape-venda glass" }, erroEl, confirmar);

  // ---- busca e catálogo de produtos
  let ultimo = 0;
  let timer: number | undefined;
  let resultadosBusca: ProdutoBusca[] | null = null;

  async function carregarCatalogo(pagina: number) {
    if (carregandoProdutos) return;
    carregandoProdutos = true;
    if (pagina === 0 && catalogo.length === 0) listaProdutosEl.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
    const r = await pedir<{ produtos: ProdutoBusca[]; temMais: boolean }>({ tipo: "listarProdutos", pagina });
    carregandoProdutos = false;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      if (pagina === 0) listaProdutosEl.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      else avisar(r.erro, true);
      return;
    }
    catalogo = pagina === 0 ? r.dados.produtos : [...catalogo, ...r.dados.produtos];
    paginaCatalogo = pagina;
    temMaisCatalogo = r.dados.temMais;
    desenharProdutos();
  }

  async function buscar() {
    const termo = campoBusca.value.trim();
    const n = ++ultimo;
    if (termo.length < 2) {
      resultadosBusca = null;
      desenharProdutos();
      return;
    }
    const r = await pedir<ProdutoBusca[]>({ tipo: "buscar", termo });
    if (n !== ultimo) return;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      return listaProdutosEl.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
    }
    resultadosBusca = r.dados;
    desenharProdutos();
  }

  campoBusca.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(buscar, 250);
  });
  campoBusca.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      buscar();
    }
  });

  function qtdNoCarrinho(chave: string): number {
    return carrinho.find((i) => i.chave === chave)?.quantidade ?? 0;
  }

  function desenharProdutos() {
    const lista = resultadosBusca ?? catalogo.slice(0, visiveisCatalogo);
    if (resultadosBusca === null && catalogo.length === 0) {
      if (carregandoProdutos) return;
      listaProdutosEl.replaceChildren(
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nenhum produto ainda"),
            "Cadastre no Marcon e eles aparecem aqui.",
            h("div", { style: "padding-top:12px" }, h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/produtos/novo`, target: "_blank", rel: "noopener" }, "Cadastrar produto")),
          ),
        ),
      );
      return;
    }
    if (resultadosBusca !== null && resultadosBusca.length === 0) {
      listaProdutosEl.replaceChildren(
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra, o SKU ou o código de barras.")),
      );
      return;
    }

    const linhas: Node[] = [];
    for (const p of lista) {
      const totalEst = estoqueTotal(p);
      const miniatura = p.capa
        ? h("img", { class: "capa", src: p.capa, alt: "", loading: "lazy" })
        : h("div", { class: "capa vazia", "aria-hidden": "true" }, (p.nome.trim()[0] ?? "?").toUpperCase());

      if (p.variacoes.length === 0) {
        const zerado = p.estoque <= 0;
        const noCarr = qtdNoCarrinho(p.id);
        const btn = h(
          "button",
          { class: `linha-item linha-produto-vender${zerado ? " zerado" : ""}`, type: "button", ...(zerado ? { disabled: "" } : {}) },
          miniatura,
          h("div", { class: "info" }, h("span", { class: "nome" }, p.nome), h("span", { class: "detalhe" }, `${formatarPreco(p.preco)} · `, rotuloEstoque(p.estoque))),
          noCarr > 0 ? h("span", { class: "selo-plano tom-positive" }, String(noCarr)) : icone("mais", 18),
        );
        if (!zerado) btn.addEventListener("click", () => adicionar(p));
        linhas.push(btn);
      } else {
        const aberta = abertasVars.has(p.id);
        const precos = p.variacoes.map((v) => v.preco);
        const menor = Math.min(...precos);
        const faixa = menor === Math.max(...precos) ? formatarPreco(menor) : `A partir de ${formatarPreco(menor)}`;
        const btnPai = h(
          "button",
          { class: `linha-item linha-produto-vender${totalEst <= 0 ? " zerado" : ""}`, type: "button", "aria-expanded": String(aberta) },
          miniatura,
          h("div", { class: "info" }, h("span", { class: "nome" }, p.nome), h("span", { class: "detalhe" }, `${faixa} · ${p.variacoes.length} ${p.variacoes.length === 1 ? "opção" : "opções"}`)),
          icone(aberta ? "acima" : "abaixo", 16),
        );
        btnPai.addEventListener("click", () => {
          if (abertasVars.has(p.id)) abertasVars.delete(p.id);
          else abertasVars.add(p.id);
          desenharProdutos();
        });
        linhas.push(btnPai);
        if (aberta) {
          for (const v of p.variacoes) {
            const zerado = v.estoque <= 0;
            const noCarr = qtdNoCarrinho(`${p.id}:${v.id}`);
            const btnVar = h(
              "button",
              { class: `linha-item linha-produto-vender variacao-vender${zerado ? " zerado" : ""}`, type: "button", ...(zerado ? { disabled: "" } : {}) },
              h("div", { class: "info" }, h("span", { class: "nome" }, v.nome), h("span", { class: "detalhe" }, `${formatarPreco(v.preco)} · `, rotuloEstoque(v.estoque))),
              noCarr > 0 ? h("span", { class: "selo-plano tom-positive" }, String(noCarr)) : icone("mais", 18),
            );
            if (!zerado) btnVar.addEventListener("click", () => adicionar(p, v.id));
            linhas.push(btnVar);
          }
        }
      }
    }

    const temMaisVisivel = resultadosBusca === null && (visiveisCatalogo < catalogo.length || temMaisCatalogo);
    const mais = temMaisVisivel ? h("button", { class: "btn btn-secundario", type: "button" }, "Mostrar mais produtos") : null;
    mais?.addEventListener("click", async () => {
      visiveisCatalogo += 20;
      if (visiveisCatalogo > catalogo.length && temMaisCatalogo) {
        mais.disabled = true;
        mais.textContent = "Carregando...";
        await carregarCatalogo(paginaCatalogo + 1);
      } else {
        desenharProdutos();
      }
    });

    listaProdutosEl.replaceChildren(
      h("div", { class: "cartao" }, ...linhas),
      ...(mais ? [mais] : []),
    );
  }

  function adicionar(p: ProdutoBusca, variacaoId?: string) {
    const v = variacaoId ? p.variacoes.find((x) => x.id === variacaoId) : undefined;
    if ((v ? v.estoque : p.estoque) <= 0) return;
    const chave = v ? `${p.id}:${v.id}` : p.id;
    const existente = carrinho.find((i) => i.chave === chave);
    if (existente) existente.quantidade += 1;
    else
      carrinho.push({
        chave,
        produtoId: p.id,
        variacaoId: v?.id ?? null,
        nome: p.nome,
        rotulo: v?.nome ?? null,
        foto: p.capa,
        custo: v ? (v.custo ?? p.custo ?? 0) : (p.custo ?? 0),
        estoque: v ? v.estoque : p.estoque,
        quantidade: 1,
        preco: precoNoCampo(v ? v.preco : p.preco),
      });
    desenharProdutos();
    desenharItens();
  }

  // ---- itens no carrinho
  function desenharItens() {
    const titulo = carrinho.length === 0 ? "Carrinho" : carrinho.length === 1 ? "Carrinho · 1 item" : `Carrinho · ${carrinho.length} itens`;
    if (carrinho.length === 0) {
      itensEl.replaceChildren();
      itensEl.hidden = true;
    } else {
      itensEl.hidden = false;
      itensEl.replaceChildren(
        h("h2", { class: "grupo-titulo" }, titulo),
        h("div", { class: "cartao" }, ...carrinho.map(linhaCarrinho)),
      );
    }
    atualizarResumo();
  }

  function linhaCarrinho(item: ItemCarrinho) {
    const qtd = h("input", { class: "qtd", type: "number", min: "1", step: "1", inputmode: "numeric", "aria-label": `Quantidade de ${item.nome}` });
    qtd.value = String(item.quantidade);
    const preco = h("input", { class: "preco-campo", type: "text", inputmode: "numeric", "aria-label": `Preço de ${item.nome}` });
    preco.value = item.preco;
    const aviso = h("span", { class: "detalhe" });
    const subtotal = h("span", { class: "subtotal" });
    const btnMenos = h("button", { type: "button", "aria-label": item.quantidade <= 1 ? `Tirar ${item.nome}` : `Diminuir ${item.nome}` }, icone(item.quantidade <= 1 ? "lixo" : "menos", 16));

    function refletir() {
      const p = lerPreco(item.preco);
      subtotal.textContent = Number.isFinite(p) ? formatarPreco(totalDaVenda([{ quantidade: item.quantidade, preco_unitario: p }])) : "";
      preco.toggleAttribute("aria-invalid", !Number.isFinite(p));
      if (item.quantidade > item.estoque) {
        aviso.replaceChildren(h("span", { class: "estado-aviso" }, item.estoque <= 0 ? "Zerado" : `Só ${item.estoque} em estoque`));
      } else aviso.replaceChildren(rotuloEstoque(item.estoque));
      btnMenos.setAttribute("aria-label", item.quantidade <= 1 ? `Tirar ${item.nome}` : `Diminuir ${item.nome}`);
      btnMenos.replaceChildren(icone(item.quantidade <= 1 ? "lixo" : "menos", 16));
      atualizarResumo();
    }
    const mudarQtd = (n: number) => {
      if (n < 1) {
        carrinho.splice(carrinho.indexOf(item), 1);
        desenharProdutos();
        desenharItens();
        return;
      }
      item.quantidade = Math.min(MAX_QUANTIDADE, Math.trunc(n) || 1);
      qtd.value = String(item.quantidade);
      desenharProdutos();
      refletir();
    };
    btnMenos.addEventListener("click", () => mudarQtd(item.quantidade - 1));
    qtd.addEventListener("change", () => mudarQtd(Number(qtd.value)));
    preco.addEventListener("input", () => {
      const mascarado = mascaraDinheiro(preco.value);
      preco.value = item.preco = mascarado || "0,00";
      refletir();
    });
    refletir();

    const miniatura = item.foto
      ? h("img", { class: "capa", src: item.foto, alt: "", loading: "lazy" })
      : h("div", { class: "capa vazia", "aria-hidden": "true" }, (item.nome.trim()[0] ?? "?").toUpperCase());

    return h(
      "div",
      { class: "item-venda" },
      h(
        "div",
        { class: "item-topo" },
        miniatura,
        h("div", { class: "info" }, h("span", { class: "nome" }, item.rotulo ? `${item.nome} (${item.rotulo})` : item.nome), aviso),
      ),
      h(
        "div",
        { class: "controles" },
        h(
          "div",
          { class: "passo" },
          btnMenos,
          qtd,
          h("button", { type: "button", "aria-label": `Aumentar ${item.nome}`, on: { click: () => mudarQtd(item.quantidade + 1) } }, icone("mais", 16)),
        ),
        h("label", { class: "preco-rotulo" }, "R$", preco, icone("lapis", 14)),
      ),
      h(
        "div",
        { class: "item-rodape" },
        h(
          "button",
          {
            class: "texto-perigo pequeno",
            type: "button",
            "aria-label": `Tirar ${item.nome}`,
            on: {
              click: () => {
                carrinho.splice(carrinho.indexOf(item), 1);
                desenharProdutos();
                desenharItens();
              },
            },
          },
          "Tirar",
        ),
        subtotal,
      ),
    );
  }

  // ---- cliente
  campoCliente.value = clienteDaVenda.texto;
  campoCliente.addEventListener("input", () => {
    clienteDaVenda.escolhido = null;
    clienteDaVenda.texto = campoCliente.value;
    desenharSugestoes();
    atualizarResumo();
  });
  function atualizarRodapeCliente() {
    if (clienteDaVenda.escolhido) {
      clienteRodape.textContent = clienteDaVenda.escolhido.telefone ? `Cliente cadastrado · ${clienteDaVenda.escolhido.telefone}` : "Cliente cadastrado";
      clienteRodape.hidden = false;
      return;
    }
    const termo = campoCliente.value;
    const lista = dados ? filtrarClientes(dados.clientes, termo, 5) : [];
    const soNumero = soDigitos(termo).length > 0 && !/\p{L}/u.test(termo);
    if (tipoPagamento === "a_prazo") {
      clienteRodape.textContent = !termo.trim()
        ? "Obrigatório na venda a prazo."
        : soNumero && lista.length === 0
          ? "Nenhum cliente com esse telefone. Digite o nome."
          : lista.length > 0
            ? "Toque no cliente ou siga com o nome digitado."
            : "Obrigatório na venda a prazo.";
      clienteRodape.hidden = false;
      return;
    }
    clienteRodape.textContent = !termo.trim()
      ? ""
      : soNumero && lista.length === 0
        ? "Nenhum cliente com esse telefone. Digite o nome para vender avulsa."
        : lista.length > 0
          ? "Toque no cliente ou siga com o nome digitado (avulsa)."
          : "Sem cadastro: o nome vai só nesta venda.";
    clienteRodape.hidden = !clienteRodape.textContent;
  }

  function desenharSugestoes() {
    const termo = campoCliente.value;
    if (clienteDaVenda.escolhido) {
      sugestoes.replaceChildren();
      atualizarRodapeCliente();
      return;
    }
    const lista = dados ? filtrarClientes(dados.clientes, termo, 5) : [];
    sugestoes.replaceChildren(
      ...lista.map((c) =>
        h(
          "button",
          {
            class: "sugestao",
            type: "button",
            on: {
              click: () => {
                clienteDaVenda.escolhido = c;
                campoCliente.value = clienteDaVenda.texto = c.nome;
                desenharSugestoes();
                atualizarResumo();
              },
            },
          },
          h("span", { class: "nome" }, c.nome),
          c.telefone ? h("span", { class: "detalhe" }, c.telefone) : null,
        ),
      ),
    );
    atualizarRodapeCliente();
  }

  function lerCampoDinheiro(input: HTMLInputElement): number {
    const p = lerPreco(input.value || "0");
    return Number.isFinite(p) ? p : 0;
  }

  function montarVenda(): Omit<VendaRapida, "chave"> | string {
    if (carrinho.length === 0) return "Adicione pelo menos um produto.";
    const itens: ItemVendaRapida[] = [];
    for (const i of carrinho) {
      const p = lerPreco(i.preco);
      if (!Number.isFinite(p)) return `Confira o preço de ${i.nome}.`;
      itens.push({ produto_id: i.produtoId, variacao_id: i.variacaoId, quantidade: i.quantidade, preco_unitario: p });
    }
    const falta = carrinho.find((i) => i.quantidade > i.estoque);
    if (falta) {
      return falta.estoque <= 0
        ? `${falta.nome} está zerado.`
        : `Só ${falta.estoque} de ${falta.nome} em estoque. Ajuste a quantidade.`;
    }
    const f = forma.ler();
    const c = canal.ler();
    const nomeLivre = campoCliente.value.replace(/\s+/g, " ").trim();
    const desconto = lerCampoDinheiro(descontoInput);
    const outrosGastos = lerCampoDinheiro(outrosGastosInput);
    const entrada = tipoPagamento === "a_prazo" ? lerCampoDinheiro(entradaInput) : 0;
    const numeroParcelas = tipoPagamento === "a_prazo" ? Number(parcelasInput.value) || 0 : 1;
    const primeiroVencimento = tipoPagamento === "a_prazo" ? vencimentoInput.value || null : null;
    const data = dataEditada ? dataInput.value || null : null;
    return {
      itens,
      formaPagamentoId: f.id,
      formaNome: f.nome,
      canalId: c.id,
      canalNome: c.nome,
      clienteId: clienteDaVenda.escolhido?.id ?? null,
      clienteNome: clienteDaVenda.escolhido ? clienteDaVenda.escolhido.nome : /\p{L}/u.test(nomeLivre) ? nomeLivre : null,
      desconto,
      outrosGastos,
      tipoPagamento,
      numeroParcelas,
      primeiroVencimento,
      entrada,
      data,
    };
  }

  function atualizarResumo() {
    const itens = carrinho.map((i) => ({ quantidade: i.quantidade, preco_unitario: lerPreco(i.preco), custo: i.custo }));
    const validos = itens.every((i) => Number.isFinite(i.preco_unitario));
    const subtotalCent = validos ? Math.round(totalDaVenda(itens) * 100) : 0;
    const descontoCent = emCentavos(lerCampoDinheiro(descontoInput));
    const gastosCent = emCentavos(lerCampoDinheiro(outrosGastosInput));
    const totalCent = Math.max(0, subtotalCent - descontoCent);
    const custoCent = itens.reduce((s, i) => s + i.quantidade * emCentavos(i.custo), 0);
    const lucroCent = totalCent - custoCent - gastosCent;
    const total = totalCent / 100;

    // carrinho vazio: só a busca e os produtos; o resto fica guardado, escondido
    const vazio = carrinho.length === 0;
    grupoCliente.hidden = vazio;
    grupoPagamento.hidden = vazio;
    resumoGrupoEl.hidden = vazio;
    rodapeEl.hidden = vazio;
    atualizarMais();

    const linhasResumo: HTMLElement[] = [
      h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Subtotal"), h("span", {}, formatarPreco(subtotalCent / 100))),
    ];
    if (descontoCent > 0) {
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Desconto"), h("span", {}, formatarPreco(descontoCent / 100))));
    }
    if (gastosCent > 0) {
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Outros gastos"), h("span", {}, formatarPreco(gastosCent / 100))));
    }
    linhasResumo.push(
      h("div", { class: "linha-resumo destaque" }, h("span", {}, "Total"), h("span", {}, formatarPreco(total))),
      h(
        "div",
        { class: "linha-resumo" },
        h("span", { class: "detalhe" }, lucroCent < 0 ? "Prejuízo estimado" : "Lucro estimado"),
        h("span", { class: lucroCent < 0 ? "erro-campo" : "estado-positivo" }, formatarPreco(Math.abs(lucroCent) / 100)),
      ),
    );
    if (tipoPagamento === "a_prazo" && carrinho.length > 0 && validos) {
      const entCent = emCentavos(lerCampoDinheiro(entradaInput));
      const nParc = Math.max(1, Math.min(MAX_PARCELAS, Math.trunc(Number(parcelasInput.value)) || 1));
      const restanteCent = Math.max(0, totalCent - entCent);
      const parcTexto = `${nParc}x de ${formatarPreco(restanteCent / 100 / nParc)}`;
      const detalhePrazo = entCent > 0 ? `Entrada de ${formatarPreco(entCent / 100)} hoje. ${parcTexto}` : parcTexto;
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Parcelas"), h("span", {}, detalhePrazo)));
    }
    resumoGrupoEl.replaceChildren(h("h2", { class: "grupo-titulo" }, "Resumo"), h("div", { class: "cartao" }, ...linhasResumo));

    if (!enviando) {
      confirmar.disabled = carrinho.length === 0 || !validos;
      confirmar.textContent = carrinho.length === 0 ? "Registrar venda" : validos ? `Registrar venda · ${formatarPreco(total)}` : "Confira os preços";
    }
    erroEl.textContent = "";
  }

  function resetarFormularioVenda() {
    limparVenda();
    tipoPagamento = "a_vista";
    formaEscolhida = false;
    canalEscolhido = false;
    vencimentoEditado = false;
    campoCliente.value = "";
    descontoInput.value = "";
    outrosGastosInput.value = "";
    entradaInput.value = "";
    parcelasInput.value = "2";
    dataEditada = false;
    extrasFechadosPeloDono = false;
    mostrarExtras(false);
    dataInput.max = hojeBrasilISO();
    dataInput.value = hojeBrasilISO();
    vencimentoInput.value = somarMeses(dataInput.value, 1);
    forma.resetar();
    canal.resetar();
    campoBusca.value = "";
    resultadosBusca = null;
  }

  confirmar.addEventListener("click", async () => {
    if (enviando) return;
    const venda = montarVenda();
    if (typeof venda === "string") {
      erroEl.textContent = venda;
      return;
    }
    const assinatura = assinaturaDaVenda(venda);
    if (!tentativa || tentativa.assinatura !== assinatura) tentativa = { chave: crypto.randomUUID(), assinatura };
    const validada = validarVendaRapida({ ...venda, chave: tentativa.chave });
    if (!validada.ok) {
      erroEl.textContent = validada.erro;
      return;
    }

    const zerados = carrinho.filter((i) => emCentavos(lerPreco(i.preco)) === 0);
    if (zerados.length > 0) {
      const texto = zerados.length === 1 ? `${zerados[0].nome} está com preço zerado.` : `${zerados.length} itens estão com preço zerado.`;
      if (!(await confirmarApagar("Registrar com preço R$ 0,00?", texto, "Registrar assim mesmo", false))) return;
    }

    enviando = true;
    confirmar.disabled = true;
    confirmar.textContent = "Registrando...";
    erroEl.textContent = "";
    const r = (await pedir<VendaFeita>({ tipo: "vender", venda: validada.dados })) as RespostaVenda;
    enviando = false;
    if (r.ok) {
      resetarFormularioVenda();
      telaFeita(r.dados);
      return;
    }
    if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
    atualizarResumo();
    erroEl.textContent = r.erro; // com "incerto", a chave fica: tentar de novo não duplica
  });

  // ---- depois da venda
  function telaFeita(v: VendaFeita) {
    const recibo = `${BASE_LOJA}/r/${v.reciboToken}`;
    el.replaceChildren(
      h("div", { class: "topo-secao" }, h("div", { class: "cabeca-secao" }, h("h1", { class: "titulo-editor" }, "Vender"))),
      grupo(
        null,
        h(
          "div",
          { class: "feita" },
          h("strong", {}, v.criada ? "Venda registrada" : "Venda já registrada"),
          h("span", { class: "total" }, formatarPreco(v.total)),
          v.criada ? h("span", { class: "detalhe" }, "Estoque e caixa atualizados.") : h("span", { class: "detalhe" }, "Ela já tinha entrado. Nada foi duplicado."),
        ),
      ),
      h(
        "div",
        { class: "grupo" },
        h(
          "button",
          {
            class: "btn btn-principal",
            type: "button",
            on: {
              click: async (ev) => {
                const botao = ev.currentTarget as HTMLButtonElement;
                if (botao.disabled) return;
                botao.disabled = true;
                await inserirNaConversa(`Recibo da sua compra: ${recibo}`, aoPerderSessao);
                botao.disabled = false;
              },
            },
          },
          "Inserir link do recibo",
        ),
        h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/vendas/${encodeURIComponent(v.vendaId)}`, target: "_blank", rel: "noopener" }, "Abrir no Marcon"),
      ),
      h("div", {}, h("button", { class: "texto-marca", type: "button", on: { click: () => montar() } }, "Nova venda")),
    );
  }

  async function carregar() {
    const r = await pedir<DadosDaVenda>({ tipo: "dadosVenda" });
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      avisar(r.erro, true);
      return;
    }
    const primeira = dados === null;
    dados = r.dados;
    const pix = dados.formas.find((f) => semAcento(f.nome).trim() === "pix");
    forma.popular(dados.formas, primeira || !formaEscolhida ? (pix ? { id: pix.id } : { sug: "Pix" }) : undefined);
    const noFacebook = (await pedir<string | null>({ tipo: "destino" }).then((d) => (d.ok ? d.dados : null))) === "facebook";
    const sugerido = canalPadrao(dados.canais, noFacebook ? "facebook" : "whatsapp");
    canal.popular(dados.canais, primeira || !canalEscolhido ? (sugerido ? { id: sugerido.id } : { sug: noFacebook ? "Facebook Marketplace" : "WhatsApp" }) : undefined);
    desenharSugestoes();
  }

  function montar() {
    erroEl.textContent = "";
    const tipoSeg = segmentado<TipoPagamento>(
      "Tipo de pagamento",
      [
        { valor: "a_vista", rotulo: "À vista" },
        { valor: "a_prazo", rotulo: "A prazo" },
      ],
      tipoPagamento,
      (v) => {
        tipoPagamento = v;
        blocoPrazo.hidden = v !== "a_prazo";
        atualizarRodapeCliente();
        atualizarResumo();
      },
    );
    blocoPrazo.hidden = tipoPagamento !== "a_prazo";
    grupoCliente.replaceChildren(h("h2", { class: "grupo-titulo" }, "Cliente"), h("div", { class: "cartao" }, campoCliente, sugestoes), clienteRodape);
    grupoPagamento.replaceChildren(
      h("h2", { class: "grupo-titulo" }, "Pagamento"),
      tipoSeg,
      blocoPrazo,
      h("div", { class: "cartao" }, forma.linha, canal.linha),
      linhaMais,
      extrasEl,
    );

    el.replaceChildren(
      h("div", { class: "topo-secao" }, h("div", { class: "cabeca-secao" }, h("h1", { class: "titulo-editor" }, "Vender"))),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Produtos"), h("div", { class: "busca" }, iconeLupa(), campoBusca), listaProdutosEl),
      itensEl,
      grupoCliente,
      grupoPagamento,
      resumoGrupoEl,
      rodapeEl,
    );
    desenharItens();
    desenharProdutos();
    carregando = carregar().finally(() => (carregando = null));
    if (catalogo.length === 0) void carregarCatalogo(0);
  }

  return {
    el,
    abrir: () => {
      if (carrinho.length === 0 && !dataEditada) {
        const hoje = hojeBrasilISO();
        dataInput.max = hoje;
        dataInput.value = hoje;
        if (!vencimentoEditado) vencimentoInput.value = somarMeses(hoje, 1);
      }
      if (!el.firstChild) montar();
      else if (!carregando && !enviando && el.contains(campoBusca)) {
        carregando = carregar().finally(() => (carregando = null));
        if (catalogo.length === 0) void carregarCatalogo(0);
      }
      if (el.contains(campoBusca)) campoBusca.focus();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Mídia: biblioteca da conta (criada no app).

function miniaturaMidia(m: MidiaPainel) {
  if (m.miniatura) return h("img", { class: "capa", src: m.miniatura, alt: "", loading: "lazy" });
  return iconeDoItem(m.tipo);
}

// trocar de aba (WhatsApp ou Facebook) acerta o rótulo dos botões de áudio
let olhadoEm = 0;
const olharDestino = () => {
  if (Date.now() - olhadoEm < 400) return;
  olhadoEm = Date.now();
  void atualizarDestino();
};
window.addEventListener("focus", olharDestino);
// só quando o mouse entra no painel, não em cada elemento
document.documentElement.addEventListener("mouseenter", olharDestino);
chrome.tabs?.onActivated?.addListener(olharDestino);
chrome.tabs?.onUpdated?.addListener((_id, mudou) => {
  if (mudou.status === "complete") olharDestino();
});
olharDestino();

// voltar ao painel (ou à aba do WhatsApp, no painel embutido) traz a lista nova do app
let recarregarRespostas: (() => void) | null = null;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") recarregarRespostas?.();
});

function telaPrincipal(sessao: Sessao) {
  vendaDaConta(sessao.email);
  const campo = h("input", {
    type: "search",
    placeholder: "Nome, SKU ou marca",
    "aria-label": "Buscar produto",
    autocomplete: "off",
  });
  const lupa = iconeLupa();

  const resultados = h("div", { class: "grupo" });
  const avisoEl = criarAviso();

  let ultimo = 0;
  let timer: number | undefined;

  // Busca vazia: os produtos da conta em ordem de nome, 30 por vez, com Mostrar mais
  let lista: ProdutoBusca[] = [];
  async function listar(pagina: number, n = ++ultimo) {
    if (pagina === 0 && lista.length === 0) resultados.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
    const r = await pedir<{ produtos: ProdutoBusca[]; temMais: boolean }>({ tipo: "listarProdutos", pagina });
    if (n !== ultimo) return;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return telaEntrar(r.erro);
      // erro no Mostrar mais: a lista que já está na tela fica, e o botão volta
      if (pagina > 0) {
        const mais = [...resultados.querySelectorAll("button")].find((b) => b.textContent === "Carregando...");
        if (mais) {
          mais.disabled = false;
          mais.textContent = "Mostrar mais";
        }
        return avisar(r.erro, true);
      }
      resultados.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    lista = pagina === 0 ? r.dados.produtos : [...lista, ...r.dados.produtos];
    if (lista.length === 0) {
      resultados.replaceChildren(
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nenhum produto ainda"),
            "Cadastre no Marcon e eles aparecem aqui.",
            h("div", { style: "padding-top:12px" }, h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/produtos/novo`, target: "_blank", rel: "noopener" }, "Cadastrar produto")),
          ),
        ),
      );
      return;
    }
    const mais = r.dados.temMais ? h("button", { class: "btn btn-secundario", type: "button" }, "Mostrar mais") : null;
    mais?.addEventListener("click", () => {
      mais.disabled = true;
      mais.textContent = "Carregando...";
      listar(pagina + 1);
    });
    resultados.replaceChildren(
      h("h2", { class: "grupo-titulo" }, lista.length === 1 ? "1 produto" : r.dados.temMais ? `Primeiros ${lista.length} produtos` : `${lista.length} produtos`),
      h("div", { class: "cartao" }, ...lista.map(itemProduto)),
      ...(mais ? [mais] : []),
    );
  }

  async function buscar() {
    const termo = campo.value.trim();
    const n = ++ultimo;
    if (termo.length < 2) return listar(0, n);
    const r = await pedir<ProdutoBusca[]>({ tipo: "buscar", termo });
    if (n !== ultimo) return; // chegou resposta de uma busca antiga
    if (!r.ok) {
      if (r.erro.includes("sessão")) return telaEntrar(r.erro);
      resultados.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    if (r.dados.length === 0) {
      resultados.replaceChildren(
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra, o SKU ou o código de barras.")),
      );
      return;
    }
    const titulo = r.dados.length === 1 ? "1 produto" : `${r.dados.length} produtos`;
    resultados.replaceChildren(
      h("h2", { class: "grupo-titulo" }, titulo),
      h("div", { class: "cartao" }, ...r.dados.map(itemProduto)),
    );
  }
  campo.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(buscar, 250);
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      buscar();
    }
  });

  async function sair() {
    itens.parar();
    await pedir({ tipo: "sair" });
    limparVenda();
    contaDaVenda = null;
    telaEntrar();
  }

  const produtos = h(
    "div",
    { class: "secao" },
    h("div", { class: "topo-secao" }, h("div", { class: "cabeca-secao" }, h("div", { class: "cabeca-secao-titulo" }, h("h1", { class: "titulo-editor" }, "Produtos"), seloAmbiente())), h("div", { class: "busca" }, lupa, campo)),
    resultados,
  );
  const sairDaSessao = (erro: string) => {
    itens.parar();
    telaEntrar(erro);
  };
  perderSessao = sairDaSessao;
  const itens = secaoItens(sairDaSessao);
  itens.el.hidden = true;
  const vender = secaoVender(sairDaSessao);
  vender.el.hidden = true;
  const fluxos = secaoFluxos(sairDaSessao);
  fluxos.el.hidden = true;

  // Faixa de ícones à direita (52 px): Produtos, Itens, Vender, Fluxos, Conta e Recolher
  type Aba = "produtos" | "itens" | "vender" | "fluxos";
  let abaAtual: Aba = "produtos";
  let recolhido = false;
  let ajustesAbertos: HTMLElement | null = null;
  let scrollAjustes = 0;

  // Recolhido: a faixa é fixa (top 0, bottom 0), então scrollHeight devolveria a janela inteira.
  // Mede o conteúdo: abas + pé + vão entre os grupos (8) + padding da faixa (16).
  function setRecolhido(novo: boolean): Promise<unknown> {
    if (!embutido) return Promise.resolve();
    recolhido = novo;
    document.body.classList.toggle("recolhido", novo);
    recolherBtn.title = novo ? "Abrir" : "Recolher";
    recolherBtn.setAttribute("aria-label", novo ? "Abrir" : "Recolher");
    const altura = novo ? Math.ceil(trilhoAbas.offsetHeight + trilhoPe.offsetHeight + 8 + 16) : undefined;
    return pedir({ tipo: "recolherPainel", recolhido: novo, altura });
  }

  // Abre o painel e só então mostra o menu da conta: antes de o quadro crescer, o menu ficaria cortado pelos 52 px.
  async function abrirDoRecolhido() {
    document.body.classList.add("abrindo-menu");
    try {
      await setRecolhido(false);
      if (window.innerWidth < 200) {
        await new Promise<void>((resolve) => {
          const fim = () => {
            window.removeEventListener("resize", fim);
            clearTimeout(limite);
            resolve();
          };
          const limite = setTimeout(fim, 400);
          window.addEventListener("resize", fim);
        });
      }
    } finally {
      document.body.classList.remove("abrindo-menu");
    }
  }

  function fecharAjustes(restaurarScroll = false) {
    if (!ajustesAbertos) return;
    ajustesAbertos.remove();
    ajustesAbertos = null;
    if (restaurarScroll) window.scrollTo(0, scrollAjustes);
  }

  const botaoAba = (rotulo: string, nomeIcone: NomeIcone, aba: Aba) =>
    h(
      "button",
      {
        class: "trilho-btn",
        type: "button",
        role: "tab",
        "aria-selected": "false",
        "aria-label": rotulo,
        title: rotulo,
        on: {
          click: () => {
            if (ajustesAbertos) {
              fecharAjustes(false);
              if (embutido && recolhido) void setRecolhido(false);
              mostrar(aba);
              return;
            }
            if (embutido && !recolhido && abaAtual === aba) {
              setRecolhido(true);
              return;
            }
            if (embutido && recolhido) setRecolhido(false);
            else if (!embutido && abaAtual === aba) return;
            mostrar(aba);
          },
        },
      },
      icone(nomeIcone, 20),
      h("span", { class: "trilho-rotulo" }, rotulo),
    );

  const abas: Record<Aba, HTMLButtonElement> = {
    produtos: botaoAba("Produtos", "caixa", "produtos"),
    itens: botaoAba("Itens", "lista", "itens"),
    vender: botaoAba("Vender", "carrinho", "vender"),
    fluxos: botaoAba("Fluxos", "fluxo", "fluxos"),
  };
  const listaAbas = [abas.produtos, abas.itens, abas.vender, abas.fluxos];
  const trilhoAbas = h("div", { class: "trilho-abas", role: "tablist", "aria-orientation": "vertical", "aria-label": "Seções" }, ...listaAbas);
  trilhoAbas.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const i = listaAbas.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const prox = listaAbas[(i + (e.key === "ArrowDown" ? 1 : -1) + listaAbas.length) % listaAbas.length];
    prox.focus();
  });

  function mostrar(aba: Aba) {
    abaAtual = aba;
    produtos.hidden = aba !== "produtos";
    itens.el.hidden = aba !== "itens";
    vender.el.hidden = aba !== "vender";
    fluxos.el.hidden = aba !== "fluxos";
    if (aba === "fluxos") fluxos.abrir();
    else fluxos.fechar();
    for (const [nome, botao] of Object.entries(abas)) botao.setAttribute("aria-selected", String(nome === aba));
    chrome.storage?.local?.set({ marcon_aba: aba }).catch(() => {});
    if (aba === "itens") {
      if (!itens.carregou()) itens.carregar();
      itens.focar();
    } else if (aba === "vender") vender.abrir();
    else campo.focus();
  }

  recarregarRespostas = () => {
    if (itens.carregou() && document.body.contains(itens.el)) itens.carregar();
  };

  function abrirAjustes() {
    if (ajustesAbertos) return;
    scrollAjustes = window.scrollY;
    produtos.hidden = true;
    itens.el.hidden = true;
    vender.el.hidden = true;
    fluxos.el.hidden = true;
    fluxos.fechar();
    for (const botao of Object.values(abas)) botao.setAttribute("aria-selected", "false");
    ajustesAbertos = telaAjustes(() => {
      fecharAjustes(true);
      mostrar(abaAtual);
    });
    avisoEl.before(ajustesAbertos);
    window.scrollTo(0, 0);
  }

  const recolherBtn = h(
    "button",
    {
      class: "trilho-btn recolher",
      type: "button",
      "aria-label": "Recolher",
      title: "Recolher",
      on: {
        click: () => {
          void setRecolhido(!recolhido);
        },
      },
    },
    icone("voltar", 20),
  );

  const conta = contaNaFaixa(sessao.email, sair, abrirAjustes, () => {
    if (embutido && recolhido) void abrirDoRecolhido();
  });
  const trilhoPe = h("div", { class: "trilho-pe" }, conta.botao, recolherBtn);
  const trilho = h("nav", { class: "trilho-nav", "aria-label": "Navegação" }, trilhoAbas, trilhoPe);

  document.body.classList.add("com-trilho");
  app.replaceChildren(
    trilho,
    conta.menu,
    produtos,
    itens.el,
    vender.el,
    fluxos.el,
    avisoEl,
  );
  const abaInicial = (salva: unknown): Aba =>
    salva === "itens" || salva === "respostas" || salva === "midia" ? "itens" : salva === "vender" ? "vender" : salva === "fluxos" ? "fluxos" : "produtos";
  mostrar("produtos");
  chrome.storage?.local
    ?.get("marcon_aba")
    .then((d) => {
      const salva = abaInicial(d?.marcon_aba);
      if (salva !== "produtos") mostrar(salva);
    })
    .catch(() => {});
  buscar(); // busca vazia: já abre com a lista de produtos

  // nome do negócio, do dono e o plano chegam depois; o painel já está usável
  pedir<DadosConta>({ tipo: "conta" }).then((r) => {
    if (!document.body.contains(trilho)) return;
    conta.mostrar(r.ok ? r.dados : null);
  });
}

// ---------------------------------------------------------------------------------------------
// Ajustes deste navegador: perguntar antes do áudio de voz, a barra de favoritos e o tema

function telaAjustes(aoVoltar: () => void) {
  const corpo = h("div", { class: "ajustes-tela" }, cabecalhoEditor("Voltar", "Ajustes", aoVoltar));
  lerAjustes().then((a) => {
    const perguntar = interruptor(
      "Perguntar antes de enviar áudio",
      a.perguntarAudio,
      (v) => gravarAjustes({ perguntarAudio: v }),
      "Mostra a conversa antes de mandar a voz.",
    );
    const barra = interruptor("Barra de favoritos no WhatsApp", a.barra, (v) => gravarAjustes({ barra: v }));
    const seqBarra = interruptor("Sequências na barra", a.barraSequencias, (v) => gravarAjustes({ barraSequencias: v }), undefined, true);
    const fluxosBarra = interruptor("Fluxos na barra", a.barraFluxos, (v) => gravarAjustes({ barraFluxos: v }), undefined, true);
    seqBarra.hidden = !a.barra;
    fluxosBarra.hidden = !a.barra;
    barra.querySelector("input")?.addEventListener("change", (e) => {
      seqBarra.hidden = fluxosBarra.hidden = !(e.target as HTMLInputElement).checked;
    });
    corpo.append(
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Áudio de voz"), h("div", { class: "cartao" }, perguntar)),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Barra de favoritos"), h("div", { class: "cartao" }, barra, seqBarra, fluxosBarra)),
    );
  });
  return corpo;
}

// ---------------------------------------------------------------------------------------------

async function iniciar() {
  app.replaceChildren(topo(), h("p", { class: "vazio" }, "Carregando..."));
  const r = await pedir<Sessao | null>({ tipo: "sessao" });
  if (r.ok && r.dados) telaPrincipal(r.dados);
  else telaEntrar();
}

// Login pelo Google numa aba (plano B): quando a sessão chega, o painel aberto se atualiza.
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area !== "local") return;
  if (Object.keys(mudou).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))) {
    if (!document.querySelector(".busca")) iniciar();
  }
});

iniciar();
