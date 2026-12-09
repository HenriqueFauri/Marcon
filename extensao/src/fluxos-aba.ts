// Fluxos automáticos na aba do WhatsApp Web: liga o motor (motor.ts) às peças de verdade.
// - WhatsApp: a página (pagina.ts, mundo da página com a WA-JS) avisa as mensagens novas e envia;
// - banco: pedidos ao service worker, que fala com o Supabase com o login do dono;
// - estado: chrome.storage.local (sobrevive a recarregar a página);
// - relógio: Date.now e setTimeout.
// Só uma aba do WhatsApp roda o motor (trava do navegador, navigator.locks). Com o interruptor
// "Fluxos ligados" desligado, a página só passa mensagens adiante enquanto houver fluxo iniciado à mão.
import { Motor, type Conteudo, type EstadoGuardado, type FluxoAtivo, type MensagemRecebida, type PortaBanco, type PortaWhatsApp, type ResultadoEnvio } from "./motor.ts";
import { falarComPagina } from "./voz.ts";
import { paraOggOpus, codificaOpus } from "./ogg-opus.ts";
import { deBase64, paraBase64 } from "./base64.ts";
import type { ConteudoBruto } from "./fluxos-db.ts";
import type { PedidoMotor, Resposta, RetratoMotor } from "./mensagens.ts";
import { CHAVE_FLUXOS_LIGADOS } from "./ajustes.ts";
import { tentarSemDesistir, vistoDaPagina } from "./regras-aba.ts";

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
  async conectada() {
    return (await modoDaPagina()) === "MAIN";
  },
  async mensagensDesde(conversa: string, desde: number, idsDoMotor: string[]) {
    const r = await falarComPagina("mensagensDesde", { conversa, desde, ignorar: idsDoMotor }, 8000);
    // sem resposta da página, na dúvida o dono escreveu: pausa (nunca manda por cima)
    return vistoDaPagina(r);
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
// o último pedido de escuta que a página aceitou
let escutaPedida = false;

// a página escuta com o geral ligado ou enquanto houver fluxo iniciado à mão
const precisaEscutar = () => ligado || !!motor?.execucoes().some((e) => e.manual);

function avisarMudanca() {
  if (!motor) return;
  const execs = motor.execucoes();
  if (precisaEscutar() !== escutaPedida) void ajustarEscuta();
  void pedirAoSw({ tipo: "motorMudou", ligado, rodando: execs.filter((e) => e.estado !== "pausada").length, pausados: execs.filter((e) => e.estado === "pausada").length });
}

export function retratoDoMotor(): RetratoMotor {
  return {
    ativo: motor !== null,
    ligado,
    escutando,
    conexao: modoConexao,
    execucoes: (motor?.execucoes() ?? []).map((e) => ({
      conversa: e.conversa,
      nome: e.nome,
      fluxo: e.fluxoTitulo,
      estado: e.estado,
      passo: e.ultimoPasso,
      acordarEm: e.acordarEm,
      enviados: e.enviados,
      iniciadaEm: e.iniciadaEm,
      manual: e.manual === true,
    })),
    eventos: (motor?.eventos ?? []).slice(-20).reverse(),
  };
}

async function carregarFluxos(): Promise<FluxoAtivo[]> {
  const r = await pedirAoSw<FluxoAtivo[]>({ tipo: "motorFluxos" });
  return r.ok ? r.dados : [];
}

// A página só passa mensagens adiante com o interruptor ligado ou com fluxo iniciado à mão rodando.
// Espera a WA-JS ficar pronta, sem desistir: tenta de novo com espera crescente (2 s, 4 s... até 1
// minuto). Um ajuste por vez: pedido que chega no meio refaz no fim, com o valor de então.
let ajustando = false;
let reajustar = false;
async function ajustarEscuta() {
  if (ajustando) {
    reajustar = true;
    return;
  }
  ajustando = true;
  try {
    do {
      reajustar = false;
      const quer = precisaEscutar();
      await tentarSemDesistir(
        async () => {
          const r = await falarComPagina("escutar", { ligado: quer }, 5000);
          if (r.ok) {
            escutando = r.escutando === true;
            escutaPedida = quer;
            avisarMudanca();
          }
          return r.ok;
        },
        (ms) => new Promise((ok) => setTimeout(ok, ms)),
        () => motor !== null,
      );
    } while (reajustar);
  } finally {
    ajustando = false;
  }
}

function aoMensagem(ev: MessageEvent) {
  const d = ev.data as { fonte?: string; evento?: string; mensagem?: MensagemRecebida } | undefined;
  if (ev.source !== window || d?.fonte !== "marcon-pagina" || d.evento !== "mensagem" || !d.mensagem || !motor) return;
  const m = d.mensagem;
  if (typeof m.conversa !== "string" || typeof m.texto !== "string" || typeof m.id !== "string") return;
  void motor.receber({
    id: m.id,
    conversa: m.conversa,
    chave: typeof m.chave === "string" && m.chave ? m.chave : undefined,
    nome: String(m.nome ?? ""),
    texto: m.texto,
    deMim: m.deMim === true,
    // sem certeza vira null: o motor só dispara se o Iniciar vale para salvos e não salvos
    salvo: m.salvo === true ? true : m.salvo === false ? false : null,
    em: Number(m.em) || 0,
    tipo: typeof m.tipo === "string" && m.tipo ? m.tipo : undefined,
  });
}

let ouvintesPostos = false;
let modoConexao = "desconhecido";
const espere = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function modoDaPagina(): Promise<string> {
  const r = await falarComPagina("conexao", {}, 5000);
  modoConexao = r.ok ? (r.modo ?? "desconhecido") : "desconhecido";
  return modoConexao;
}

// Roda o motor nesta aba até ela perder o WhatsApp para outra aba ("Usar aqui" lá: modo CONFLICT).
// Aí fecha o motor SEM encerrar nada e devolve a vez: a outra aba assume com o mesmo estado guardado.
async function rodarMotor(): Promise<void> {
  ligado = ((await chrome.storage.local.get(CHAVE_FLUXOS_LIGADOS))[CHAVE_FLUXOS_LIGADOS] as boolean | undefined) === true;
  motor = new Motor(whatsapp, banco, guardado, { agora: () => Date.now(), agendar: (ms, fazer) => { const t = setTimeout(fazer, Math.min(ms, 2 ** 31 - 1)); return () => clearTimeout(t); } }, { aoMudar: avisarMudanca });
  await motor.abrir(ligado, ligado ? await carregarFluxos() : []);
  if (!ouvintesPostos) {
    ouvintesPostos = true;
    window.addEventListener("message", aoMensagem);
    // o dono mexeu no app: os fluxos ligados são lidos de novo a cada 2 minutos, ao voltar para a aba e no botão Atualizar
    setInterval(() => void recarregarFluxos(), 2 * 60 * 1000);
    let ultimaVolta = 0;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      const agora = Date.now();
      if (agora - ultimaVolta < 5000) return;
      ultimaVolta = agora;
      void recarregarFluxos();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    // pausado há mais de um dia encerra, mesmo com a aba aberta por dias; e o estado do "Fluxos ligados"
    // é informado de novo à conta (o app só mostra Sim ou Não com informação recente)
    setInterval(() => {
      void motor?.varrer();
      avisarMudanca();
    }, 10 * 60 * 1000);
    chrome.storage.onChanged.addListener((mudou, area) => {
      if (area !== "local" || !(CHAVE_FLUXOS_LIGADOS in mudou)) return;
      void mudarLigado(mudou[CHAVE_FLUXOS_LIGADOS].newValue === true);
    });
  }
  void ajustarEscuta();
  avisarMudanca();
  let emConflito = 0;
  for (;;) {
    await espere(15000);
    emConflito = (await modoDaPagina()) === "CONFLICT" ? emConflito + 1 : 0;
    if (emConflito >= 2) break;
  }
  motor.fecharSemEncerrar();
  motor = null;
  escutando = false;
  escutaPedida = false;
  await falarComPagina("escutar", { ligado: false }, 5000);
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

// Início à mão: só esta aba, a que roda o motor. A escuta liga sozinha (avisarMudanca confere).
export async function dispararManual(f: FluxoAtivo, conversa: string, nome: string): Promise<{ ok: true } | { ok: false; motivo: string }> {
  if (!motor) return { ok: false, motivo: "sem-motor" };
  const r = await motor.iniciarManual(f, { conversa, nome });
  if (r.ok) void ajustarEscuta();
  return r;
}

export async function pararConversa(conversa: string) {
  await motor?.parar(conversa);
}

export async function retomarConversa(conversa: string) {
  await motor?.retomar(conversa);
}

// Uma aba só roda o motor (navigator.locks): as outras esperam a vez. Fechou a aba ou ela perdeu o
// WhatsApp para outra, a vez passa e quem assume retoma pelo estado guardado.
export function iniciarFluxos() {
  if (window.top !== window) return;
  void (async () => {
    for (;;) {
      if (navigator.locks?.request) await navigator.locks.request("marcon-fluxos-motor", () => rodarMotor());
      else await rodarMotor();
      // perdeu a vez: só pede de novo quando esta aba voltar a ser a conectada
      while ((await modoDaPagina()) !== "MAIN") await espere(15000);
    }
  })();
}
