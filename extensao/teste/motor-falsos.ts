// Peças falsas para rodar o motor dos fluxos sem navegador: relógio que anda quando o teste manda,
// WhatsApp que conta os envios (e devolve o eco da própria mensagem, como o WhatsApp de verdade),
// banco em memória com as mesmas travas da migration 0079 e estado guardado em memória (sobrevive
// a "recarregar a página": basta criar outro Motor com o mesmo guardado).
import { Motor, type Conteudo, type EstadoGuardado, type MensagemRecebida, type Opcoes, type PortaBanco, type PortaEstado, type PortaWhatsApp, type Relogio } from "../src/motor.ts";
import { LIMITE_ENVIOS_DIA, LIMITE_ENVIOS_EXECUCAO, type Grafo, type No } from "../../src/lib/fluxos.ts";

// uma volta do laço de eventos: o que as portas falsas gastam por chamada (como uma ida à rede)
export const tique = () => new Promise<void>((r) => setImmediate(r));

// deixa tudo que está pendente terminar (as cadeias de promessas do motor e das portas)
export async function esvaziar() {
  for (let i = 0; i < 400; i++) await tique();
}

export class RelogioFalso implements Relogio {
  t: number;
  private fila: { em: number; fazer: () => void; id: number }[] = [];
  private seq = 0;
  constructor(inicio = Date.UTC(2026, 10, 30, 15, 0, 0)) {
    this.t = inicio; // segunda, 12:00 em Brasília
  }
  agora() {
    return this.t;
  }
  agendar(ms: number, fazer: () => void) {
    const id = ++this.seq;
    this.fila.push({ em: this.t + Math.max(0, ms), fazer, id });
    return () => {
      this.fila = this.fila.filter((x) => x.id !== id);
    };
  }
  pendentes() {
    return this.fila.length;
  }
  async passar(ms: number) {
    const alvo = this.t + ms;
    await esvaziar();
    for (;;) {
      this.fila.sort((a, b) => a.em - b.em || a.id - b.id);
      const prox = this.fila[0];
      if (!prox || prox.em > alvo) break;
      this.fila.shift();
      this.t = Math.max(this.t, prox.em);
      prox.fazer();
      await esvaziar();
    }
    this.t = alvo;
    await esvaziar();
  }
}

export interface EnvioFalso {
  em: number;
  conversa: string;
  conteudo: Conteudo;
  id: string;
}

export class WhatsAppFalso implements PortaWhatsApp {
  envios: EnvioFalso[] = [];
  falhar = false;
  respostasGuardadas = new Map<string, string>();
  eco: ((m: MensagemRecebida) => void) | null = null;
  aoComecar: ((conversa: string) => void) | null = null; // a simulação fecha a página bem aqui, às vezes
  latencia = 1; // voltas do laço que o envio leva
  conectadaValor = true; // modo MAIN da WA-JS
  perguntasDeConexao = 0;
  async conectada() {
    this.perguntasDeConexao++;
    await tique();
    return this.conectadaValor;
  }
  private n = 0;
  private relogio: RelogioFalso;
  constructor(relogio: RelogioFalso) {
    this.relogio = relogio;
  }
  async enviar(conversa: string, conteudo: Conteudo) {
    this.aoComecar?.(conversa);
    for (let i = 0; i < this.latencia; i++) await tique();
    if (this.falhar) return { ok: false as const, motivo: "erro" };
    const id = `true_${conversa}_M${++this.n}`;
    this.envios.push({ em: this.relogio.agora(), conversa, conteudo, id });
    // o WhatsApp avisa da própria mensagem enviada, como o chat.new_message
    this.eco?.({ id, conversa, nome: "", texto: conteudo.tipo === "texto" ? conteudo.texto : conteudo.tipo === "arquivo" ? conteudo.legenda : "", deMim: true, salvo: true, em: this.relogio.agora(), tipo: conteudo.tipo === "texto" ? "chat" : conteudo.tipo === "voz" ? "ptt" : conteudo.como });
    return { ok: true as const, id };
  }
  donoEscreveuFechado = new Set<string>();
  async mensagensDesde(conversa: string) {
    return { cliente: this.respostasGuardadas.get(conversa) ?? null, dono: this.donoEscreveuFechado.has(conversa) };
  }
  textos(conversa?: string) {
    return this.envios.filter((e) => !conversa || e.conversa === conversa).map((e) => (e.conteudo.tipo === "texto" ? e.conteudo.texto : `[${e.conteudo.tipo}]`));
  }
}

