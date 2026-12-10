// Roda no mundo da própria página do WhatsApp Web, junto da biblioteca WA-JS (wa.js, Apache 2.0), que
// expõe as funções internas do WhatsApp. Atende o script da extensão (conteudo.ts):
// 1) "conversa": nome e id da conversa aberta (para o painel mostrar para quem vai). Quando pedido, em
//    conversa individual, também o telefone e a última mensagem com conteúdo (sugestão de produto e
//    Vender). Fica no computador: nada disso vai a servidor.
// 2) "enviarVoz": envia UM áudio OGG/Opus como mensagem de voz na conversa aberta, só se ela ainda é a
//    mesma que o dono confirmou. Sem fila, sem atraso, sem "gravando" simulado.
// 3) Fluxos automáticos (desde a 0.6.0), só enquanto o interruptor "Fluxos ligados" do painel está
//    ligado: "escutar" passa cada mensagem nova ao motor (conteudo.ts) com o mínimo para as condições
//    (conversa, texto, se é minha, se o contato é salvo); "enviarAuto" manda UM texto, voz ou arquivo
//    na conversa que o motor pediu (só contato ou grupo; nunca status, lista ou canal) sem marcar a
//    conversa como lida; "mensagensDesde" diz se o cliente respondeu e se o dono escreveu enquanto a página estava fechada.
// Não guarda mensagens, não fala com servidor nenhum.
import { lerMensagensDesde, lidDoNumero, numeroDoLid, passaAdiante, salvoDoContato, type EntradaLid } from "./regras-aba.ts";

type ConteudoAuto =
  | { tipo: "texto"; texto: string }
  | { tipo: "voz"; base64: string; mime: string }
  | { tipo: "arquivo"; como: "image" | "video" | "document"; base64: string; mime: string; nome: string; legenda: string };

interface Pedido {
  fonte: "marcon-ext";
  id: string;
  acao: "conversa" | "enviarVoz" | "escutar" | "enviarAuto" | "mensagensDesde" | "conexao";
  conversa?: string;
  base64?: string;
  ligado?: boolean;
  conteudo?: ConteudoAuto;
  desde?: number;
  ignorar?: string[];
  detalhes?: boolean;
}

interface ChatWpp {
  id: { _serialized: string };
  formattedTitle?: string;
  name?: string;
  contact?: { formattedName?: string; pushname?: string };
}

interface MsgWpp {
  id: { _serialized: string; fromMe: boolean; remote: { _serialized?: string } | string };
  type?: string;
  body?: string;
  caption?: string;
  t?: number;
  isNewMsg?: boolean;
  isStatusV3?: boolean;
  notifyName?: string;
}

interface Wpp {
  isReady?: boolean;
  on?(evento: string, fazer: (m: MsgWpp) => void): void;
  chat: {
    getActiveChat(): ChatWpp | undefined;
    sendFileMessage(chatId: unknown, conteudo: string, opcoes: Record<string, unknown>): Promise<unknown>;
    sendTextMessage?(chatId: unknown, conteudo: string, opcoes: Record<string, unknown>): Promise<unknown>;
    getMessages?(chatId: string, opcoes: Record<string, unknown>): Promise<MsgWpp[]>;
  };
  contact?: {
    get(id: string): Promise<{ isMyContact?: boolean; formattedName?: string; pushname?: string } | undefined>;
    getPnLidEntry?(id: string): Promise<EntradaLid | undefined>;
  };
  conn?: { getStreamData?(): { mode?: string } | undefined };
}

const pnDoLid = new Map<string, string>();
const lidDoPn = new Map<string, string>();

// O @lid de um número@c.us (getPnLidEntry aceita os dois). Só guarda o que o WhatsApp deu.
async function lidDa(w: Wpp, conversa: string): Promise<string | undefined> {
  if (!lidDoPn.has(conversa)) {
    const lid = lidDoNumero(await w.contact?.getPnLidEntry?.(conversa).catch(() => undefined));
    if (lid) lidDoPn.set(conversa, lid);
  }
  return lidDoPn.get(conversa);
}

