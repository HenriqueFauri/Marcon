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
  filtrarClientes,
  lerPreco,
  MAX_QUANTIDADE,
  semAcento,
  soDigitos,
  totalDaVenda,
  type ClienteBusca,
  type DadosDaVenda,
  type ItemVendaRapida,
  type Opcao,
  type RespostaVenda,
  type VendaFeita,
  type VendaRapida,
} from "./venda.ts";
import { paraBase64 } from "./base64.ts";
import { ACEITA, FORMATOS, ROTULO_TIPO, conferirArquivo, detalheDaMidia, formatarDuracao, LIMITE_GRAVACAO_SEG, formatoDeGravacao, rotuloDaMidia } from "./midias.ts";
import type { FotoProduto, MidiaPainel } from "./midias-db.ts";
import type { DadosConta } from "./conta-db.ts";
import { icone, type NomeIcone } from "./icones.ts";
import { avisar, botaoTexto, cabecaDoGrupo, cabecalhoEditor, comBotao, criarAviso, grupo, h, pilhaDeTelas } from "./ui.ts";
import { secaoFluxos } from "./painel-fluxos.ts";
import { editorMidia, editorNovaSequencia, editorPasso, editorResposta, editorSequencia, type Contexto } from "./editores.ts";
import { comprimirImagem } from "../../src/lib/imagem.ts";
import { FILTROS_ITEM, filtrarItens, juntarItens, type FiltroItem, type TipoItem } from "../../src/lib/itens-whatsapp.ts";
import { SEM_TEXTO, anexarComBotao, atualizarDestino, baixarArquivo, bytesDaMidia, copiar, enviarAudioDeVoz, inserirNaConversa, marcarBotaoDeAudio, pedirAnexo, rotuloAudio } from "./acoes.ts";
import { aplicarTema, avisarMudanca, gravarAjustes, lerAjustes, temaAtual, temaGuardado } from "./ajustes.ts";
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