interface ExecFalsa {
  id: string;
  fluxoId: string;
  conversa: string;
  chave?: string;
  estado: string;
  iniciadaEm: number;
  no: string | null;
  motivo: string | null;
}

// Mesmas travas do banco (0079), para o motor conversar com algo que recusa como o de verdade
export class BancoFalso implements PortaBanco {
  execucoes: ExecFalsa[] = [];
  reservas: { execucaoId: string; noId: string; em: number }[] = [];
  private diaDosEnvios = -1;
  private _enviosHoje = 0;
  get enviosHoje() {
    return this.diaDosEnvios === this.diaAgora() ? this._enviosHoje : 0;
  }
  set enviosHoje(n: number) {
    this.diaDosEnvios = this.diaAgora();
    this._enviosHoje = n;
  }
  private diaAgora() {
    return Math.floor((this.relogio.agora() - 3 * 3600e3) / 86400e3);
  }
  limiteDia = LIMITE_ENVIOS_DIA;
  reinicioHoras = new Map<string, number>();
  ativos = new Set<string>();
  apagados = new Set<string>(); // ids de mídia ou resposta que não existem mais
  cairRede = false;
  private relogio: RelogioFalso;
  constructor(relogio: RelogioFalso) {
    this.relogio = relogio;
  }
  async iniciar(e: { id: string; fluxoId: string; conversa: string; chave?: string }) {
    await tique();
    if (this.cairRede) return { ok: false as const, motivo: "erro" as const };
    if (!this.ativos.has(e.fluxoId)) return { ok: false as const, motivo: "desligado" as const };
    if (this.execucoes.some((x) => (x.chave ?? x.conversa) === (e.chave ?? e.conversa) && ["rodando", "esperando", "aguardando", "pausada"].includes(x.estado))) return { ok: false as const, motivo: "ocupada" as const };
    const h = this.reinicioHoras.get(e.fluxoId) ?? 24;
    if (this.execucoes.some((x) => x.fluxoId === e.fluxoId && (x.chave ?? x.conversa) === (e.chave ?? e.conversa) && x.iniciadaEm > this.relogio.agora() - h * 3600e3))
      return { ok: false as const, motivo: "repetido" as const };
    this.execucoes.push({ id: e.id, fluxoId: e.fluxoId, conversa: e.conversa, chave: e.chave, estado: "rodando", iniciadaEm: this.relogio.agora(), no: null, motivo: null });
    return { ok: true as const };
  }
  async atualizar(id: string, m: { estado: string; no: string | null; motivo?: string | null }) {
    await tique();
    const x = this.execucoes.find((e) => e.id === id);
    if (!x || ["concluida", "interrompida", "erro"].includes(x.estado)) return;
    x.estado = m.estado;
    x.no = m.no;
    if (m.motivo !== undefined) x.motivo = m.motivo;
  }
  // o teste segura a resposta da reserva (banco lento) e solta quando quiser
  segurarReserva: Promise<void> | null = null;
  reservaComecou: (() => void) | null = null;
  async reservarEnvio(e: { execucaoId: string; noId: string }) {
    await tique();
    if (this.segurarReserva) {
      this.reservaComecou?.();
      await this.segurarReserva;
    }
    if (this.cairRede) return { ok: false as const, motivo: "erro" as const };
    const x = this.execucoes.find((y) => y.id === e.execucaoId);
    if (!x || !["rodando", "esperando", "aguardando"].includes(x.estado)) return { ok: false as const, motivo: "parada" as const };
    if (this.reservas.filter((r) => r.execucaoId === e.execucaoId).length >= LIMITE_ENVIOS_EXECUCAO) return { ok: false as const, motivo: "limite-execucao" as const };
    if (this.enviosHoje >= this.limiteDia) return { ok: false as const, motivo: "limite-dia" as const };
    const ultimo = this.reservas.at(-1);
    if (ultimo && this.relogio.agora() - ultimo.em < 2000) return { ok: false as const, motivo: "intervalo" as const };
    this.enviosHoje += 1;
    this.reservas.push({ execucaoId: e.execucaoId, noId: e.noId, em: this.relogio.agora() });
    return { ok: true as const };
  }
  segurarConteudo: Promise<void> | null = null;
  conteudoComecou: (() => void) | null = null;
  async conteudo(no: No): Promise<Conteudo | null> {
    await tique();
    if (this.segurarConteudo) {
      this.conteudoComecou?.();
      await this.segurarConteudo;
    }
    switch (no.tipo) {
      case "texto":
        return { tipo: "texto", texto: no.dados.texto.replace("{negocio}", "Loja Teste") };
      case "resposta":
        return this.apagados.has(no.dados.respostaId) ? null : { tipo: "texto", texto: `resposta ${no.dados.respostaId.slice(0, 4)}` };
      case "audio":
        return this.apagados.has(no.dados.midiaId) ? null : { tipo: "voz", base64: "T2dnUw==", mime: "audio/ogg" };
      case "midia":
      case "documento":
        return this.apagados.has(no.dados.midiaId)
          ? null
          : { tipo: "arquivo", como: no.tipo === "midia" ? "image" : "document", base64: "AA==", mime: no.tipo === "midia" ? "image/jpeg" : "application/pdf", nome: "arquivo", legenda: no.dados.legenda };
      case "produto":
        return { tipo: "texto", texto: "*Produto*\nR$ 10,00\nDisponível" };
      default:
        return null;
    }
  }
  estadoDa(conversa: string) {
    return this.execucoes.filter((x) => x.conversa === conversa).at(-1)?.estado;
  }
}

