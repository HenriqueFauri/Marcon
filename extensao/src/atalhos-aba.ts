// Autocomplete com / na caixa do WhatsApp Web. O dono digita "/" (ou "/pi") na caixa da conversa, sobe um
// menu logo acima dela com as mensagens rápidas e Enter, Tab ou um clique trocam o "/termo" pelo texto já
// preenchido. NUNCA envia: com o menu aberto, o Enter é engolido na captura (antes do WhatsApp) e só
// coloca o texto na caixa. Quem envia é o dono, com outro Enter depois que o menu fechou.
// Lê só a própria caixa de mensagem (nunca a busca de conversas nem as conversas). Só texto.
import { acharCaixa, trocarTrecho } from "./inserir.ts";
import { CHAVE_TEMA_ABA } from "./ajustes.ts";
import { pedir } from "./mensagens.ts";
import { CORES_DO_MENU, decidirTecla, ordemDoMenu, termoDoAtalho, type ItemDoMenu } from "./atalhos.ts";

const VALE_LISTA_MS = 2 * 60 * 1000;
const ESPERA_ANTES_DE_MOSTRAR_MS = 250;
const AVISO_MS = 3000;

let lista: { ate: number; itens: ItemDoMenu[] } | null = null;
let buscando: Promise<ItemDoMenu[] | null> | null = null;
// depois de uma falha (sem sessão, erro), não pergunta de novo a cada tecla: espera 5 segundos
let falhouAte = 0;

async function listaDeMensagens(): Promise<ItemDoMenu[] | null> {
  if (lista && lista.ate > Date.now()) return lista.itens;
  buscando ??= pedir<ItemDoMenu[]>({ tipo: "atalhos" })
    .then((r) => {
      if (!r.ok) {
        falhouAte = Date.now() + 5000;
        return null;
      }
      lista = { ate: Date.now() + VALE_LISTA_MS, itens: r.dados };
      return r.dados;
    })
    .catch(() => null)
    .finally(() => {
      buscando = null;
    });
  return buscando;
}

function bloco(c: Record<keyof (typeof CORES_DO_MENU)["light"], string>) {
  return `--surface:${c.surface};--ink:${c.ink};--ink-muted:${c.inkMuted};--fill:${c.fill};--line:${c.line};--brand-text:${c.brandText};`;
}

const ESTILO = `
:host { all: initial; }
.raiz { ${bloco(CORES_DO_MENU.light)} font-family: -apple-system, "Segoe UI", system-ui, sans-serif; color: var(--ink); }
.raiz[data-tema="dark"] { ${bloco(CORES_DO_MENU.dark)} }
.cartao { background: var(--surface); border-radius: 16px; box-shadow: inset 0 0 0 0.5px var(--line), 0 8px 24px rgba(0, 0, 0, 0.12); overflow: hidden; }
.lista { max-height: 280px; overflow-y: auto; padding: 4px; }
.linha { box-sizing: border-box; min-height: 44px; padding: 8px 12px; border-radius: 12px; cursor: pointer; display: flex; flex-direction: column; justify-content: center; gap: 2px; }
.linha:hover, .linha[aria-selected="true"] { background: var(--fill); }
.topo { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.atalho { flex: none; font-size: 13px; font-weight: 600; color: var(--brand-text); }
.titulo { font-size: 15px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.previa { font-size: 13px; color: var(--ink-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vazio { padding: 12px; font-size: 13px; color: var(--ink-muted); }
.pe { padding: 6px 12px; font-size: 12px; color: var(--ink-muted); border-top: 0.5px solid var(--line); }
`;

let host: HTMLDivElement | null = null;
let raiz: HTMLDivElement | null = null;
let listaEl: HTMLDivElement | null = null;
let peEl: HTMLDivElement | null = null;

// estado do menu
let aberto = false;
let caixaAtual: HTMLElement | null = null;
let termo = "";
let itens: ItemDoMenu[] = [];
let carregando = false;
let semMensagens = false;
let selecionado = 0;
let inserindo = false;
let avisoAte = 0;
let timerAviso: number | undefined;
let timerMostrar: number | undefined;
let tema: "light" | "dark" = "light";

function montar() {
  if (host) return;
  host = document.createElement("div");
  host.setAttribute("role", "listbox");
  host.setAttribute("aria-label", "Mensagens rápidas");
  host.style.cssText = "position:fixed;z-index:2147483647;display:none";
  const sombra = host.attachShadow({ mode: "closed" });
  const estilo = document.createElement("style");
  estilo.textContent = ESTILO;
  raiz = document.createElement("div");
  raiz.className = "raiz";
  raiz.dataset.tema = tema;
  const cartao = document.createElement("div");
  cartao.className = "cartao";
  listaEl = document.createElement("div");
  listaEl.className = "lista";
  peEl = document.createElement("div");
  peEl.className = "pe";
  cartao.append(listaEl, peEl);
  raiz.append(cartao);
  sombra.append(estilo, raiz);
  // mousedown com preventDefault: a caixa não perde o foco
  host.addEventListener("mousedown", (ev) => ev.preventDefault());
  document.documentElement.append(host);
}