// A mesma pessoa aparece como número@c.us ou como @lid: a chave é o número quando dá para saber
// Só guarda o número que o WhatsApp deu; sem ele (erro ou ainda não sabe), pergunta de novo na próxima
// mensagem. O motor acha a execução pelas duas formas (chave e conversa).
async function chaveDa(w: Wpp, conversa: string, entrada?: EntradaLid): Promise<string> {
  if (!conversa.endsWith("@lid")) return conversa;
  if (!pnDoLid.has(conversa)) {
    const pn = numeroDoLid(entrada ?? (await w.contact?.getPnLidEntry?.(conversa).catch(() => undefined)));
    if (pn) pnDoLid.set(conversa, pn);
  }
  return pnDoLid.get(conversa) ?? conversa;
}

const LIMITE_BASE64 = 8 * 1024 * 1024; // ~6 MB de áudio: bem acima de 2 minutos em Opus
const LIMITE_ARQUIVO_BASE64 = 23 * 1024 * 1024; // vídeo de 16 MB em base64
// as mesmas regras de tipoDaConversa (src/lib/fluxos.ts), repetidas porque esta página não importa nada
const CONTATO = /^[0-9]{5,20}@(c\.us|lid)$/;
const GRUPO = /^[0-9]{5,20}(-[0-9]{5,20})?@g\.us$/;
const MIME = /^[a-z]+\/[\w.+-]+$/;

function wpp(): Wpp | null {
  const w = (window as unknown as { WPP?: Wpp }).WPP;
  return w && w.isReady ? w : null;
}

function nomeDa(chat: ChatWpp): string {
  return (chat.formattedTitle || chat.name || chat.contact?.formattedName || chat.contact?.pushname || "Conversa sem nome").slice(0, 80);
}

// telefone (só dígitos) e última mensagem com conteúdo de uma conversa individual
async function detalhesDa(w: Wpp, id: string) {
  const chave = await chaveDa(w, id);
  const numero = chave.endsWith("@c.us") ? chave.slice(0, -5) : null;
  const lista = await w.chat.getMessages?.(id, { count: 10 }).catch(() => null);
  const m = [...(lista ?? [])].reverse().find((x) => x?.id && passaAdiante(x.type, false));
  return { numero, ultima: m ? { id: String(m.id._serialized ?? ""), deMim: m.id.fromMe === true, texto: textoDa(m) } : null };
}

// o WhatsApp avisa a troca de conversa; o script da aba também olha de tempos em tempos, de reserva
let avisoDeTroca = false;
function avisarTroca(w: Wpp) {
  if (avisoDeTroca || typeof w.on !== "function") return;
  avisoDeTroca = true;
  const mudou = () => window.postMessage({ fonte: "marcon-pagina", evento: "conversa" }, location.origin);
  w.on("chat.active_chat", mudou);
  w.on("chat.new_message", mudou);
}

let enviando = false;
let escutando = false;
let registrado = false;

function idDaConversa(m: MsgWpp): string {
  const r = m.id?.remote;
  return typeof r === "string" ? r : String(r?._serialized ?? "");
}

function textoDa(m: MsgWpp): string {
  // no texto puro vem o corpo; na foto, vídeo e documento, a legenda (o corpo da mídia é a miniatura)
  const t = m.type === "chat" ? m.body : m.caption;
  return typeof t === "string" ? t.slice(0, 2000) : "";
}