export class GuardadoFalso implements PortaEstado {
  valor: EstadoGuardado | null = null;
  async ler() {
    return this.valor ? structuredClone(this.valor) : null;
  }
  async gravar(e: EstadoGuardado) {
    this.valor = structuredClone(e);
  }
}

export function montar(opcoes: Opcoes = {}) {
  const relogio = new RelogioFalso();
  const wa = new WhatsAppFalso(relogio);
  const banco = new BancoFalso(relogio);
  const guardado = new GuardadoFalso();
  let n = 0;
  const criar = () => {
    const m = new Motor(wa, banco, guardado, relogio, { sorteio: () => 0, novoId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, ...opcoes });
    wa.eco = (msg) => void m.receber(msg);
    return m;
  };
  return { relogio, wa, banco, guardado, criar };
}

export function msgCliente(relogio: RelogioFalso, texto: string, conversa = "5511999990001@c.us", extra: Partial<MensagemRecebida> = {}): MensagemRecebida {
  return { id: `false_${conversa}_${Math.random().toString(36).slice(2)}`, conversa, nome: "Cliente", texto, deMim: false, salvo: true, em: relogio.agora(), tipo: "chat", ...extra };
}

export function msgMinha(relogio: RelogioFalso, texto: string, conversa = "5511999990001@c.us"): MensagemRecebida {
  return { id: `true_${conversa}_dono${Math.random().toString(36).slice(2)}`, conversa, nome: "", texto, deMim: true, salvo: true, em: relogio.agora(), tipo: "chat" };
}

// Monta um grafo em linha a partir de uma lista curta: [tipo, dados] encadeados a partir do Iniciar
export function emLinha(iniciar: Partial<Extract<No, { tipo: "iniciar" }>["dados"]>, ...passos: [No["tipo"], Record<string, unknown>][]): Grafo {
  const nos: No[] = [
    { id: "ini", tipo: "iniciar", x: 0, y: 0, dados: { regras: [{ modo: "contem", texto: "preco" }], salvos: true, naoSalvos: true, grupos: false, dias: [0, 1, 2, 3, 4, 5, 6], de: "00:00", ate: "23:59", ...iniciar } },
  ];
  passos.forEach(([tipo, dados], i) => nos.push({ id: `p${i + 1}`, tipo, x: 0, y: (i + 1) * 100, dados } as unknown as No));
  const ligacoes = nos.slice(1).map((n, i) => ({ id: `l${i + 1}`, de: nos[i].id, saida: "proximo", para: n.id }));
  return { versao: 1, nos, ligacoes };
}
