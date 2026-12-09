// Paleta "/" na caixa do WhatsApp Web. O dono digita "/" (ou "/pi") na caixa da conversa, sobe um menu
// acima dela com mensagens, arquivos e produtos, e Enter, Tab ou um clique escolhem: texto troca o
// "/termo" na caixa (com Desfazer); arquivo abre a prévia de anexo; áudio pede a confirmação de voz.
// NUNCA envia: com o menu aberto, o Enter é engolido na captura (antes do WhatsApp). Itens Guardados do
// plano grátis nem chegam aqui. Aqui só se lê a própria caixa de mensagem.
import { acharCaixa, apagarTrecho, textoDaCaixa, trocarTrecho } from "./inserir.ts";
import { pedir, type AvisoDaAba } from "./mensagens.ts";
import { decidirTecla, termoDoAtalho } from "./atalhos.ts";
import { criarHost } from "./estilo-aba.ts";
import { temaDaAba } from "./tema-aba.ts";
import { detalheDaVariacao, detalheDoArquivo, ofertaVendavel, ordemDaPaleta, type ItemDaPaleta, type Oferta } from "./regras-painel.ts";
import { formatarMensagem, formatarPreco, type ProdutoBusca } from "./formatar.ts";
import { formatarDuracao } from "../../src/lib/midias.ts";
import type { PaletaDaConta } from "./respostas-db.ts";

const VALE_LISTA_MS = 2 * 60 * 1000;
const ESPERA_ANTES_DE_MOSTRAR_MS = 250;
const AVISO_MS = 3000;

type Item = ItemDaPaleta & {
  // mensagem e produto
  texto?: string;
  oferta?: Oferta;
  duracaoTexto?: string;
};

export function itensDaPaleta(d: PaletaDaConta & { produtos: ProdutoBusca[] }): Item[] {
  const mensagens: Item[] = d.mensagens.map((m) => ({
    tipo: "mensagem",
    id: m.id,
    titulo: m.titulo,
    detalhe: m.atalho ? `/${m.atalho}` : "Mensagem",
    atalho: m.atalho,
    favorito: m.favorito,
    busca: `${m.texto} ${m.atalho ?? ""} mensagem`,
    texto: m.texto,
  }));
  const midias: Item[] = d.midias.map((m) => ({
    tipo: m.tipo,
    id: m.id,
    titulo: m.titulo,
    detalhe: detalheDoArquivo(m),
    favorito: m.favorito,
    busca: { audio: "áudio", imagem: "imagem foto", video: "vídeo", documento: "documento" }[m.tipo],
    duracaoTexto: m.duracao ? formatarDuracao(m.duracao) : "",
  }));
  // uma linha por variação com estoque; produto sem variação, uma linha
  const produtos: Item[] = d.produtos.flatMap((p) => {
    const busca = `${p.marca ?? ""} ${p.sku ?? ""} produto`;
    if (p.variacoes.length === 0) {
      return [{ tipo: "produto", id: p.id, titulo: p.nome, detalhe: `${formatarPreco(p.preco)} · ${p.estoque > 0 ? "Disponível" : "Zerado"}`, busca, texto: formatarMensagem(p), oferta: ofertaVendavel(p) ?? undefined } satisfies Item];
    }
    return p.variacoes
      .filter((v) => v.estoque > 0)
      .map((v) => ({ tipo: "produto", id: `${p.id}:${v.id}`, titulo: `${p.nome}, ${v.nome}`, detalhe: detalheDaVariacao(v), busca, texto: formatarMensagem(p, v.id), oferta: ofertaVendavel(p, v.id) ?? undefined }) satisfies Item);
  });
  return [...mensagens, ...midias, ...produtos];
}

export const acaoDoItem = (i: ItemDaPaleta) => (i.tipo === "mensagem" || i.tipo === "produto" ? "Inserir" : i.tipo === "audio" ? "Voz" : "Anexar");

let lista: { ate: number; itens: Item[] } | null = null;
let buscando: Promise<Item[] | null> | null = null;
// depois de uma falha (sem sessão, erro), não pergunta de novo a cada tecla: espera 5 segundos
let falhouAte = 0;

