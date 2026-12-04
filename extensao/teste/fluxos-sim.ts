// Simulação dos fluxos no navegador (teste/dist/fluxos.html): um WhatsApp falso no lugar da WA-JS
// (window.WPP com on, sendTextMessage, sendFileMessage, contact.get), a MESMA ponte da extensão
// (pagina.ts) e o MESMO motor da aba (fluxos-aba.ts), com o banco em memória (as travas da 0079) no
// lugar do service worker. window.marconFluxos deixa o agente de teste mandar mensagens falsas,
// escrever como o dono, ligar e desligar e contar os envios. Nunca entra no build da extensão.
import { armazenamentoFalso } from "./armazenamento-falso.ts";
import { BancoFalso } from "./motor-falsos.ts";
import type { Grafo, No } from "../../src/lib/fluxos.ts";
import type { PedidoMotor } from "../src/mensagens.ts";

// o banco falso usa setImmediate (do Node); no navegador, um setTimeout de zero
(globalThis as unknown as { setImmediate?: unknown }).setImmediate ??= (f: () => void) => setTimeout(f, 0);

const relogioReal = { agora: () => Date.now() } as unknown as ConstructorParameters<typeof BancoFalso>[0];
const banco = new BancoFalso(relogioReal);

const grafo: Grafo = {
  versao: 1,
  nos: [
    { id: "ini", tipo: "iniciar", x: 0, y: 0, dados: { regras: [{ modo: "contem", texto: "preço" }], salvos: true, naoSalvos: true, grupos: false, dias: [0, 1, 2, 3, 4, 5, 6], de: "00:00", ate: "23:59" } },
    { id: "t1", tipo: "texto", x: 0, y: 100, dados: { texto: "Oi! Aqui é da {negocio}." } },
    { id: "e1", tipo: "esperar", x: 0, y: 200, dados: { modo: "fixo", segundos: 2, ate: 30 } },
    { id: "t2", tipo: "texto", x: 0, y: 300, dados: { texto: "Quer o catálogo?" } },
    { id: "ag", tipo: "aguardar", x: 0, y: 400, dados: { segundos: 30, ramos: [{ id: "s", modo: "contem", texto: "sim" }] } },
    { id: "foto", tipo: "midia", x: 0, y: 500, dados: { midiaId: "11111111-1111-4111-8111-111111111111", legenda: "Catálogo" } },
    { id: "nao", tipo: "texto", x: 200, y: 500, dados: { texto: "Qualquer coisa, me chama." } },
  ] as No[],
  ligacoes: [
    { id: "l1", de: "ini", saida: "proximo", para: "t1" },
    { id: "l2", de: "t1", saida: "proximo", para: "e1" },
    { id: "l3", de: "e1", saida: "proximo", para: "t2" },
    { id: "l4", de: "t2", saida: "proximo", para: "ag" },
    { id: "l5", de: "ag", saida: "ramo:s", para: "foto" },
    { id: "l6", de: "ag", saida: "respondeu", para: "nao" },
    { id: "l7", de: "ag", saida: "nao_respondeu", para: "nao" },
  ],
};
const FLUXO = { id: "f0000000-0000-4000-8000-000000000001", titulo: "Preço", grafo, reiniciarHoras: 24 };
banco.ativos.add(FLUXO.id);

// o banco e o que o WhatsApp falso mandou sobrevivem a recarregar a página (como o banco de verdade)
const GUARDA = "marcon-sim-banco";
const salvo = JSON.parse(sessionStorage.getItem(GUARDA) ?? "null");
if (salvo) {
  banco.execucoes = salvo.execucoes;
  banco.reservas = salvo.reservas;
}
function guardarBanco() {
  sessionStorage.setItem(GUARDA, JSON.stringify({ execucoes: banco.execucoes, reservas: banco.reservas, enviados }));
}

const pedidos: string[] = [];
function responder(p: PedidoMotor): unknown {
  pedidos.push(p.tipo);
  switch (p.tipo) {
    case "motorFluxos":
      return { ok: true, dados: [FLUXO] };
    case "motorMudou":
      return { ok: true, dados: null };
    default:
      return null;
  }
}
async function responderAssincrono(p: PedidoMotor): Promise<unknown> {
  pedidos.push(p.tipo);
  setTimeout(guardarBanco, 0);
  switch (p.tipo) {
    case "motorIniciar":
      return { ok: true, dados: await banco.iniciar(p.execucao) };
    case "motorAtualizar":
      await banco.atualizar(p.id, p.mudanca);
      return { ok: true, dados: null };
    case "motorReservar":
      return { ok: true, dados: await banco.reservarEnvio(p.envio) };
    case "motorConteudo": {
      const c = await banco.conteudo(p.no);
      return { ok: true, dados: c };
    }
    default:
      return responder(p);
  }
}

(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: {
    lastError: undefined,
    sendMessage: (p: PedidoMotor, cb: (r: unknown) => void) => {
      void responderAssincrono(p).then((r) => setTimeout(() => cb(r), 30));
    },
  },
  storage: armazenamentoFalso,
};

// ---------------------------------------------------------------------------------------------
// WhatsApp falso: mensagens novas chegam por on("chat.new_message"); cada envio volta como eco