async function avisarMensagem(w: Wpp, m: MsgWpp) {
  if (!escutando || !m?.id || m.isNewMsg === false) return;
  const conversa = idDaConversa(m);
  // status, listas de transmissão e canais nem saem daqui
  if (m.isStatusV3 || !(CONTATO.test(conversa) || GRUPO.test(conversa))) return;
  const deMim = m.id.fromMe === true;
  // do cliente, só mensagem de conteúdo; minha, tudo menos aviso do sistema (para pausar sempre)
  if (!passaAdiante(m.type, deMim)) return;
  // null = não deu para saber (contato @lid sem agenda, WhatsApp não respondeu): o motor trata como dúvida
  let salvo: boolean | null = null;
  let nome = typeof m.notifyName === "string" ? m.notifyName : "";
  const entrada = conversa.endsWith("@lid") ? await w.contact?.getPnLidEntry?.(conversa).catch(() => undefined) : undefined;
  if (!deMim && CONTATO.test(conversa)) {
    const c = await w.contact?.get(conversa).catch(() => undefined);
    salvo = salvoDoContato(conversa, c, entrada);
    nome = c?.formattedName || c?.pushname || nome;
  }
  const chave = CONTATO.test(conversa) ? await chaveDa(w, conversa, entrada) : conversa;
  // conversa em número: o @lid da mesma pessoa vai junto, como apelido (o motor acha a execução por ele)
  const apelido = conversa.endsWith("@c.us") ? await lidDa(w, conversa) : undefined;
  window.postMessage(
    {
      fonte: "marcon-pagina",
      evento: "mensagem",
      mensagem: { id: String(m.id._serialized ?? ""), conversa, chave, apelido, nome: nome.slice(0, 80), texto: textoDa(m), deMim, salvo, em: (Number(m.t) || 0) * 1000, tipo: String(m.type ?? "") },
    },
    location.origin,
  );
}

function idDoEnvio(r: unknown): string | undefined {
  const id = (r as { id?: unknown } | null)?.id;
  return typeof id === "string" ? id : undefined;
}

async function enviarAuto(w: Wpp, conversa: string, c: ConteudoAuto): Promise<Record<string, unknown>> {
  // sem marcar como lida: o dono continua vendo a conversa como não lida; sem "digitando" simulado
  const comum = { markIsRead: false, delay: 0, createChat: false };
  if (c.tipo === "texto") {
    if (typeof c.texto !== "string" || !c.texto.trim() || c.texto.length > 4000 || !w.chat.sendTextMessage) return { ok: false, motivo: "invalido" };
    return { ok: true, idMensagem: idDoEnvio(await w.chat.sendTextMessage(conversa, c.texto, comum)) };
  }
  if (typeof c.base64 !== "string" || c.base64.length === 0 || c.base64.length > LIMITE_ARQUIVO_BASE64 || !MIME.test(String(c.mime))) {
    return { ok: false, motivo: "invalido" };
  }
  if (c.tipo === "voz") {
    const r = await w.chat.sendFileMessage(conversa, `data:audio/ogg;base64,${c.base64}`, { ...comum, type: "audio", isPtt: true, waveform: true, mimetype: "audio/ogg; codecs=opus" });
    return { ok: true, idMensagem: idDoEnvio(r) };
  }
  if (c.como !== "image" && c.como !== "video" && c.como !== "document") return { ok: false, motivo: "invalido" };
  const r = await w.chat.sendFileMessage(conversa, `data:${c.mime};base64,${c.base64}`, {
    ...comum,
    type: c.como,
    mimetype: c.mime,
    filename: String(c.nome ?? "arquivo").slice(0, 120),
    caption: c.legenda ? String(c.legenda).slice(0, 1000) : undefined,
  });
  return { ok: true, idMensagem: idDoEnvio(r) };
}