function posicionar() {
  if (!host || !caixaAtual) return;
  const rc = caixaAtual.getBoundingClientRect();
  const rodape = (caixaAtual.closest("footer") ?? caixaAtual).getBoundingClientRect();
  host.style.left = `${Math.max(0, Math.round(rc.left))}px`;
  host.style.width = `${Math.max(160, Math.round(Math.min(360, rc.width)))}px`;
  host.style.bottom = `${Math.max(0, Math.round(window.innerHeight - rodape.top + 8))}px`;
}

function desenhar() {
  if (!host || !listaEl || !peEl) return;
  listaEl.replaceChildren();
  const aviso = Date.now() < avisoAte;
  if (carregando || itens.length === 0) {
    const v = document.createElement("div");
    v.className = "vazio";
    v.textContent = carregando ? "Carregando..." : semMensagens ? "Nenhuma mensagem rápida ainda. Crie no painel." : "Nenhuma mensagem com esse atalho";
    listaEl.append(v);
  } else {
    itens.forEach((m, i) => {
      const linha = document.createElement("div");
      linha.className = "linha";
      linha.setAttribute("role", "option");
      linha.setAttribute("aria-selected", String(i === selecionado));
      const topo = document.createElement("div");
      topo.className = "topo";
      if (m.atalho) {
        const a = document.createElement("span");
        a.className = "atalho";
        a.textContent = `/${m.atalho}`;
        topo.append(a);
      }
      const t = document.createElement("span");
      t.className = "titulo";
      t.textContent = m.titulo;
      topo.append(t);
      const p = document.createElement("span");
      p.className = "previa";
      p.textContent = m.texto.replace(/\s+/g, " ").trim();
      linha.append(topo, p);
      linha.addEventListener("click", () => {
        selecionado = i;
        void escolher();
      });
      listaEl!.append(linha);
    });
  }
  peEl.textContent = aviso ? "O texto não entrou na caixa. Use o painel." : "Enter coloca na caixa. Esc fecha.";
  if (raiz) raiz.dataset.tema = tema;
  posicionar();
}

function fechar() {
  aberto = false;
  inserindo = false;
  carregando = false;
  avisoAte = 0;
  clearTimeout(timerAviso);
  clearTimeout(timerMostrar);
  if (host) host.style.display = "none";
  caixaAtual = null;
}

function mover(delta: number) {
  if (itens.length === 0) return;
  selecionado = (selecionado + delta + itens.length) % itens.length;
  desenhar();
  listaEl?.querySelectorAll<HTMLElement>('[role="option"]')[selecionado]?.scrollIntoView({ block: "nearest" });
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

function filtrar(itensTodos: ItemDoMenu[]) {
  semMensagens = itensTodos.length === 0;
  itens = ordemDoMenu(itensTodos, termo);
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
    if (host) host.style.display = "none";
    clearTimeout(timerMostrar);
    timerMostrar = window.setTimeout(() => {
      if (aberto && host) {
        host.style.display = "block";
        desenhar();
      }
    }, ESPERA_ANTES_DE_MOSTRAR_MS);
  }
  if (lista && lista.ate > Date.now()) {
    carregando = false;
    filtrar(lista.itens);
    if (host) host.style.display = "block";
    desenhar();
    return;
  }
  carregando = true;
  itens = [];
  desenhar();
  const antes = termo;
  const recebida = await listaDeMensagens();
  if (!aberto) return;
  if (recebida === null) {
    // sem sessão ou erro: o menu não abre, sem aviso; o "/" fica como texto
    fechar();
    return;
  }
  carregando = false;
  termo = gatilhoAtual()?.termo ?? antes;
  filtrar(recebida);
  if (host) host.style.display = "block";
  desenhar();
}

async function escolher() {
  if (inserindo || !aberto || carregando || itens.length === 0) return;
  const g = gatilhoAtual();
  const item = itens[selecionado];
  if (!g || !item) return fechar();
  inserindo = true;
  let r: Awaited<ReturnType<typeof trocarTrecho>>;
  try {
    r = await trocarTrecho(g.caixa, g.tamanho, item.texto);
  } catch {
    r = { ok: false, motivo: "nao-entrou" };
  }
  inserindo = false;
  if (r.ok) return fechar(); // fecha DEPOIS de inserir: o Enter seguinte já é do WhatsApp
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
      if (aberto && !inserindo && ev.target !== host) fechar();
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

  // tema do painel (o mesmo espelho que o painel embutido lê) e sessão (sair ou trocar de conta limpa a lista)
  chrome.storage.local.get(CHAVE_TEMA_ABA).then(
    (r) => {
      tema = r[CHAVE_TEMA_ABA] === "dark" ? "dark" : "light";
    },
    () => {},
  );
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area !== "local") return;
    if (mudou[CHAVE_TEMA_ABA]) {
      tema = mudou[CHAVE_TEMA_ABA].newValue === "dark" ? "dark" : "light";
      if (raiz) raiz.dataset.tema = tema;
    }
    if (Object.keys(mudou).some((k) => /^sb-.*-auth-token$/.test(k))) {
      lista = null;
      if (aberto && !inserindo) fechar();
    }
  });
}

let iniciado = false;
export function iniciarAtalhos() {
  if (iniciado) return;
  iniciado = true;
  iniciar();
}
