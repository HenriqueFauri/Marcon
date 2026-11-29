// Fluxos automáticos na aba do WhatsApp Web: liga o motor (motor.ts) às peças de verdade.
// - WhatsApp: a página (pagina.ts, mundo da página com a WA-JS) avisa as mensagens novas e envia;
// - banco: pedidos ao service worker, que fala com o Supabase com o login do dono;
// - estado: chrome.storage.local (sobrevive a recarregar a página);
// - relógio: Date.now e setTimeout.
// Só uma aba do WhatsApp roda o motor (trava do navegador, navigator.locks). Com o interruptor
// "Fluxos ligados" desligado, a página nem passa mensagens adiante.
import { Motor, type Conteudo, type EstadoGuardado, type FluxoAtivo, type MensagemRecebida, type PortaBanco, type PortaWhatsApp, type ResultadoEnvio } from "./motor.ts";
import { falarComPagina } from "./voz.ts";
import { paraOggOpus, codificaOpus } from "./ogg-opus.ts";
import { deBase64, paraBase64 } from "./base64.ts";
import type { ConteudoBruto } from "./fluxos-db.ts";
import type { PedidoMotor, Resposta, RetratoMotor } from "./mensagens.ts";
import { CHAVE_FLUXOS_LIGADOS } from "./ajustes.ts";

const CHAVE_ESTADO = "marcon_fluxos_estado";

function pedirAoSw<T>(p: PedidoMotor): Promise<Resposta<T>> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(p, (r: Resposta<T> | undefined) => {
        if (chrome.runtime.lastError || !r) resolve({ ok: false, erro: "sem-resposta" });
        else resolve(r);
      });
    } catch {
      resolve({ ok: false, erro: "extensao-atualizada" });
    }
  });
}

const whatsapp: PortaWhatsApp = {
  async enviar(conversa: string, c: Conteudo): Promise<ResultadoEnvio> {
    // envio espera a confirmação do servidor do WhatsApp: prazo maior
    const r = await falarComPagina("enviarAuto", { conversa, conteudo: c }, 90000);
    return r.ok ? { ok: true, id: r.idMensagem } : { ok: false, motivo: r.motivo };
  },
  async mensagensDesde(conversa: string, desde: number, idsDoMotor: string[]) {
    const r = await falarComPagina("mensagensDesde", { conversa, desde, ignorar: idsDoMotor }, 8000);
    // sem resposta da página, na dúvida o dono escreveu: pausa (nunca manda por cima)
    return r.ok ? { cliente: r.texto ?? null, dono: r.dono === true } : { cliente: null, dono: true };
  },
};

// Áudio da biblioteca (M4A, MP3) vira OGG/Opus aqui, como no painel; já em OGG vai direto
async function paraConteudo(c: ConteudoBruto | null): Promise<Conteudo | null> {
  if (!c) return null;
  if (c.tipo !== "voz") return c;
  if (c.mime === "audio/ogg") return c;
  if (!codificaOpus()) return null;
  try {
    const { ogg } = await paraOggOpus(deBase64(c.base64).buffer);
    return { tipo: "voz", base64: paraBase64(ogg), mime: "audio/ogg" };
  } catch {
    return null;
  }
}

const banco: PortaBanco = {
  async iniciar(e) {
    const r = await pedirAoSw<{ ok: true } | { ok: false; motivo: "repetido" | "ocupada" | "limite" | "desligado" | "erro" }>({ tipo: "motorIniciar", execucao: e });
    return r.ok ? r.dados : { ok: false, motivo: "erro" };
  },
  async atualizar(id, m) {
    await pedirAoSw({ tipo: "motorAtualizar", id, mudanca: m });
  },
  async reservarEnvio(e) {
    const r = await pedirAoSw<{ ok: true } | { ok: false; motivo: "limite-dia" | "limite-execucao" | "intervalo" | "parada" | "erro" }>({ tipo: "motorReservar", envio: e });
    return r.ok ? r.dados : { ok: false, motivo: "erro" };
  },
  async conteudo(no) {
    const r = await pedirAoSw<ConteudoBruto | null>({ tipo: "motorConteudo", no });
    return r.ok ? paraConteudo(r.dados) : null;
  },
};

const guardado = {
  async ler() {
    return ((await chrome.storage.local.get(CHAVE_ESTADO))[CHAVE_ESTADO] as EstadoGuardado | undefined) ?? null;
  },
  async gravar(e: EstadoGuardado) {
    await chrome.storage.local.set({ [CHAVE_ESTADO]: e });
  },
};