async function listaDeItens(): Promise<Item[] | null> {
  if (lista && lista.ate > Date.now()) return lista.itens;
  buscando ??= pedir<PaletaDaConta & { produtos: ProdutoBusca[] }>({ tipo: "paleta" })
    .then((r) => {
      if (!r.ok) {
        falhouAte = Date.now() + 5000;
        return null;
      }
      lista = { ate: Date.now() + VALE_LISTA_MS, itens: itensDaPaleta(r.dados) };
      return lista.itens;
    })
    .catch(() => null)
    .finally(() => {
      buscando = null;
    });
  return buscando;
}

const ESTILO = `
.cartao { background: var(--surface); border-radius: 16px; box-shadow: inset 0 0 0 0.5px var(--line), 0 8px 24px rgba(0, 0, 0, 0.12); overflow: hidden; }
.lista { max-height: 300px; overflow-y: auto; padding: 4px; }
.linha { box-sizing: border-box; min-height: 40px; padding: 6px 10px; border-radius: 10px; cursor: pointer; display: flex; align-items: center; gap: 8px; }
.linha:hover, .linha[aria-selected="true"] { background: var(--fill); }
.icone { flex: none; width: 26px; height: 26px; border-radius: 7px; display: flex; align-items: center; justify-content: center; background: var(--brand-tint); color: var(--brand-text); }
.titulo { flex: 1; min-width: 0; font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.direita { flex: none; font-size: 12px; color: var(--ink-muted); white-space: nowrap; }
.vazio { padding: 12px; font-size: 13px; color: var(--ink-muted); }
.pe { padding: 6px 12px; font-size: 12px; color: var(--ink-muted); border-top: 0.5px solid var(--line); }
`;

// desenhos fixos (os mesmos de icones.ts), nunca dado de fora
const DESENHO: Record<ItemDaPaleta["tipo"], string> = {
  mensagem: '<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9h8M8 12.5h5"/>',
  audio: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
  imagem: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 16-4.5-4.5L6 19"/>',
  video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>',
  documento: '<path d="M7 3.5h7l4.5 4.5v12.5H7Z"/><path d="M14 3.5V8h4.5M9.5 12.5h6M9.5 16h4"/>',
  produto: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
};

let pecas: { host: HTMLDivElement; raiz: HTMLDivElement; lista: HTMLDivElement; pe: HTMLDivElement } | null = null;
// registra o Desfazer e o produto oferecido (conteudo.ts)
let aoInserir: (caixa: HTMLElement, antes: string, oferta?: Oferta) => void = () => {};

// estado do menu
let aberto = false;
let caixaAtual: HTMLElement | null = null;
let termo = "";
let itens: Item[] = [];
let carregando = false;
let semItens = false;
let selecionado = 0;
let inserindo = false;
let avisoAte = 0;
let timerAviso: number | undefined;
let timerMostrar: number | undefined;

function montar() {
  if (pecas) return pecas;
  const { host, raiz } = criarHost(ESTILO, temaDaAba());
  host.setAttribute("role", "listbox");
  host.setAttribute("aria-label", "Mensagens, arquivos e produtos");
  host.style.cssText = "position:fixed;z-index:2147483647;display:none";
  const cartao = document.createElement("div");
  cartao.className = "cartao";
  const listaEl = document.createElement("div");
  listaEl.className = "lista";
  const pe = document.createElement("div");
  pe.className = "pe";
  cartao.append(listaEl, pe);
  raiz.append(cartao);
  // mousedown com preventDefault: a caixa não perde o foco
  host.addEventListener("mousedown", (ev) => ev.preventDefault());
  document.documentElement.append(host);
  pecas = { host, raiz, lista: listaEl, pe };
  return pecas;
}

function mostrar(sim: boolean) {
  if (pecas) pecas.host.style.display = sim ? "block" : "none";
}

function posicionar() {
  if (!pecas || !caixaAtual) return;
  const rc = caixaAtual.getBoundingClientRect();
  const rodape = (caixaAtual.closest("footer") ?? caixaAtual).getBoundingClientRect();
  pecas.host.style.left = `${Math.max(0, Math.round(rc.left))}px`;
  pecas.host.style.width = `${Math.max(240, Math.round(Math.min(420, rc.width)))}px`;
  pecas.host.style.bottom = `${Math.max(0, Math.round(window.innerHeight - rodape.top + 8))}px`;
}