window.addEventListener("message", async (ev: MessageEvent) => {
  const p = ev.data as Pedido | undefined;
  if (ev.source !== window || !p || p.fonte !== "marcon-ext" || typeof p.id !== "string") return;
  // o id do pedido vai por último: nada da resposta pode trocá-lo
  const responder = (r: Record<string, unknown>) => window.postMessage({ ...r, fonte: "marcon-pagina", id: p.id }, location.origin);

  const w = wpp();
  if (!w) return responder({ ok: false, motivo: "carregando" });
  try {
    if (p.acao === "conexao") {
      // "MAIN" = conectada; "CONFLICT" = outra aba usou "Usar aqui"
      const modo = w.conn?.getStreamData?.()?.mode;
      return responder({ ok: true, modo: typeof modo === "string" ? modo : "desconhecido" });
    }
    if (p.acao === "escutar") {
      escutando = p.ligado === true;
      if (escutando && !registrado && typeof w.on === "function") {
        registrado = true;
        w.on("chat.new_message", (m) => void avisarMensagem(w, m).catch(() => {}));
      }
      return responder({ ok: true, escutando });
    }
    if (p.acao === "enviarAuto") {
      const conversa = String(p.conversa ?? "");
      if (!escutando) return responder({ ok: false, motivo: "desligado" });
      // outra aba usou "Usar aqui" (ou a conexão caiu): esta aba não envia
      // sem saber o modo da conexão, também não envia (falha fechada, igual ao motor)
      if (w.conn?.getStreamData?.()?.mode !== "MAIN") return responder({ ok: false, motivo: "desconectado" });
      if (!(CONTATO.test(conversa) || GRUPO.test(conversa)) || !p.conteudo) return responder({ ok: false, motivo: "invalido" });
      return responder(await enviarAuto(w, conversa, p.conteudo));
    }
    if (p.acao === "mensagensDesde") {
      const conversa = String(p.conversa ?? "");
      const desde = Number(p.desde) || 0;
      const ignorar = new Set(Array.isArray(p.ignorar) ? p.ignorar.map(String) : []);
      if (!CONTATO.test(conversa) && !GRUPO.test(conversa)) return responder({ ok: true, texto: null, dono: false });
      // falha fechada: sem conseguir ler a conversa, não dá para dizer que o dono não escreveu
      if (!w.chat.getMessages) return responder({ ok: false, motivo: "sem-leitura" });
      let lista: MsgWpp[];
      try {
        lista = await w.chat.getMessages(conversa, { count: 30 });
      } catch {
        return responder({ ok: false, motivo: "sem-leitura" });
      }
      const visto = lerMensagensDesde(lista, desde, ignorar);
      if (!visto) return responder({ ok: false, motivo: "sem-leitura" });
      return responder({ ok: true, texto: visto.cliente ? textoDa(visto.cliente as MsgWpp) : null, dono: visto.dono });
    }

    const chat = w.chat.getActiveChat();
    if (p.acao === "conversa") {
      avisarTroca(w);
      if (!chat) return responder({ ok: true, conversa: null });
      const id = chat.id._serialized;
      const detalhes = p.detalhes === true && CONTATO.test(id) ? await detalhesDa(w, id) : {};
      return responder({ ok: true, conversa: { id, nome: nomeDa(chat), ...detalhes } });
    }
    if (p.acao === "enviarVoz") {
      if (!chat) return responder({ ok: false, motivo: "sem-conversa" });
      if (chat.id._serialized !== p.conversa) return responder({ ok: false, motivo: "conversa-mudou" });
      if (typeof p.base64 !== "string" || p.base64.length === 0 || p.base64.length > LIMITE_BASE64) {
        return responder({ ok: false, motivo: "audio-invalido" });
      }
      // um envio por vez: um segundo clique enquanto o primeiro vai não manda outro
      if (enviando) return responder({ ok: false, motivo: "ocupado" });
      enviando = true;
      try {
        await w.chat.sendFileMessage(chat.id, `data:audio/ogg;base64,${p.base64}`, {
          type: "audio",
          isPtt: true,
          waveform: true,
          mimetype: "audio/ogg; codecs=opus",
          delay: 0, // nunca "gravando..." simulado antes de mandar
        });
      } finally {
        enviando = false;
      }
      return responder({ ok: true });
    }
  } catch (e) {
    return responder({ ok: false, motivo: "erro", detalhe: String((e as Error)?.message ?? e).slice(0, 200) });
  }
});

// módulo (a simulação importa este arquivo); no build vira um script comum
export {};