let motor: Motor | null = null;
let ligado = false;
let escutando = false;

function avisarMudanca() {
  if (!motor) return;
  const execs = motor.execucoes();
  void pedirAoSw({ tipo: "motorMudou", ligado, rodando: execs.filter((e) => e.estado !== "pausada").length, pausados: execs.filter((e) => e.estado === "pausada").length });
}

export function retratoDoMotor(): RetratoMotor {
  return {
    ativo: motor !== null,
    ligado,
    escutando,
    execucoes: (motor?.execucoes() ?? []).map((e) => ({
      conversa: e.conversa,
      nome: e.nome,
      fluxo: e.fluxoTitulo,
      estado: e.estado,
      passo: e.ultimoPasso,
      acordarEm: e.acordarEm,
      enviados: e.enviados,
      iniciadaEm: e.iniciadaEm,
    })),
    eventos: (motor?.eventos ?? []).slice(-20).reverse(),
  };
}

async function carregarFluxos(): Promise<FluxoAtivo[]> {
  const r = await pedirAoSw<FluxoAtivo[]>({ tipo: "motorFluxos" });
  return r.ok ? r.dados : [];
}

// A página só passa mensagens adiante quando o interruptor está ligado. Espera a WA-JS ficar pronta.
async function ajustarEscuta() {
  for (let i = 0; i < 90; i++) {
    const r = await falarComPagina("escutar", { ligado }, 5000);
    if (r.ok) {
      escutando = r.escutando === true;
      avisarMudanca();
      return;
    }
    await new Promise((ok) => setTimeout(ok, 2000));
  }
}

function aoMensagem(ev: MessageEvent) {
  const d = ev.data as { fonte?: string; evento?: string; mensagem?: MensagemRecebida } | undefined;
  if (ev.source !== window || d?.fonte !== "marcon-pagina" || d.evento !== "mensagem" || !d.mensagem || !motor) return;
  const m = d.mensagem;
  if (typeof m.conversa !== "string" || typeof m.texto !== "string" || typeof m.id !== "string") return;
  void motor.receber({ id: m.id, conversa: m.conversa, nome: String(m.nome ?? ""), texto: m.texto, deMim: m.deMim === true, salvo: m.salvo === true, em: Number(m.em) || 0, tipo: typeof m.tipo === "string" && m.tipo ? m.tipo : undefined });
}

async function rodarMotor() {
  ligado = ((await chrome.storage.local.get(CHAVE_FLUXOS_LIGADOS))[CHAVE_FLUXOS_LIGADOS] as boolean | undefined) === true;
  motor = new Motor(whatsapp, banco, guardado, { agora: () => Date.now(), agendar: (ms, fazer) => { const t = setTimeout(fazer, Math.min(ms, 2 ** 31 - 1)); return () => clearTimeout(t); } }, { aoMudar: avisarMudanca });
  await motor.abrir(ligado, ligado ? await carregarFluxos() : []);
  window.addEventListener("message", aoMensagem);
  await ajustarEscuta();
  // o dono mexeu no app: os fluxos ligados são lidos de novo a cada 2 minutos e no botão Atualizar
  setInterval(() => void recarregarFluxos(), 2 * 60 * 1000);
  // pausado há mais de um dia encerra, mesmo com a aba aberta por dias
  setInterval(() => void motor?.varrer(), 10 * 60 * 1000);
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area !== "local" || !(CHAVE_FLUXOS_LIGADOS in mudou)) return;
    void mudarLigado(mudou[CHAVE_FLUXOS_LIGADOS].newValue === true);
  });
  avisarMudanca();
}

async function mudarLigado(novo: boolean) {
  if (!motor || novo === ligado) return;
  ligado = novo;
  if (novo) motor.definirFluxos(await carregarFluxos());
  await motor.ligar(novo);
  await ajustarEscuta();
}

export async function recarregarFluxos() {
  if (motor && ligado) motor.definirFluxos(await carregarFluxos());
}

export async function pararConversa(conversa: string) {
  await motor?.parar(conversa);
}

export async function retomarConversa(conversa: string) {
  await motor?.retomar(conversa);
}

// Uma aba só roda o motor: as outras esperam a vez (fechou a primeira, a próxima assume e retoma)
export function iniciarFluxos() {
  if (window.top !== window) return;
  if (!navigator.locks?.request) {
    void rodarMotor();
    return;
  }
  void navigator.locks.request("marcon-fluxos-motor", () => rodarMotor().then(() => new Promise<void>(() => {})));
}