function desenhar() {
  if (!pecas) return;
  const { raiz, lista: listaEl, pe } = pecas;
  listaEl.replaceChildren();
  const aviso = Date.now() < avisoAte;
  if (carregando || itens.length === 0) {
    const v = document.createElement("div");
    v.className = "vazio";
    v.textContent = carregando ? "Carregando..." : semItens ? "Nada salvo ainda. Crie no Marcon." : "Nada encontrado";
    listaEl.append(v);
  } else {
    itens.forEach((m, i) => {
      const linha = document.createElement("div");
      linha.className = "linha";
      linha.setAttribute("role", "option");
      linha.setAttribute("aria-selected", String(i === selecionado));
      const icone = document.createElement("span");
      icone.className = "icone";
      icone.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DESENHO[m.tipo]}</svg>`;
      const t = document.createElement("span");
      t.className = "titulo";
      t.textContent = m.titulo;
      const d = document.createElement("span");
      d.className = "direita";
      d.textContent = `${m.detalhe} · ${acaoDoItem(m)}`;
      linha.append(icone, t, d);
      linha.addEventListener("click", () => {
        selecionado = i;
        void escolher();
      });
      listaEl.append(linha);
    });
  }
  pe.textContent = aviso ? "O texto não entrou na caixa. Use o painel." : "Enter escolhe, setas navegam, Esc fecha";
  raiz.dataset.tema = temaDaAba();
  posicionar();
}

function fechar() {
  aberto = false;
  inserindo = false;
  carregando = false;
  avisoAte = 0;
  clearTimeout(timerAviso);
  clearTimeout(timerMostrar);
  mostrar(false);
  caixaAtual = null;
}

function mover(delta: number) {
  if (itens.length === 0) return;
  selecionado = (selecionado + delta + itens.length) % itens.length;
  desenhar();
  pecas?.lista.querySelectorAll<HTMLElement>('[role="option"]')[selecionado]?.scrollIntoView({ block: "nearest" });
}

// O que está antes do cursor, só no nó de texto da caixa. Sem foco na caixa ou com seleção: null.
function gatilhoAtual(): { caixa: HTMLElement; termo: string; tamanho: number } | null {
  const caixa = acharCaixa();
  if (!caixa) return null;
  const ativo = document.activeElement;
  if (!ativo || (ativo !== caixa && !caixa.contains(ativo))) return null;
  const sel = document.getSelection();
  const no = sel?.anchorNode;
  if (!sel || !sel.isCollapsed || !no || no.nodeType !== 3 || !caixa.contains(no)) return null;
  const g = termoDoAtalho((no.textContent ?? "").slice(0, sel.anchorOffset));
  return g ? { caixa, ...g } : null;
}

function filtrar(todos: Item[]) {
  semItens = todos.length === 0;
  itens = ordemDaPaleta(todos, termo);
  if (selecionado >= itens.length) selecionado = 0;
}

async function atualizar() {
  // durante a troca do texto o menu fica como está: ele só fecha depois (o Enter segue engolido)
  if (inserindo) return;
  const g = gatilhoAtual();
  if (!g) {
    if (aberto) fechar();
    return;
  }
  if (!aberto && !(lista && lista.ate > Date.now()) && falhouAte > Date.now()) return;
  const mudouTermo = g.termo !== termo || !aberto;
  caixaAtual = g.caixa;
  termo = g.termo;
  if (mudouTermo) selecionado = 0;
  montar();
  if (!aberto) {
    aberto = true;
    // não pisca com "Carregando..." quando a resposta é rápida (ou é erro e o menu nem abre)
    mostrar(false);
    clearTimeout(timerMostrar);
    timerMostrar = window.setTimeout(() => {
      if (aberto) {
        mostrar(true);
        desenhar();
      }
    }, ESPERA_ANTES_DE_MOSTRAR_MS);
  }
  if (lista && lista.ate > Date.now()) {
    carregando = false;
    filtrar(lista.itens);
    mostrar(true);
    desenhar();
    return;
  }
  carregando = true;
  itens = [];
  desenhar();
  const antes = termo;
  const recebida = await listaDeItens();
  if (!aberto) return;
  if (recebida === null) {
    // sem sessão ou erro: o menu não abre, sem aviso; o "/" fica como texto
    fechar();
    return;
  }
  carregando = false;
  termo = gatilhoAtual()?.termo ?? antes;
  filtrar(recebida);
  mostrar(true);
  desenhar();
}

// troca o "/termo" pelo que foi escolhido; arquivo e áudio quem trata é a barra (página da extensão)
async function agir(g: { caixa: HTMLElement; tamanho: number }, item: Item): Promise<boolean> {
  if (item.tipo === "mensagem" || item.tipo === "produto") {
    const texto = textoDaCaixa(g.caixa);
    // o Desfazer devolve a caixa sem o "/termo"
    const antes = texto.slice(0, Math.max(0, texto.length - g.tamanho));
    const r = await trocarTrecho(g.caixa, g.tamanho, item.texto ?? "");
    if (r.ok) aoInserir(g.caixa, antes, item.oferta);
    return r.ok;
  }
  if (!(await apagarTrecho(g.caixa, g.tamanho))) return false;
  const recado: AvisoDaAba = { tipo: "agirNaAba", acao: item.tipo === "audio" ? "voz" : "anexar", id: item.id, titulo: item.titulo, duracao: item.duracaoTexto ?? "" };
  void chrome.runtime.sendMessage(recado)?.catch?.(() => {});
  return true;
}

async function escolher() {
  if (inserindo || !aberto || carregando || itens.length === 0) return;
  const g = gatilhoAtual();
  const item = itens[selecionado];
  if (!g || !item) return fechar();
  inserindo = true;
  let ok = false;
  try {
    ok = await agir(g, item);
  } catch {
    ok = false;
  }
  inserindo = false;
  if (ok) return fechar(); // fecha DEPOIS de inserir: o Enter seguinte já é do WhatsApp
  avisoAte = Date.now() + AVISO_MS;
  desenhar();
  inserindo = true; // o aviso fica 3s com o Enter ainda engolido
  clearTimeout(timerAviso);
  timerAviso = window.setTimeout(fechar, AVISO_MS);
}

function parar(ev: Event) {
  ev.preventDefault();
  ev.stopImmediatePropagation();
}

// Teclado em window, fase de captura, antes do WhatsApp. Só age com o menu aberto. A decisão (e a trava
// do Enter) está em decidirTecla, com teste.
function aoTeclar(ev: KeyboardEvent) {
  const { engole, acao } = decidirTecla({ aberto, inserindo, carregando, vazio: itens.length === 0 }, ev.key, ev.shiftKey, ev.isComposing || ev.keyCode === 229);
  if (engole) parar(ev);
  if (acao === "descer") mover(1);
  else if (acao === "subir") mover(-1);
  else if (acao === "escolher") void escolher();
  else if (acao === "fechar") fechar();
}

// O WhatsApp pode tratar o Enter também em keypress ou beforeinput: com o menu aberto, nenhum passa
function engolirEnter(ev: Event) {
  if (!aberto) return;
  const e = ev as KeyboardEvent & InputEvent;
  if (ev.type === "keypress" ? e.key === "Enter" && !e.shiftKey : e.inputType === "insertParagraph") parar(ev);
}

function iniciar() {
  window.addEventListener("keydown", aoTeclar, true);
  window.addEventListener("keypress", engolirEnter, true);
  window.addEventListener("beforeinput", engolirEnter, true);
  document.addEventListener(
    "input",
    (ev) => {
      const caixa = acharCaixa();
      if (caixa && ev.target instanceof Node && caixa.contains(ev.target)) void atualizar();
    },
    true,
  );
  document.addEventListener("selectionchange", () => {
    if (aberto || gatilhoAtual()) void atualizar();
  });
  document.addEventListener(
    "mousedown",
    (ev) => {
      if (aberto && !inserindo && ev.target !== pecas?.host) fechar();
    },
    true,
  );
  document.addEventListener(
    "focusout",
    (ev) => {
      if (aberto && !inserindo && caixaAtual && ev.target instanceof Node && caixaAtual.contains(ev.target)) fechar();
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" && aberto) fechar();
  });
  // trocou de conversa: a caixa antiga sai do DOM
  setInterval(() => {
    if (!aberto) return;
    if (!caixaAtual || !caixaAtual.isConnected) return fechar();
    posicionar();
  }, 400);
  window.addEventListener("resize", posicionar);

  // sessão: sair ou trocar de conta limpa a lista
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && Object.keys(mudou).some((k) => /^sb-.*-auth-token$/.test(k))) {
      lista = null;
      if (aberto && !inserindo) fechar();
    }
  });
}

let iniciado = false;
export function iniciarAtalhos(registrar?: (caixa: HTMLElement, antes: string, oferta?: Oferta) => void) {
  if (iniciado) return;
  iniciado = true;
  if (registrar) aoInserir = registrar;
  iniciar();
}