// A conta num lugar só: o topo (quadrado com a inicial, nome do negócio e nome do dono; o e-mail só
// quando a conta não tem nome) abre um menu com o e-mail, Seu plano, Gerenciar (a área WhatsApp do
// app, no ambiente desta extensão), Ajustes e Sair. O e-mail aparece uma vez só: no topo ou no menu.
function contaNoTopo(email: string, aoSair: () => Promise<void>, aoAjustes: () => void) {
  const inicial = h("div", { class: "marca-inicial", "aria-hidden": "true" }, "M");
  const negocio = h("p", { class: "marca-negocio" }, "Marcon");
  const dono = h("p", { class: "marca-dono" }, email);
  const botao = h(
    "button",
    { class: "conta-botao", type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": "Conta" },
    inicial,
    h("div", { class: "marca-textos" }, negocio, dono),
    icone("abaixo", 16),
  );

  const emailNoMenu = h("p", { class: "menu-email", hidden: "" }, email);
  const selo = h("span", { class: "selo-plano" }, "...");
  const plano = h("a", { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/assinatura`, target: "_blank", rel: "noopener" }, h("span", {}, "Seu plano"), selo);
  const gerenciar = h(
    "a",
    { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" },
    h("span", { class: "com-icone" }, icone("externo"), "Gerenciar"),
    h("span", { class: "detalhe" }, "No Marcon"),
  );
  gerenciar.addEventListener("click", () => fechar());
  const ajustes = h("button", { class: "menu-linha", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("ajustes"), "Ajustes"));
  ajustes.addEventListener("click", () => {
    fechar();
    aoAjustes();
  });
  const sair = h("button", { class: "menu-linha sair", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("sair"), "Sair"));
  sair.addEventListener("click", async () => {
    sair.disabled = true;
    fechar();
    await aoSair();
  });
  const menu = h("div", { class: "menu-conta", role: "menu", "aria-label": "Conta", hidden: "" }, emailNoMenu, plano, gerenciar, ajustes, sair);

  function fechar() {
    menu.hidden = true;
    botao.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", fora);
    document.removeEventListener("keydown", tecla);
  }
  const fora = (e: Event) => !el.contains(e.target as Node) && fechar();
  const tecla = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    fechar();
    botao.focus();
  };
  botao.addEventListener("click", () => {
    if (!menu.hidden) return fechar();
    menu.hidden = false;
    botao.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
  });

  const el = h("header", { class: "topo com-menu" }, botao, seloAmbiente(), botaoFechar(), menu);
  return {
    el,
    mostrar(conta: DadosConta | null) {
      if (!conta) {
        plano.remove();
        return;
      }
      negocio.textContent = conta.nomeNegocio;
      inicial.textContent = conta.nomeNegocio.trim().charAt(0).toUpperCase() || "G";
      // mesmos fallbacks do app: sem nome, o nome do dono é o e-mail; aí o e-mail fica só no topo
      const temNome = Boolean(conta.nome) && conta.nome !== conta.email;
      dono.textContent = temNome ? conta.nome : conta.email || email;
      emailNoMenu.hidden = !temNome;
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
  const email = h("input", { class: "campo", type: "email", placeholder: "E-mail", autocomplete: "username", "aria-label": "E-mail" });
  const senha = h("input", { class: "campo", type: "password", placeholder: "Senha", autocomplete: "current-password", "aria-label": "Senha" });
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
            erro.textContent = "Preencha e-mail e senha.";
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

function acoes(p: ProdutoBusca, variacaoId?: string) {
  const alvo = variacaoId ? `${p.nome} ${p.variacoes.find((v) => v.id === variacaoId)?.nome ?? ""}`.trim() : p.nome;
  return inserirCopiar(() => formatarMensagem(p, variacaoId), alvo);
}

// Inserir (coloca na caixa do WhatsApp, sem enviar) e Copiar (plano B)
function inserirCopiar(texto: () => string, alvo: string) {
  const inserir = h("button", { class: "btn-pequeno destaque", type: "button", "aria-label": `Inserir ${alvo}` }, "Inserir");
  inserir.addEventListener("click", async () => {
    inserir.disabled = true;
    await inserirNaConversa(texto(), perderSessao);
    inserir.disabled = false;
  });
  const copiarB = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Copiar ${alvo}` }, "Copiar");
  copiarB.addEventListener("click", async () => {
    if (!texto().trim()) return avisar(SEM_TEXTO, true);
    avisar((await copiar(texto())) ? "Texto copiado." : "Não deu para copiar.", false);
  });
  return h("div", { class: "acoes" }, inserir, copiarB);
}

// Foto do produto direto do estoque: Anexar foto manda a capa; Fotos abre as outras para escolher.
let perderSessao: (erro: string) => void = () => {};

function fotosDoItem(p: Pick<ProdutoBusca, "id" | "nome" | "capaPath" | "totalFotos">) {
  if (!p.capaPath) return null;
  const total = p.totalFotos ?? 1;
  const grade = h("div", { class: "fotos", hidden: "" });
  let carregou = false;

  const anexarCapa = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Anexar foto de ${p.nome}` }, "Anexar foto");
  anexarCapa.addEventListener("click", () => anexarComBotao({ tipo: "anexarFoto", path: p.capaPath!, nome: p.nome }, anexarCapa, perderSessao));

  const escolher =
    total > 1
      ? h("button", { class: "btn-pequeno neutro", type: "button", "aria-expanded": "false", "aria-label": `Escolher entre ${total} fotos de ${p.nome}` }, `Fotos (${total})`)
      : null;
  escolher?.addEventListener("click", async () => {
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
  });

  return h("div", { class: "bloco-fotos" }, h("div", { class: "acoes" }, anexarCapa, escolher), grade);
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

  const variacoes =
    p.variacoes.length > 0
      ? h(
          "div",
          { class: "variacoes" },
          ...p.variacoes.map((v) =>
            h(
              "div",
              { class: "variacao" },
              h(
                "div",
                { class: "info" },
                h("span", { class: "nome" }, v.nome),
                h("span", { class: "detalhe" }, `${formatarPreco(v.preco)} · `, rotuloEstoque(v.estoque)),
              ),
              acoes(p, v.id),
            ),
          ),
        )
      : null;

  return h(
    "div",
    { class: "produto" },
    capa(p),
    h(
      "div",
      { class: "info" },
      h("span", { class: "nome" }, p.nome),
      marcaSku ? h("span", { class: "detalhe" }, marcaSku) : null,
      h("span", { class: "preco" }, preco),
      h("span", { class: "detalhe" }, rotuloEstoque(total), ` · ${vitrine}`),
      acoes(p),
      fotosDoItem(p),
      variacoes,
    ),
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

function blocoSequencias(aoPerderSessao: (erro: string) => void) {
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
      corpo = [h("div", { class: "vazio" }, h("strong", {}, "Fim da sequência"), "Tudo já foi para a caixa ou para a prévia."), h("div", { class: "acoes-seq" }, recomecar), h("div", { class: "acoes" }, voltarB, fechar)];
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
    const rodape = r.pulados > 0
      ? `${r.pulados === 1 ? "1 passo vazio ficou de fora" : `${r.pulados} passos vazios ficaram de fora`}. Cada clique põe um passo na conversa. Quem envia é você.`
      : "Cada clique põe um passo na conversa. Quem envia é você.";
    el.hidden = false;
    el.replaceChildren(
      h("h2", { class: "grupo-titulo" }, `${r.titulo} · ${rotuloProgresso(r, pos)}`),
      h("div", { class: "cartao tocador", role: "group", "aria-label": `Sequência ${r.titulo}` }, ...corpo),
      h("p", { class: "grupo-rodape" }, rodape),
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

  const atualizar = h("button", { class: "btn-pequeno neutro", type: "button", on: { click: () => carregar(true) } }, "Atualizar");

  // ---- filtros por tipo (duas fileiras de três, para nenhum rótulo cortar em 380 px) e Só favoritos
  const botoesFiltro = FILTROS_ITEM.map((f) => {
    const b = h("button", { type: "button", "aria-pressed": String(f.valor === filtro) }, f.rotulo);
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
    undefined,
    true,
  );

  // ---- editores (abrem no lugar da lista; Voltar traz a lista de volta, com a busca como estava)
  const ctx: Contexto = {
    mudou: async () => {
      await carregar();
      avisarMudanca();
    },
    aoPerderSessao: (erro) => {
      pilha.fecharTodas();
      aoPerderSessao(erro);
    },
  };
  const voltar = () => pilha.fechar();

  function abrirResposta(r: RespostaPronta | null) {
    if (!conta) return;
    pilha.abrir(editorResposta(conta, r, { ...ctx, voltar }));
  }
  // novo: se a lista ainda não trouxe a sequência recém-criada (recarga falhou), abre com o que se sabe
  function telaSequencia(id: string, novo?: Sequencia): HTMLElement | null {
    const seq = conta?.sequencias?.find((s) => s.id === id) ?? novo;
    if (!conta || !seq) return null;
    return editorSequencia(conta, seq, {
      ...ctx,
      voltar,
      abrirPasso: (passo, numero) => {
        if (!conta) return;
        pilha.abrir(
          editorPasso(conta, seq, passo, numero, {
            ...ctx,
            // volta para a sequência já com a lista de passos nova
            voltar: () => {
              pilha.fechar();
              const nova = telaSequencia(id, seq);
              if (nova) pilha.trocar(nova);
              else pilha.fechar();
            },
          }),
        );
      },
    });
  }
  function abrirSequencia(id: string, trocar = false, novo?: Sequencia) {
    const tela = telaSequencia(id, novo);
    if (!tela) return avisar("Sequência não encontrada. Atualize a lista.", true);
    if (trocar) pilha.trocar(tela);
    else pilha.abrir(tela);
  }
  function abrirMidia(m: MidiaPainel) {
    pilha.abrir(editorMidia(m, miniaturaMidia(m), { ...ctx, voltar }));
  }
  const sequencias = blocoSequencias(aoPerderSessao);

  // ---- Adicionar: mensagem, arquivo do computador (as mesmas regras do app), gravar áudio, sequência
  const entrada = h("input", { type: "file", accept: ACEITA, hidden: "", "aria-label": "Escolher arquivo" });
  const grav = gravador(() => {
    gravacao.hidden = true;
    ctx.mudou();
  }, aoPerderSessao);
  const fecharGravacao = botaoTexto("Fechar", () => {
    grav.cancelar();
    gravacao.hidden = true;
  });
  const gravacao = h("section", { class: "grupo", hidden: "" }, cabecaDoGrupo("Gravar áudio", fecharGravacao), h("div", { class: "cartao" }, grav.el));
  const botaoAdicionar = h("button", { class: "btn-pequeno destaque", type: "button", "aria-expanded": "false", "aria-haspopup": "true" }, icone("mais", 14), "Adicionar");
  const fecharMenu = () => {
    menuAdicionar.hidden = true;
    botaoAdicionar.setAttribute("aria-expanded", "false");
  };
  const linhaMenu = (rotulo: string, nome: NomeIcone, fazer: () => void): HTMLButtonElement =>
    h("button", { class: "linha-nova", type: "button", on: { click: () => (fecharMenu(), fazer()) } }, icone(nome, 18), rotulo);
  const menuAdicionar: HTMLDivElement = h(
    "div",
    { class: "cartao menu-adicionar", hidden: "" },
    linhaMenu("Mensagem", "mensagem", () => abrirResposta(null)),
    linhaMenu("Arquivo do computador", "documento", () => entrada.click()),
    linhaMenu("Gravar áudio", "onda", () => {
      gravacao.hidden = false;
      gravacao.scrollIntoView({ block: "nearest" });
    }),
    linhaMenu("Sequência", "lista", () =>
      pilha.abrir(editorNovaSequencia({ ...ctx, voltar, criada: (id, titulo) => abrirSequencia(id, true, { id, titulo, ordem: 0 }) })),
    ),
  );
  botaoAdicionar.addEventListener("click", () => {
    menuAdicionar.hidden = !menuAdicionar.hidden;
    botaoAdicionar.setAttribute("aria-expanded", String(!menuAdicionar.hidden));
  });
  entrada.addEventListener("change", async () => {
    const original = entrada.files?.[0];
    entrada.value = "";
    if (!original) return;
    const imagem = ["image/jpeg", "image/png", "image/webp"].includes(original.type);
    const antes = conferirArquivo(original.name, original.type, original.size);
    // foto grande ainda pode ficar abaixo do limite depois de reduzida: só recusa o resto
    if (!antes.ok && !imagem) return avisar(antes.erro, true);
    await comBotao(botaoAdicionar, "Enviando...", async () => {
      const arquivo = imagem ? await comprimirImagem(original) : original;
      const final = conferirArquivo(arquivo.name, arquivo.type, arquivo.size);
      if (!final.ok) return avisar(final.erro, true);
      const tipo = FORMATOS[final.ext].tipo;
      const duracao = tipo === "audio" || tipo === "video" ? await duracaoDoAudio(arquivo) : null;
      const r = await pedir<MidiaPainel>({ tipo: "subirMidia", base64: paraBase64(await arquivo.arrayBuffer()), nome: arquivo.name, mime: arquivo.type, duracao });
      if (!r.ok) {
        if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
        return avisar(r.erro, true);
      }
      avisar("Arquivo adicionado. Confira o nome.");
      await ctx.mudou();
      abrirMidia(midias?.find((x) => x.id === r.dados.id) ?? { ...r.dados, miniatura: null });
    });
  });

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

  // ---- coração: muda na hora e volta se o banco recusar; a barra do WhatsApp recarrega
  function coracao(qual: "mensagem" | "midia" | "sequencia", alvo: { id: string; titulo: string; favorito?: boolean }) {
    const b = h("button", { class: "coracao", type: "button" }, icone("coracao", 20));
    const pintar = () => {
      b.setAttribute("aria-pressed", String(!!alvo.favorito));
      b.setAttribute("aria-label", alvo.favorito ? `Tirar ${alvo.titulo} dos favoritos` : `Pôr ${alvo.titulo} nos favoritos`);
      // sequência não vai para a barra (avança aqui no painel): o favorito dela vale para Só favoritos
      b.title =
        qual === "sequencia"
          ? alvo.favorito
            ? "Favorito: aparece em Só favoritos"
            : "Pôr nos favoritos (Só favoritos)"
          : alvo.favorito
            ? "Favorito: está na barra do WhatsApp"
            : "Pôr na barra de favoritos";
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
    const editar = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Editar ${r.titulo}` }, icone("lapis", 14), "Editar");
    editar.addEventListener("click", () => abrirResposta(r));
    const botoes = inserirCopiar(texto, r.titulo);
    botoes.append(editar);
    return h(
      "div",
      { class: "item" },
      iconeDoItem("mensagem"),
      h(
        "div",
        { class: "info" },
        h("span", { class: "nome" }, r.titulo, r.atalho ? h("span", { class: "atalho" }, ` /${r.atalho}`) : null),
        h("span", { class: "previa" }, texto() || "Nada"),
        botoes,
        ...(conta?.midias ?? [])
          .filter((m) => m.resposta_id === r.id)
          .map((m) => {
            const voz = m.tipo === "audio";
            const rotulo = voz ? rotuloAudio() : "Anexar";
            const b = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `${voz ? "Áudio:" : "Anexar"} ${m.titulo}` }, rotulo);
            if (voz) marcarBotaoDeAudio(b);
            b.addEventListener("click", () =>
              voz ? enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), b, aoPerderSessao) : anexarComBotao({ tipo: "anexarMidia", id: m.id }, b, aoPerderSessao),
            );
            return h("div", { class: "anexo-ligado" }, h("span", { class: "detalhe" }, `${ROTULO_TIPO[m.tipo]}: ${m.titulo}`), b);
          }),
      ),
      coracao("mensagem", r),
    );
  }

  function linhaArquivo(m: MidiaPainel) {
    const voz = m.tipo === "audio";
    const rotulo = voz ? rotuloAudio() : "Anexar";
    const acao = h("button", { class: "btn-pequeno destaque", type: "button", "aria-label": `${voz ? "Áudio:" : "Anexar"} ${m.titulo}` }, rotulo);
    if (voz) marcarBotaoDeAudio(acao);
    acao.addEventListener("click", () =>
      voz ? enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), acao, aoPerderSessao) : anexarComBotao({ tipo: "anexarMidia", id: m.id }, acao, aoPerderSessao),
    );
    const ouvirBotao = voz ? h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Ouvir ${m.titulo}` }, "Ouvir") : null;
    ouvirBotao?.addEventListener("click", () => ouvir(m, ouvirBotao));
    const editar = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Editar ${m.titulo}` }, icone("lapis", 14), "Editar");
    editar.addEventListener("click", () => abrirMidia(m));
    return h(
      "div",
      { class: "item" },
      miniaturaMidia(m),
      h("div", { class: "info" }, h("span", { class: "nome" }, m.titulo), h("span", { class: "detalhe" }, detalheDaMidia(m)), h("div", { class: "acoes" }, acao, ouvirBotao, editar)),
      coracao("midia", m),
    );
  }

  function linhaSequencia(s: Sequencia) {
    const n = sequencias.passosDe(s.id);
    const comecar = h("button", { class: "btn-pequeno destaque", type: "button", "aria-label": `Começar ${s.titulo}` }, "Começar");
    if (n === 0) comecar.disabled = true;
    comecar.addEventListener("click", () => {
      sequencias.comecar(s.id);
      window.scrollTo(0, 0);
    });
    const editar = h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Editar ${s.titulo}` }, icone("lapis", 14), "Editar");
    editar.addEventListener("click", () => abrirSequencia(s.id));
    return h(
      "div",
      { class: "item" },
      iconeDoItem("sequencia"),
      h("div", { class: "info" }, h("span", { class: "nome" }, s.titulo), h("span", { class: "detalhe" }, n === 0 ? "Sem passos" : n === 1 ? "1 passo" : `${n} passos`), h("div", { class: "acoes" }, comecar, editar)),
      coracao("sequencia", s),
    );
  }

  function desenhar() {
    if (!conta || !midias) return;
    const respostas = conta.respostas;
    const seqs = conta.sequencias ?? [];
    const itens = juntarItens(respostas, midias, seqs);
    if (itens.length === 0) {
      lista.replaceChildren(
        h("h2", { class: "grupo-titulo" }, "Itens"),
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada salvo ainda"), "Mensagens, áudios, fotos, vídeos, documentos e sequências que você manda sempre. Toque em Adicionar.")),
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
      h("h2", { class: "grupo-titulo" }, achados.length === 1 ? "1 item" : `${achados.length} itens`),
      h("div", { class: "cartao" }, ...linhas),
      h("p", { class: "grupo-rodape" }, "Inserir põe o texto na caixa; Anexar abre a prévia na conversa. No WhatsApp o áudio vai como voz; no Facebook ele é anexado. Quem envia é você."),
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
  const principal = h(
    "div",
    { class: "secao" },
    h("div", { class: "linha-busca" }, h("div", { class: "busca" }, iconeLupa(), campo), atualizar),
    h("div", { class: "grupo" }, filtros, h("div", { class: "linha-filtro" }, soFav, botaoAdicionar), menuAdicionar, entrada),
    gravacao,
    sequencias.el,
    lista,
  );
  const el = h("div", { class: "secao" }, principal);
  const pilha = pilhaDeTelas(principal);
  return {
    el,
    carregar,
    // com um editor aberto, a busca não rouba o foco
    focar: () => {
      if (!pilha.aberta()) campo.focus();
    },
    carregou: () => conta !== null && midias !== null,
    parar: () => {
      grav.cancelar();
      tocandoAudio?.audio.pause();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Vender: venda rápida à vista (produto, quantidade, preço, pagamento, canal, cliente opcional).
// Cada tentativa leva uma chave (uuid). Repetir a mesma venda (rede caiu, clique de novo) manda a
// mesma chave e o banco devolve a venda que já entrou em vez de criar outra. Mudou qualquer coisa
// na venda: chave nova. Prazo, parcelas, desconto e encomenda ficam no app.

interface ItemCarrinho {
  chave: string; // produto ou produto:variação
  produtoId: string;
  variacaoId: string | null;
  nome: string;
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
  return (Math.round(valor * 100) / 100).toFixed(2).replace(".", ",");
}

function secaoVender(aoPerderSessao: (erro: string) => void) {
  const el = h("div", { class: "secao" });
  let dados: DadosDaVenda | null = null;
  let carregando: Promise<void> | null = null;
  let enviando = false;

  // busca de produto (a mesma da aba Produtos)
  const campoBusca = h("input", { type: "search", placeholder: "Adicionar produto", "aria-label": "Buscar produto para vender", autocomplete: "off" });
  const achados = h("div", { class: "grupo" });
  const itensEl = h("section", { class: "grupo" });
  const forma = h("select", { class: "seletor", "aria-label": "Forma de pagamento" });
  const canal = h("select", { class: "seletor", "aria-label": "Canal" });
  let canalEscolhido = false;
  canal.addEventListener("change", () => (canalEscolhido = true));
  window.addEventListener("marcon-destino", (ev) => {
    const onde = (ev as CustomEvent<string | null>).detail;
    if (!dados || canalEscolhido || !onde || carrinho.length > 0) return;
    const sugerido = canalPadrao(dados.canais, onde === "facebook" ? "facebook" : "whatsapp");
    if (sugerido) canal.value = sugerido.id;
  });
  const campoCliente = h("input", { class: "campo", type: "text", placeholder: "Nome ou telefone", "aria-label": "Cliente", autocomplete: "off", maxlength: "120" });
  const sugestoes = h("div", {});
  const clienteRodape = h("p", { class: "grupo-rodape" }, "Opcional. Sem cadastro, o nome vai só nesta venda.");
  const totalEl = h("span", { class: "total" }, formatarPreco(0));
  const resumoEl = h("span", { class: "detalhe" }, "Nenhum item");
  const erroEl = h("p", { class: "erro-campo", role: "alert" });
  const confirmar = h("button", { class: "btn btn-principal", type: "button" }, "Confirmar venda");

  // ---- busca
  let ultimo = 0;
  let timer: number | undefined;
  async function buscar() {
    const termo = campoBusca.value.trim();
    const n = ++ultimo;
    if (termo.length < 2) return achados.replaceChildren();
    const r = await pedir<ProdutoBusca[]>({ tipo: "buscar", termo });
    if (n !== ultimo) return;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      return achados.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
    }
    if (r.dados.length === 0) {
      return achados.replaceChildren(h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra, o SKU ou o código de barras.")));
    }
    const linhas: Node[] = [];
    for (const p of r.dados) {
      if (p.variacoes.length === 0) linhas.push(linhaAchado(p.nome, p.preco, p.estoque, () => adicionar(p)));
      else for (const v of p.variacoes) linhas.push(linhaAchado(`${p.nome} (${v.nome})`, v.preco, v.estoque, () => adicionar(p, v.id)));
    }
    achados.replaceChildren(h("div", { class: "cartao" }, ...linhas));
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

  function linhaAchado(nome: string, preco: number, estoque: number, acao: () => void) {
    return h(
      "div",
      { class: "linha-item" },
      h("div", { class: "info" }, h("span", { class: "nome" }, nome), h("span", { class: "detalhe" }, `${formatarPreco(preco)} · `, rotuloEstoque(estoque))),
      h("button", { class: "btn-pequeno neutro", type: "button", "aria-label": `Adicionar ${nome}`, on: { click: acao } }, "Adicionar"),
    );
  }

  function adicionar(p: ProdutoBusca, variacaoId?: string) {
    const v = variacaoId ? p.variacoes.find((x) => x.id === variacaoId) : undefined;
    const chave = v ? `${p.id}:${v.id}` : p.id;
    const existente = carrinho.find((i) => i.chave === chave);
    if (existente) existente.quantidade += 1;
    else
      carrinho.push({
        chave,
        produtoId: p.id,
        variacaoId: v?.id ?? null,
        nome: v ? `${p.nome} (${v.nome})` : p.nome,
        estoque: v ? v.estoque : p.estoque,
        quantidade: 1,
        preco: precoNoCampo(v ? v.preco : p.preco),
      });
    campoBusca.value = "";
    achados.replaceChildren();
    desenharItens();
    avisar("Item adicionado.");
  }

  // ---- itens
  function desenharItens() {
    if (carrinho.length === 0) {
      itensEl.replaceChildren(
        h("h2", { class: "grupo-titulo" }, "Itens"),
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nenhum item"), "Busque o produto acima e toque em Adicionar.")),
      );
    } else {
      itensEl.replaceChildren(
        h("h2", { class: "grupo-titulo" }, carrinho.length === 1 ? "1 item" : `${carrinho.length} itens`),
        h("div", { class: "cartao" }, ...carrinho.map(linhaCarrinho)),
      );
    }
    atualizarResumo();
  }

  function linhaCarrinho(item: ItemCarrinho) {
    const qtd = h("input", { class: "qtd", type: "number", min: "1", step: "1", inputmode: "numeric", "aria-label": `Quantidade de ${item.nome}` });
    qtd.value = String(item.quantidade);
    const preco = h("input", { class: "preco-campo", type: "text", inputmode: "decimal", "aria-label": `Preço de ${item.nome}` });
    preco.value = item.preco;
    const aviso = h("span", { class: "detalhe" });
    const subtotal = h("span", { class: "subtotal" });

    function refletir() {
      const p = lerPreco(item.preco);
      subtotal.textContent = Number.isFinite(p) ? formatarPreco(totalDaVenda([{ quantidade: item.quantidade, preco_unitario: p }])) : "";
      preco.toggleAttribute("aria-invalid", !Number.isFinite(p));
      if (item.quantidade > item.estoque) {
        aviso.replaceChildren(h("span", { class: "estado-aviso" }, item.estoque <= 0 ? "Zerado" : `Só ${item.estoque} em estoque`));
      } else aviso.replaceChildren(rotuloEstoque(item.estoque));
      atualizarResumo();
    }
    const mudarQtd = (n: number) => {
      item.quantidade = Math.max(1, Math.min(MAX_QUANTIDADE, Math.trunc(n) || 1));
      qtd.value = String(item.quantidade);
      refletir();
    };
    qtd.addEventListener("change", () => mudarQtd(Number(qtd.value)));
    preco.addEventListener("input", () => {
      item.preco = preco.value;
      refletir();
    });
    preco.addEventListener("blur", () => {
      const p = lerPreco(item.preco);
      if (Number.isFinite(p)) preco.value = item.preco = precoNoCampo(p);
    });
    refletir();

    return h(
      "div",
      { class: "item-venda" },
      h("div", { class: "info" }, h("span", { class: "nome" }, item.nome), aviso),
      h(
        "div",
        { class: "controles" },
        h(
          "div",
          { class: "passo" },
          h("button", { type: "button", "aria-label": `Diminuir ${item.nome}`, on: { click: () => mudarQtd(item.quantidade - 1) } }, "−"),
          qtd,
          h("button", { type: "button", "aria-label": `Aumentar ${item.nome}`, on: { click: () => mudarQtd(item.quantidade + 1) } }, "+"),
        ),
        h("label", { class: "preco-rotulo" }, "R$", preco),
        subtotal,
      ),
      h(
        "button",
        {
          class: "texto-perigo pequeno",
          type: "button",
          "aria-label": `Tirar ${item.nome}`,
          on: {
            click: () => {
              carrinho.splice(carrinho.indexOf(item), 1);
              desenharItens();
            },
          },
        },
        "Tirar",
      ),
    );
  }

  // ---- cliente (opcional): cadastrado pelo nome ou telefone, ou só o nome livre
  campoCliente.value = clienteDaVenda.texto;
  campoCliente.addEventListener("input", () => {
    clienteDaVenda.escolhido = null;
    clienteDaVenda.texto = campoCliente.value;
    desenharSugestoes();
  });
  function desenharSugestoes() {
    const termo = campoCliente.value;
    if (clienteDaVenda.escolhido) {
      sugestoes.replaceChildren();
      clienteRodape.textContent = clienteDaVenda.escolhido.telefone ? `Cliente cadastrado · ${clienteDaVenda.escolhido.telefone}` : "Cliente cadastrado";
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
              },
            },
          },
          h("span", { class: "nome" }, c.nome),
          c.telefone ? h("span", { class: "detalhe" }, c.telefone) : null,
        ),
      ),
    );
    const soNumero = soDigitos(termo).length > 0 && !/\p{L}/u.test(termo);
    clienteRodape.textContent = !termo.trim()
      ? "Opcional. Sem cadastro, o nome vai só nesta venda."
      : soNumero && lista.length === 0
        ? "Nenhum cliente com esse telefone. Digite o nome para vender avulsa."
        : lista.length > 0
          ? "Toque no cliente ou siga com o nome digitado (avulsa)."
          : "Sem cadastro: o nome vai só nesta venda.";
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
        ? `${falta.nome} está zerado. Tire o item ou venda como encomenda pelo app.`
        : `Só ${falta.estoque} de ${falta.nome} em estoque. Ajuste a quantidade ou venda como encomenda pelo app.`;
    }
    const nomeLivre = campoCliente.value.replace(/\s+/g, " ").trim();
    return {
      itens,
      formaPagamentoId: forma.value || null,
      canalId: canal.value || null,
      clienteId: clienteDaVenda.escolhido?.id ?? null,
      clienteNome: clienteDaVenda.escolhido ? clienteDaVenda.escolhido.nome : /\p{L}/u.test(nomeLivre) ? nomeLivre : null,
    };
  }

  function atualizarResumo() {
    const itens = carrinho.map((i) => ({ quantidade: i.quantidade, preco_unitario: lerPreco(i.preco) }));
    const validos = itens.every((i) => Number.isFinite(i.preco_unitario));
    const total = validos ? totalDaVenda(itens) : 0;
    const unidades = carrinho.reduce((s, i) => s + i.quantidade, 0);
    totalEl.textContent = validos ? formatarPreco(total) : "Confira os preços";
    resumoEl.textContent = carrinho.length === 0 ? "Nenhum item" : `${unidades === 1 ? "1 unidade" : `${unidades} unidades`} · À vista`;
    if (!enviando) {
      confirmar.disabled = carrinho.length === 0 || !validos;
      confirmar.textContent = carrinho.length && validos ? `Confirmar venda · ${formatarPreco(total)}` : "Confirmar venda";
    }
    erroEl.textContent = "";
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
    enviando = true;
    confirmar.disabled = true;
    confirmar.textContent = "Registrando...";
    erroEl.textContent = "";
    const r = (await pedir<VendaFeita>({ tipo: "vender", venda: { ...venda, chave: tentativa.chave } })) as RespostaVenda;
    enviando = false;
    if (r.ok) {
      limparVenda();
      campoCliente.value = "";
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
              click: async () => {
                const texto = `Recibo da sua compra: ${recibo}`;
                const r = await pedir<string>({ tipo: "inserir", texto });
                if (r.ok) avisar(r.dados);
                else {
                  const copiou = await copiar(texto);
                  avisar(copiou ? `${r.erro} Já copiei o link: clique na caixa e cole.` : r.erro, true);
                }
              },
            },
          },
          "Inserir link do recibo",
        ),
        h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/vendas/${encodeURIComponent(v.vendaId)}`, target: "_blank", rel: "noopener" }, "Abrir no Marcon"),
        h("p", { class: "grupo-rodape" }, "Inserir coloca o link na conversa aberta. Quem envia é você."),
      ),
      h("div", {}, h("button", { class: "texto-marca", type: "button", on: { click: () => montar() } }, "Nova venda")),
    );
  }

  // ---- montagem
  function opcoes(sel: HTMLSelectElement, lista: Opcao[], vazio: string, escolhido: string | null) {
    sel.replaceChildren(h("option", { value: "" }, vazio), ...lista.map((o) => h("option", { value: o.id }, o.nome)));
    sel.value = escolhido && lista.some((o) => o.id === escolhido) ? escolhido : "";
  }

  async function carregar() {
    const r = await pedir<DadosDaVenda>({ tipo: "dadosVenda" });
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      avisar(r.erro, true);
      return;
    }
    const formaAntes = forma.value || null;
    const canalAntes = canal.value || null;
    const primeira = dados === null;
    dados = r.dados;
    const pix = dados.formas.find((f) => semAcento(f.nome).trim() === "pix");
    opcoes(forma, dados.formas, "Não informar", primeira ? (pix?.id ?? null) : formaAntes);
    const noFacebook = (await pedir<string | null>({ tipo: "destino" }).then((d) => (d.ok ? d.dados : null))) === "facebook";
    // enquanto o dono não escolher, o canal acompanha a conversa à vista
    const sugerido = canalPadrao(dados.canais, noFacebook ? "facebook" : "whatsapp")?.id ?? null;
    opcoes(canal, dados.canais, "Não informar", primeira || !canalEscolhido ? sugerido : canalAntes);
    desenharSugestoes();
  }

  function linhaSeletor(rotulo: string, sel: HTMLSelectElement) {
    return h("label", { class: "linha-seletor" }, h("span", {}, rotulo), sel);
  }

  function montar() {
    erroEl.textContent = "";
    el.replaceChildren(
      h("div", { class: "busca" }, iconeLupa(), campoBusca),
      achados,
      itensEl,
      grupo("Pagamento", h("div", {}, linhaSeletor("Forma", forma), linhaSeletor("Canal", canal)), "À vista. Prazo, parcelas e desconto, só no app."),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Cliente"), h("div", { class: "cartao" }, campoCliente, sugestoes), clienteRodape),
      h("div", { class: "grupo" }, h("div", { class: "resumo" }, h("span", { class: "detalhe" }, "Total"), totalEl, resumoEl), confirmar, erroEl),
    );
    desenharItens();
    carregando = carregar().finally(() => (carregando = null));
  }

  return {
    el,
    abrir: () => {
      if (!el.firstChild) montar();
      else if (!carregando && !enviando && el.contains(campoBusca)) carregando = carregar().finally(() => (carregando = null));
      if (el.contains(campoBusca)) campoBusca.focus();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Mídia: biblioteca da conta (criada no app, em Configurações) e áudio gravado aqui no painel.

function miniaturaMidia(m: MidiaPainel) {
  if (m.miniatura) return h("img", { class: "capa", src: m.miniatura, alt: "", loading: "lazy" });
  return iconeDoItem(m.tipo);
}

// Gravar áudio com o microfone. Vai como mensagem de voz para a conversa aberta, só no clique do dono
// em "Enviar áudio de voz" e depois de ele confirmar o nome da conversa.
function gravador(aoSalvar: () => void, aoPerderSessao: (erro: string) => void) {
  const corpo = h("div", { class: "gravador" });
  let gravacao: { blob: Blob; ext: string; duracao: number; url: string } | null = null;
  let parar: (() => void) | null = null;

  function inicio() {
    gravacao && URL.revokeObjectURL(gravacao.url);
    gravacao = null;
    const botao = h("button", { class: "btn-pequeno destaque", type: "button" }, "Gravar áudio");
    botao.addEventListener("click", comecar);
    corpo.replaceChildren(
      h("div", { class: "info" }, h("span", { class: "nome" }, "Áudio na hora"), h("span", { class: "detalhe" }, `Até ${formatarDuracao(LIMITE_GRAVACAO_SEG)}. No WhatsApp vai como mensagem de voz; no Facebook é anexado para você enviar.`)),
      botao,
    );
  }

  function semMicrofone(texto: string) {
    const liberar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Liberar microfone");
    liberar.addEventListener("click", () => pedir({ tipo: "abrirMicrofone" }));
    const voltar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Voltar");
    voltar.addEventListener("click", inicio);
    corpo.replaceChildren(h("div", { class: "info" }, h("span", { class: "nome" }, "Sem microfone"), h("span", { class: "detalhe" }, texto)), h("div", { class: "acoes" }, liberar, voltar));
  }

  async function comecar() {
    const formato = typeof MediaRecorder === "undefined" ? null : formatoDeGravacao((t) => MediaRecorder.isTypeSupported(t));
    if (!formato) {
      return avisar("Este navegador não grava num formato que o WhatsApp aceita. Grave no celular e suba no Marcon.", true);
    }
    let fluxo: MediaStream;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const nome = (e as DOMException)?.name;
      if (nome === "NotFoundError") return semMicrofone("Nenhum microfone encontrado neste computador.");
      return semMicrofone("O navegador não deixou usar o microfone aqui. Clique em Liberar microfone, permita na aba que abrir e volte.");
    }
    const pedacos: Blob[] = [];
    const rec = new MediaRecorder(fluxo, { mimeType: formato.mime, audioBitsPerSecond: 64000 });
    const ini = Date.now();
    let cancelado = false;
    rec.ondataavailable = (ev) => ev.data.size > 0 && pedacos.push(ev.data);
    rec.onstop = () => {
      clearInterval(relogio);
      fluxo.getTracks().forEach((t) => t.stop());
      parar = null;
      if (cancelado) return inicio();
      const blob = new Blob(pedacos, { type: formato.mime.split(";")[0] });
      if (blob.size === 0) {
        avisar("A gravação ficou vazia. Tente de novo.", true);
        return inicio();
      }
      gravacao = { blob, ext: formato.ext, duracao: Math.min(LIMITE_GRAVACAO_SEG, (Date.now() - ini) / 1000), url: URL.createObjectURL(blob) };
      pronto();
    };
    rec.start(1000);

    const tempo = h("span", { class: "detalhe", role: "timer" }, `0:00 de ${formatarDuracao(LIMITE_GRAVACAO_SEG)}`);
    const relogio = window.setInterval(() => {
      const seg = (Date.now() - ini) / 1000;
      tempo.textContent = `${formatarDuracao(seg)} de ${formatarDuracao(LIMITE_GRAVACAO_SEG)}`;
      if (seg >= LIMITE_GRAVACAO_SEG && rec.state === "recording") rec.stop();
    }, 250);
    const pararBotao = h("button", { class: "btn-pequeno destaque", type: "button" }, "Parar");
    pararBotao.addEventListener("click", () => rec.state === "recording" && rec.stop());
    const cancelar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Cancelar");
    cancelar.addEventListener("click", () => {
      cancelado = true;
      if (rec.state === "recording") rec.stop();
    });
    parar = () => {
      cancelado = true;
      if (rec.state === "recording") rec.stop();
    };
    corpo.replaceChildren(
      h("div", { class: "info" }, h("span", { class: "nome" }, h("span", { class: "ponto-gravando", "aria-hidden": "true" }), "Gravando no painel"), tempo),
      h("div", { class: "acoes" }, pararBotao, cancelar),
    );
  }

  function pronto() {
    if (!gravacao) return inicio();
    const g = gravacao;
    const agora = new Date();
    const titulo = h("input", {
      class: "campo-pequeno",
      type: "text",
      maxlength: "80",
      id: "nome-gravacao",
      placeholder: "Ex.: Como funciona a entrega",
      value: `Áudio ${agora.toLocaleDateString("pt-BR")} ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
    });
    const enviar = h("button", { class: "btn-pequeno destaque", type: "button" }, rotuloAudio());
    marcarBotaoDeAudio(enviar);
    const salvar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Salvar na biblioteca");
    const descartar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Descartar");
    const base64 = async () => paraBase64(await g.blob.arrayBuffer());
    enviar.addEventListener("click", () => enviarAudioDeVoz(titulo.value || "Áudio gravado", () => g.blob.arrayBuffer(), enviar, aoPerderSessao));
    salvar.addEventListener("click", async () => {
      // o nome é o que o dono vai procurar depois na lista: sem nome, não salva
      if (!titulo.value.trim()) {
        titulo.focus();
        return avisar("Dê um nome ao áudio para achar depois.", true);
      }
      salvar.disabled = true;
      salvar.textContent = "Salvando...";
      const r = await pedir({ tipo: "salvarGravacao", base64: await base64(), ext: g.ext, titulo: titulo.value, duracao: g.duracao });
      salvar.disabled = false;
      salvar.textContent = "Salvar na biblioteca";
      if (!r.ok) {
        if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
        return avisar(r.erro, true);
      }
      avisar("Áudio salvo na biblioteca.");
      inicio();
      aoSalvar();
    });
    descartar.addEventListener("click", inicio);
    corpo.replaceChildren(
      h("div", { class: "info" }, h("span", { class: "nome" }, "Áudio gravado"), h("span", { class: "detalhe" }, formatarDuracao(g.duracao))),
      h("audio", { controls: "", src: g.url, preload: "metadata" }),
      h("label", { class: "rotulo-campo", for: "nome-gravacao" }, "Nome do áudio"),
      titulo,
      h("div", { class: "acoes" }, enviar, salvar, descartar),
    );
  }

  inicio();
  return { el: corpo, cancelar: () => parar?.() };
}

// duração do áudio pelo próprio navegador (sem baixar nada de novo); null se não der em 3 s (como no app)
function duracaoDoAudio(arquivo: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(arquivo);
    const audio = new Audio();
    const fim = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const espera = setTimeout(() => fim(null), 3000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      clearTimeout(espera);
      fim(Number.isFinite(audio.duration) ? audio.duration : null);
    };
    audio.onerror = () => {
      clearTimeout(espera);
      fim(null);
    };
    audio.src = url;
  });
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
    placeholder: "Nome, SKU, marca ou código",
    "aria-label": "Buscar produto",
    autocomplete: "off",
  });
  const lupa = iconeLupa();

  const resultados = h("div", { class: "grupo" });
  const avisoEl = criarAviso();

  let ultimo = 0;
  let timer: number | undefined;
  const RODAPE_PRODUTOS = "Inserir coloca o texto na conversa aberta; Anexar abre a prévia com a foto. Quem envia é você.";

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
      h("p", { class: "grupo-rodape" }, RODAPE_PRODUTOS),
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
      h("p", { class: "grupo-rodape" }, RODAPE_PRODUTOS),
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

  const produtos = h("div", { class: "secao" }, h("div", { class: "busca" }, lupa, campo), resultados);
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

  // controle segmentado: Produtos, Itens, Vender ou Fluxos (a escolha vale enquanto o painel está aberto)
  type Aba = "produtos" | "itens" | "vender" | "fluxos";
  const botaoAba = (rotulo: string, aba: Aba) =>
    h("button", { type: "button", role: "tab", "aria-selected": "false", on: { click: () => mostrar(aba) } }, rotulo);
  const abas: Record<Aba, HTMLButtonElement> = {
    produtos: botaoAba("Produtos", "produtos"),
    itens: botaoAba("Itens", "itens"),
    vender: botaoAba("Vender", "vender"),
    fluxos: botaoAba("Fluxos", "fluxos"),
  };
  function mostrar(aba: Aba) {
    produtos.hidden = aba !== "produtos";
    itens.el.hidden = aba !== "itens";
    vender.el.hidden = aba !== "vender";
    fluxos.el.hidden = aba !== "fluxos";
    if (aba === "fluxos") fluxos.abrir();
    else fluxos.fechar();
    for (const [nome, botao] of Object.entries(abas)) botao.setAttribute("aria-selected", String(nome === aba));
    sessionStorage.setItem("marcon_aba", aba);
    if (aba === "itens") {
      if (!itens.carregou()) itens.carregar();
      itens.focar();
    } else if (aba === "vender") vender.abrir();
    else campo.focus();
  }

  recarregarRespostas = () => {
    if (itens.carregou() && document.body.contains(itens.el)) itens.carregar();
  };

  // Ajustes: no lugar da tela, com "‹ Voltar"; fecha e volta para onde estava
  const barraAbas = h("div", { class: "abas", role: "tablist", "aria-label": "O que fazer" }, abas.produtos, abas.itens, abas.vender, abas.fluxos);
  let ajustesAbertos: HTMLElement | null = null;
  function abrirAjustes() {
    if (ajustesAbertos) return;
    const escondidos = [barraAbas, produtos, itens.el, vender.el, fluxos.el].filter((x) => !x.hidden);
    for (const x of escondidos) x.hidden = true;
    ajustesAbertos = telaAjustes(() => {
      ajustesAbertos?.remove();
      ajustesAbertos = null;
      for (const x of escondidos) x.hidden = false;
    });
    avisoEl.before(ajustesAbertos);
    window.scrollTo(0, 0);
  }

  // a conta num lugar só, no topo; sem rodapé, o espaço vai para o conteúdo
  const conta = contaNoTopo(sessao.email, sair, abrirAjustes);
  app.replaceChildren(
    conta.el,
    barraAbas,
    produtos,
    itens.el,
    vender.el,
    fluxos.el,
    avisoEl,
  );
  const salva = sessionStorage.getItem("marcon_aba");
  // quem usava Respostas ou Mídia volta para Itens, a lista que juntou as duas
  mostrar(salva === "itens" || salva === "respostas" || salva === "midia" ? "itens" : salva === "vender" ? "vender" : salva === "fluxos" ? "fluxos" : "produtos");
  buscar(); // busca vazia: já abre com a lista de produtos

  // nome do negócio, do dono e o plano chegam depois; o painel já está usável
  pedir<DadosConta>({ tipo: "conta" }).then((r) => {
    if (!document.body.contains(conta.el)) return;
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
      "Só no WhatsApp: mostra o nome da conversa e espera o seu Enviar. Desligado, o clique no áudio já manda a voz para a conversa aberta.",
    );
    const barra = interruptor("Barra de favoritos no WhatsApp", a.barra, (v) => gravarAjustes({ barra: v }), "Os itens com coração, acima da caixa de mensagem.");
    const botaoTema = (valor: "light" | "dark", rotulo: string) => {
      const b = h("button", { type: "button", "aria-pressed": String(temaAtual() === valor) }, icone(valor === "light" ? "sol" : "lua", 14), rotulo);
      b.addEventListener("click", () => {
        aplicarTema(valor);
        for (const x of tema.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
      });
      return b;
    };
    const tema = h("div", { class: "tema", role: "group", "aria-label": "Tema" }, botaoTema("light", "Claro"), botaoTema("dark", "Escuro"));
    corpo.append(
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Áudio de voz"), h("div", { class: "cartao" }, perguntar)),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Barra de favoritos"), h("div", { class: "cartao" }, barra), h("p", { class: "grupo-rodape" }, "Toque no coração de uma mensagem ou de um arquivo, aqui ou no Marcon, para ele ir para a barra. Sequência favorita fica em Só favoritos, aqui no painel.")),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Tema"), h("div", { class: "cartao" }, tema)),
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