type Msg = { id: { _serialized: string; fromMe: boolean; remote: string }; type: string; body?: string; caption?: string; t: number; isNewMsg: boolean; isStatusV3?: boolean; notifyName?: string };
const ouvintes: ((m: Msg) => void)[] = [];
let modoConexao = "MAIN";
const enviados: { para: string; tipo: string; texto: string; opcoes: Record<string, unknown>; em: number }[] = salvo?.enviados ?? [];
const chamadasDaWaJs: string[] = [];
let n = 0;
const lista = document.getElementById("conversa")!;

function mostrar(quem: string, conversa: string, texto: string) {
  const d = document.createElement("div");
  d.className = `msg ${quem}`;
  d.textContent = `${conversa.split("@")[0]}: ${texto}`;
  lista.append(d);
}

function emitir(m: Msg) {
  for (const o of ouvintes) o(m);
}

async function enviarFalso(conversa: string, tipo: string, texto: string, opcoes: Record<string, unknown>) {
  await new Promise((r) => setTimeout(r, 150));
  const id = `true_${conversa}_SIM${++n}`;
  enviados.push({ para: conversa, tipo, texto, opcoes, em: Date.now() });
  guardarBanco();
  mostrar("auto", conversa, tipo === "chat" ? texto : `[${tipo}] ${texto}`);
  setTimeout(() => emitir({ id: { _serialized: id, fromMe: true, remote: conversa }, type: tipo, body: tipo === "chat" ? texto : "AAAA", caption: tipo === "chat" ? undefined : texto, t: Math.floor(Date.now() / 1000), isNewMsg: true }), 20);
  return { id, ack: 0 };
}

(window as unknown as { WPP: unknown }).WPP = {
  isReady: true,
  on: (ev: string, fazer: (m: Msg) => void) => {
    chamadasDaWaJs.push(`on:${ev}`);
    if (ev === "chat.new_message") ouvintes.push(fazer);
  },
  chat: {
    getActiveChat: () => undefined,
    sendTextMessage: (id: string, texto: string, opcoes: Record<string, unknown>) => {
      chamadasDaWaJs.push("sendTextMessage");
      return enviarFalso(id, "chat", texto, opcoes);
    },
    sendFileMessage: (id: string, conteudo: string, opcoes: Record<string, unknown>) => {
      chamadasDaWaJs.push("sendFileMessage");
      return enviarFalso(id, String(opcoes.type), String(opcoes.caption ?? ""), { ...opcoes, bytes: conteudo.length });
    },
    getMessages: async () => [],
  },
  contact: {
    // @lid: o WhatsApp não diz se é salvo (isMyContact fica indefinido) e o número vem pelo getPnLidEntry
    get: async (id: string) => (id.endsWith("@lid") ? { formattedName: "Contato lid" } : { isMyContact: !id.startsWith("5521"), formattedName: `Contato ${id.slice(9, 13)}` }),
    getPnLidEntry: async (id: string) => (id === "123456789012345@lid" ? { phoneNumber: { _serialized: "5511999990001@c.us" } } : {}),
  },
  conn: { getStreamData: () => ({ mode: modoConexao }) },
};

// ---------------------------------------------------------------------------------------------

await import("../src/pagina.ts");
const { iniciarFluxos, retratoDoMotor, pararConversa, retomarConversa } = await import("../src/fluxos-aba.ts");
iniciarFluxos();

function chegar(conversa: string, texto: string, extra: Partial<Msg> = {}) {
  mostrar("cliente", conversa, texto);
  emitir({ id: { _serialized: `false_${conversa}_C${++n}`, fromMe: false, remote: conversa }, type: "chat", body: texto, t: Math.floor(Date.now() / 1000), isNewMsg: true, notifyName: "Cliente", ...extra });
}

(window as unknown as { marconFluxos: unknown }).marconFluxos = {
  chegar,
  dono(conversa: string, texto: string) {
    mostrar("dono", conversa, texto);
    emitir({ id: { _serialized: `true_${conversa}_D${++n}`, fromMe: true, remote: conversa }, type: "chat", body: texto, t: Math.floor(Date.now() / 1000), isNewMsg: true });
  },
  sistema(conversa: string, tipo: string) {
    emitir({ id: { _serialized: `false_${conversa}_S${++n}`, fromMe: false, remote: conversa }, type: tipo, body: "", t: Math.floor(Date.now() / 1000), isNewMsg: true });
  },
  conexao(modo: string) {
    modoConexao = modo;
  },
  status(texto: string) {
    emitir({ id: { _serialized: `false_status@broadcast_${++n}`, fromMe: false, remote: "status@broadcast" }, type: "chat", body: texto, t: Math.floor(Date.now() / 1000), isNewMsg: true, isStatusV3: true });
  },
  async ligar(v: boolean) {
    await armazenamentoFalso.local.set({ marcon_fluxos_ligados: v });
  },
  parar: (c: string) => pararConversa(c),
  retomar: (c: string) => retomarConversa(c),
  estado() {
    return {
      enviados: enviados.map((e) => ({ para: e.para, tipo: e.tipo, texto: e.texto, markIsRead: e.opcoes.markIsRead, em: e.em })),
      chamadasDaWaJs,
      motor: retratoDoMotor(),
      banco: banco.execucoes.map((x) => ({ conversa: x.conversa, estado: x.estado, motivo: x.motivo })),
      reservas: banco.reservas.length,
      pedidos: [...new Set(pedidos)],
    };
  },
};
