// Motor dos fluxos automáticos. Roda no script da aba do WhatsApp Web (conteudo.ts liga as peças), mas
// não conhece Chrome, WA-JS nem Supabase: recebe tudo por portas (WhatsApp, banco, estado guardado e
// relógio). Assim os testes rodam o mesmo motor contra um WhatsApp falso e um relógio falso.
//
// Regras (travas pedidas pelo dono, 29/11/2026):
// - começa sozinho só com o interruptor geral "Fluxos ligados"; à mão (iniciarManual), com confirmação do
//   dono, roda mesmo com o geral desligado. Desligar o interruptor (ligar(false)) para TUDO. Sempre com o
//   fluxo ligado no app e válido (validarGrafo);
// - uma execução por vez por conversa; o mesmo fluxo não recomeça para o mesmo contato antes do
//   intervalo do fluxo (padrão 24 h), conferido aqui e no banco;
// - o dono escrever na conversa pausa a execução daquela conversa;
// - intervalo mínimo entre envios da conta (aqui e no banco) e limites do dia e por execução (banco);
// - nunca em status, lista de transmissão ou canal; grupo só se o Iniciar ligou grupos de propósito;
// - cada envio é registrado no banco ANTES de sair. Depois de recarregar a página, envio que estava no
//   meio encerra a execução (nunca reenvia); espera e aguardo retomam se não passou tempo demais.
import {
  ESTADOS_ATIVOS,
  INTERVALO_ENVIOS_PADRAO_S,
  LIMITE_ENVIOS_EXECUCAO,
  LIMITE_PASSOS_EXECUCAO,
  ROTULO_NO,
  bateIniciar,
  caminhoSorteado,
  ehEnvio,
  formatarDuracao,
  ehAvisoDoSistema,
  ehMensagemDeConteudo,
  lerGrafo,
  normalizarTexto,
  proximoNo,
  saidaDaResposta,
  segundosDaEspera,
  tipoDaConversa,
  validarGrafo,
  type EstadoExecucao,
  type Grafo,
  type No,
  type TipoEnvio,
} from "../../src/lib/fluxos.ts";

// ---------------------------------------------------------------------------------------------
// Portas

export interface MensagemRecebida {
  id: string;
  conversa: string;
  // a mesma pessoa pode aparecer como número@c.us ou como @lid: a página manda a chave única
  // (o número quando dá para saber); sem ela, vale a própria conversa
  chave?: string;
  // o @lid da mesma pessoa quando a conversa é número@c.us (a página manda quando o WhatsApp sabe)
  apelido?: string;
  nome: string;
  texto: string;
  deMim: boolean;
  salvo: boolean | null; // null = não deu para saber
  em: number; // ms
  tipo?: string; // "chat", "ptt", "image", "video", "document", "sticker"... (o eco do envio é reconhecido por ele)
}

export type Conteudo =
  | { tipo: "texto"; texto: string }
  | { tipo: "voz"; base64: string; mime: string }
  | { tipo: "arquivo"; como: "image" | "video" | "document"; base64: string; mime: string; nome: string; legenda: string };

export type ResultadoEnvio = { ok: true; id?: string } | { ok: false; motivo: string };

export interface PortaWhatsApp {
  enviar(conversa: string, c: Conteudo): Promise<ResultadoEnvio>;
  // o que chegou enquanto a página estava fechada (melhor esforço): a primeira resposta do cliente e
  // se o dono escreveu (mensagem minha que não é do motor)
  mensagensDesde?(conversa: string, desde: number, idsDoMotor: string[]): Promise<{ cliente: string | null; dono: boolean }>;
  // a aba ainda é a conectada ao WhatsApp (modo MAIN)? conferido logo antes de cada envio
  conectada?(): Promise<boolean>;
}

export type RecusaInicio = "repetido" | "ocupada" | "limite" | "desligado" | "erro";
export type RecusaManual = RecusaInicio | "proibida" | "grupo" | "invalido" | "fechado";
export type RecusaEnvio = "limite-dia" | "limite-execucao" | "intervalo" | "parada" | "fluxo-desligado" | "erro";

export interface PortaBanco {
  iniciar(e: { id: string; fluxoId: string; conversa: string; chave: string; nome: string; no: string; passo: string }): Promise<{ ok: true } | { ok: false; motivo: RecusaInicio }>;
  atualizar(id: string, m: { estado: EstadoExecucao; no: string | null; passo: string | null; motivo?: string | null }): Promise<void>;
  reservarEnvio(e: { execucaoId: string; noId: string; tipo: TipoEnvio; resumo: string }): Promise<{ ok: true } | { ok: false; motivo: RecusaEnvio }>;
  conteudo(no: No): Promise<Conteudo | null>;
}

export interface Relogio {
  agora(): number;
  agendar(ms: number, fazer: () => void): () => void;
}

export interface PortaEstado {
  ler(): Promise<EstadoGuardado | null>;
  gravar(e: EstadoGuardado): Promise<void>;
}

export interface FluxoAtivo {
  id: string;
  titulo: string;
  grafo: unknown;
  reiniciarHoras: number;
}

// ---------------------------------------------------------------------------------------------
// Estado

export type EstadoAtivo = Extract<EstadoExecucao, "rodando" | "esperando" | "aguardando" | "pausada">;

export interface Execucao {
  id: string;
  fluxoId: string;
  fluxoTitulo: string;
  conversa: string;
  chave?: string; // chave única da pessoa (ver MensagemRecebida.chave)
  apelido?: string; // o @lid da pessoa, quando a execução começou no número
  nome: string;
  grafo: Grafo; // cópia do fluxo de quando começou: editar o fluxo não muda o que já está rodando
  no: string;
  estado: EstadoAtivo;
  acordarEm: number | null; // esperando: quando segue; aguardando: quando acaba o prazo
  desde: number | null; // aguardando: desde quando
  enviando: string | null; // nó cujo envio começou e ainda não confirmou
  enviados: number;
  passos: number;
  iniciadaEm: number;
  pausadaEm: number | null;
  idsEnviados: string[];
  ultimoPasso: string;
  // iniciada à mão pelo dono (confirmação): segue com o interruptor geral desligado
  manual?: boolean;
  marca?: number; // última ação do motor nesta conversa (para ver o que o dono escreveu depois dela)
}

export interface EstadoGuardado {
  versao: 1;
  execucoes: Execucao[];
  inicios: Record<string, number>; // "fluxo|conversa" -> quando começou (trava de reinício local)
  ultimoEnvio: number;
}

export interface Evento {
  em: number;
  conversa: string;
  nome: string;
  texto: string;
}

export interface Opcoes {
  intervaloEnviosS?: number;
  toleranciaRetomadaMs?: number; // espera vencida há mais que isso, depois de recarregar, encerra
  pausaExpiraMs?: number;
  idadeMaximaMensagemMs?: number; // mensagem mais velha que isso não dispara (histórico ao abrir)
  sorteio?: () => number;
  novoId?: () => string;
  aoMudar?: () => void;
}

const VAZIO: EstadoGuardado = { versao: 1, execucoes: [], inicios: {}, ultimoEnvio: 0 };

export const MOTIVO = {
  desligado: "Fluxos desligados no painel.",
  parado: "Parado por você no painel.",
  dono: "Você escreveu na conversa.",
  recarregouEnviando: "A página recarregou no meio de um envio. Nada foi reenviado.",
  foraDoAr: "O WhatsApp ficou fechado tempo demais. Encerrado sem enviar.",
  fluxoMudou: "O fluxo mudou e o passo não existe mais.",
  limiteDia: "Limite de mensagens automáticas do dia.",
  limiteExecucao: `Limite de ${LIMITE_ENVIOS_EXECUCAO} mensagens por execução.`,
  limitePassos: "O fluxo deu voltas demais.",
  fluxoDesligado: "O fluxo foi desligado ou apagado.",
  desconectado: "O WhatsApp desta aba não estava conectado. Nada foi enviado.",
  falhaEnvio: "O WhatsApp não aceitou o envio. Nada foi reenviado.",
  semRegistro: "Não deu para registrar o envio. Nada foi enviado.",
  pausaExpirou: "Ficou pausado mais de um dia.",
  concluido: "Fluxo concluído.",
} as const;

export class Motor {
  private estado: EstadoGuardado = structuredClone(VAZIO);
  private fluxos: FluxoAtivo[] = [];
  private ligado = false;
  private timers = new Map<string, () => void>();
  private rodandoAgora = new Set<string>(); // execuções com o laço em andamento (sem laço duplo)
  private filaEnvio: Promise<unknown> = Promise.resolve();
  private gravando: Promise<unknown> = Promise.resolve();
  private iniciando = new Set<string>(); // conversas com início em andamento
  // conversa -> o texto que o motor está mandando (ou acabou de mandar) e até quando vale: a mensagem
  // minha com esse texto é o eco do envio; qualquer outra é o dono escrevendo
  private eco = new Map<string, { texto: string; tipos: string[]; ate: number }>();
  readonly eventos: Evento[] = [];

  private readonly intervaloMs: number;
  private readonly tolerancia: number;
  private readonly pausaExpira: number;
  private readonly idadeMaxima: number;
  private readonly sorteio: () => number;
  private readonly novoId: () => string;

  private readonly wa: PortaWhatsApp;
  private readonly banco: PortaBanco;
  private readonly guardado: PortaEstado;
  private readonly relogio: Relogio;
  private readonly opcoes: Opcoes;

  constructor(wa: PortaWhatsApp, banco: PortaBanco, guardado: PortaEstado, relogio: Relogio, opcoes: Opcoes = {}) {
    this.wa = wa;
    this.banco = banco;
    this.guardado = guardado;
    this.relogio = relogio;
    this.opcoes = opcoes;
    this.intervaloMs = (opcoes.intervaloEnviosS ?? INTERVALO_ENVIOS_PADRAO_S) * 1000;
    this.tolerancia = opcoes.toleranciaRetomadaMs ?? 15 * 60 * 1000;
    this.pausaExpira = opcoes.pausaExpiraMs ?? 24 * 3600 * 1000;
    this.idadeMaxima = opcoes.idadeMaximaMensagemMs ?? 2 * 60 * 1000;
    this.sorteio = opcoes.sorteio ?? Math.random;
    this.novoId = opcoes.novoId ?? (() => crypto.randomUUID());
  }

  // ---- leitura para o painel

  execucoes(): Readonly<Execucao>[] {
    return this.estado.execucoes;
  }
  estaLigado() {
    return this.ligado;
  }

  // a execução anda: com o geral ligado, ou se foi iniciada à mão
  private ativa(e: Execucao) {
    return this.ligado || e.manual === true;
  }

  // ---- configuração

  definirFluxos(lista: FluxoAtivo[]) {
    this.fluxos = lista;
  }

  // Abre o motor: lê o estado guardado e decide, execução por execução, retomar ou encerrar.
  async abrir(ligado: boolean, fluxos: FluxoAtivo[]) {
    this.fluxos = fluxos;
    this.estado = (await this.guardado.ler()) ?? structuredClone(VAZIO);
    if (!Array.isArray(this.estado.execucoes)) this.estado = structuredClone(VAZIO);
    this.ligado = ligado;
    const agora = this.relogio.agora();
    for (const e of [...this.estado.execucoes]) {
      if (!ligado && !e.manual) await this.encerrar(e, "interrompida", MOTIVO.desligado);
      else if (e.enviando) await this.encerrar(e, "interrompida", MOTIVO.recarregouEnviando);
      else if (!e.grafo.nos.some((n) => n.id === e.no)) await this.encerrar(e, "interrompida", MOTIVO.fluxoMudou);
      else if (e.estado === "pausada") {
        if (agora - (e.pausadaEm ?? agora) > this.pausaExpira) await this.encerrar(e, "interrompida", MOTIVO.pausaExpirou);
      } else if ((e.estado === "esperando" || e.estado === "aguardando") && e.acordarEm !== null && agora - e.acordarEm > this.tolerancia) {
        await this.encerrar(e, "interrompida", MOTIVO.foraDoAr);
      } else {
        // o que aconteceu com a página fechada: o dono escreveu? pausa antes de qualquer envio
        const visto = this.wa.mensagensDesde
          ? await this.wa.mensagensDesde(e.conversa, e.marca ?? e.iniciadaEm, e.idsEnviados).catch(() => ({ cliente: null, dono: true })) // na dúvida, o dono escreveu: pausa
          : { cliente: null, dono: false };
        if (visto.dono) await this.pausar(e, agora);
        else if (e.estado === "aguardando") {
          if (visto.cliente !== null) await this.responder(e, visto.cliente);
          else this.agendar(e);
        } else if (e.estado === "esperando") this.agendar(e);
        else void this.rodar(e.id); // rodando: o nó atual ainda não tinha começado a enviar
      }
    }
    await this.gravar();
  }

  // Com a aba aberta por dias: pausado há mais de um dia encerra (a aba chama de tempos em tempos)
  async varrer() {
    const agora = this.relogio.agora();
    for (const e of [...this.estado.execucoes]) {
      if (e.estado === "pausada" && agora - (e.pausadaEm ?? agora) > this.pausaExpira) await this.encerrar(e, "interrompida", MOTIVO.pausaExpirou);
    }
  }

  private async pausar(e: Execucao, agora: number) {
    this.cancelar(e.id);
    e.estado = "pausada";
    e.pausadaEm = agora;
    e.acordarEm = null;
    this.anotar(e, "Pausado: você escreveu");
    await this.banco.atualizar(e.id, { estado: "pausada", no: e.no, passo: e.ultimoPasso, motivo: MOTIVO.dono }).catch(() => {});
    await this.gravar();
  }

  // A aba perdeu o WhatsApp (outra aba usou "Usar aqui"): para tudo aqui SEM encerrar nada; o estado
  // guardado fica para a aba que assumir. Depois disso este motor não lê, não grava e não envia.
  fecharSemEncerrar() {
    this.fechado = true;
    for (const id of [...this.timers.keys()]) this.cancelar(id);
  }
  private fechado = false;

  async ligar(ligado: boolean) {
    this.ligado = ligado;
    if (!ligado) for (const e of [...this.estado.execucoes]) await this.encerrar(e, "interrompida", MOTIVO.desligado);
    await this.gravar();
  }

  async parar(conversa: string) {
    const e = this.porConversa(conversa);
    if (e) await this.encerrar(e, "interrompida", MOTIVO.parado);
    await this.gravar();
  }

  async retomar(conversa: string) {
    const e = this.porConversa(conversa);
    if (!e || e.estado !== "pausada" || !this.ativa(e)) return;
    e.estado = "rodando";
    e.pausadaEm = null;
    this.anotar(e, "Retomado");
    await this.salvar(e);
    void this.rodar(e.id);
  }

  // ---- mensagens do WhatsApp

  async receber(m: MensagemRecebida) {
    const agora = this.relogio.agora();
    if (this.fechado) return;
    const tipo = tipoDaConversa(m.conversa);
    if (tipo === "proibida") return; // status, lista de transmissão, canal: nunca
    // só mensagem de conteúdo (texto, foto, áudio, figurinha...): aviso do sistema não começa nem pausa
    // do cliente, só conteúdo começa ou responde (sem tipo, não); minha, tudo pausa menos aviso do sistema
    if (m.deMim ? ehAvisoDoSistema(m.tipo) : !ehMensagemDeConteudo(m.tipo)) return;
    const chave = m.chave || m.conversa;
    // pela chave; se a chave mudou (o número do @lid apareceu depois), pela conversa; e pelo apelido @lid
    const atual = this.porConversa(chave) ?? this.porConversa(m.conversa) ?? (m.apelido ? this.porConversa(m.apelido) : undefined);
    if (atual && !atual.apelido && m.apelido && atual.conversa === m.conversa) atual.apelido = m.apelido;

    // Falha fechada: mensagem minha num @lid sem número conhecido e sem execução achada pode ser a mesma
    // pessoa de uma execução que começou no número e não tem apelido conhecido: pausa essas.
    if (m.deMim && !atual && m.conversa.endsWith("@lid") && chave === m.conversa) {
      for (const e of [...this.estado.execucoes]) {
        if (e.estado !== "pausada" && e.conversa.endsWith("@c.us") && !e.apelido) await this.pausar(e, agora);
      }
      return;
    }

    if (m.deMim) {
      if (!atual || atual.estado === "pausada") return;
      // a mensagem é do próprio motor: id conhecido, ou o mesmo texto do envio em andamento (ou de agora há pouco)
      if (atual.idsEnviados.includes(m.id)) return;
      const chaveDaExec = atual.chave ?? atual.conversa;
      const eco = this.eco.get(chaveDaExec);
      const mesmoTipo = !eco || m.tipo === undefined || eco.tipos.includes(m.tipo);
      if (eco && eco.ate >= agora && mesmoTipo && normalizarTexto(eco.texto) === normalizarTexto(m.texto)) {
        this.eco.delete(chaveDaExec);
        return;
      }
      await this.pausar(atual, agora);
      return;
    }

    // com o geral desligado, só a execução iniciada à mão ouve o cliente; nunca começa fluxo novo
    if (!this.ligado && !atual?.manual) return;
    if (agora - m.em > this.idadeMaxima) return; // mensagem antiga (histórico carregando)
    if (atual) {
      if (atual.estado === "aguardando") await this.responder(atual, m.texto);
      return; // rodando, esperando ou pausada: a mensagem não muda nada
    }
    if (!this.ligado) return;
    if (this.iniciando.has(chave)) return;

    for (const f of this.fluxos) {
      const grafo = lerGrafo(f.grafo);
      if (!validarGrafo(grafo).ok) continue;
      const ini = grafo.nos.find((n) => n.tipo === "iniciar");
      if (!ini || ini.tipo !== "iniciar") continue;
      if (!bateIniciar(ini.dados, { texto: m.texto, conversa: m.conversa, salvo: m.salvo }, new Date(agora))) continue;
      const ultimo = this.estado.inicios[`${f.id}|${chave}`];
      if (ultimo && agora - ultimo < f.reiniciarHoras * 3600 * 1000) return; // já rodou há pouco
      await this.comecar(f, grafo, ini, m, chave, false);
      return; // um fluxo por mensagem: o primeiro que bate
    }
  }

  // Início à mão: o dono escolheu a conversa e confirmou. O Iniciar não filtra (regras, dias, horário,
  // salvos); só valem grupo (se o Iniciar ligou grupos) e o intervalo para recomeçar com o mesmo contato.
  async iniciarManual(f: FluxoAtivo, alvo: { conversa: string; nome: string }): Promise<{ ok: true } | { ok: false; motivo: RecusaManual }> {
    if (this.fechado) return { ok: false, motivo: "fechado" };
    const tipo = tipoDaConversa(alvo.conversa);
    if (tipo === "proibida") return { ok: false, motivo: "proibida" };
    const grafo = lerGrafo(f.grafo);
    if (!validarGrafo(grafo).ok) return { ok: false, motivo: "invalido" };
    const ini = grafo.nos.find((n) => n.tipo === "iniciar");
    if (!ini || ini.tipo !== "iniciar") return { ok: false, motivo: "invalido" };
    if (tipo === "grupo" && ini.dados.grupos === false) return { ok: false, motivo: "grupo" };
    if (this.porConversa(alvo.conversa) || this.iniciando.has(alvo.conversa)) return { ok: false, motivo: "ocupada" };
    const ultimo = this.estado.inicios[`${f.id}|${alvo.conversa}`];
    if (ultimo && this.relogio.agora() - ultimo < f.reiniciarHoras * 3600 * 1000) return { ok: false, motivo: "repetido" };
    return this.comecar(f, grafo, ini, { conversa: alvo.conversa, nome: alvo.nome }, alvo.conversa, true);
  }

  // ---- interno

  // pela chave única da pessoa (ou pela conversa, para o Parar e o Retomar do painel)
  private porConversa(chaveOuConversa: string) {
    return (
      this.estado.execucoes.find((e) => (e.chave ?? e.conversa) === chaveOuConversa) ??
      this.estado.execucoes.find((e) => e.conversa === chaveOuConversa) ??
      this.estado.execucoes.find((e) => e.apelido === chaveOuConversa)
    );
  }
  private porId(id: string) {
    return this.estado.execucoes.find((e) => e.id === id);
  }

  private anotar(e: Execucao, texto: string) {
    e.ultimoPasso = texto.slice(0, 120);
    this.eventos.push({ em: this.relogio.agora(), conversa: e.conversa, nome: e.nome, texto: e.ultimoPasso });
    if (this.eventos.length > 50) this.eventos.shift();
  }

  private async comecar(
    f: FluxoAtivo,
    grafo: Grafo,
    ini: No,
    m: { conversa: string; nome: string; apelido?: string },
    chave: string,
    manual: boolean,
  ): Promise<{ ok: true } | { ok: false; motivo: RecusaInicio }> {
    this.iniciando.add(chave);
    try {
      const agora = this.relogio.agora();
      const e: Execucao = {
        id: this.novoId(),
        fluxoId: f.id,
        fluxoTitulo: f.titulo,
        conversa: m.conversa,
        chave,
        apelido: m.apelido,
        nome: (m.nome || "Conversa").slice(0, 80),
        grafo,
        no: ini.id,
        estado: "rodando",
        acordarEm: null,
        desde: null,
        enviando: null,
        enviados: 0,
        passos: 0,
        iniciadaEm: agora,
        pausadaEm: null,
        idsEnviados: [],
        ultimoPasso: "Começou",
        ...(manual ? { manual: true } : {}),
      };
      const r = await this.banco.iniciar({ id: e.id, fluxoId: f.id, conversa: e.conversa, chave, nome: e.nome, no: e.no, passo: e.ultimoPasso });
      if (!r.ok) {
        if (r.motivo === "repetido") this.estado.inicios[`${f.id}|${chave}`] = agora;
        return { ok: false, motivo: r.motivo };
      }
      this.estado.inicios[`${f.id}|${chave}`] = agora;
      this.limparInicios(agora);
      this.estado.execucoes.push(e);
      this.anotar(e, manual ? `Iniciado por você: ${f.titulo}` : `Começou: ${f.titulo}`);
      await this.gravar();
      void this.rodar(e.id);
      return { ok: true };
    } finally {
      this.iniciando.delete(chave);
    }
  }

  private limparInicios(agora: number) {
    for (const [k, v] of Object.entries(this.estado.inicios)) if (agora - v > 31 * 24 * 3600 * 1000) delete this.estado.inicios[k];
  }

  private async responder(e: Execucao, texto: string) {
    const no = e.grafo.nos.find((n) => n.id === e.no);
    if (!no || no.tipo !== "aguardar") return;
    this.cancelar(e.id);
    await this.seguir(e, no, saidaDaResposta(no.dados, texto), "Cliente respondeu");
  }

  // anda para a próxima saída; sem ligação, o fluxo terminou
  private async seguir(e: Execucao, de: No, saida: string, nota?: string) {
    const prox = proximoNo(e.grafo, de.id, saida);
    if (nota) this.anotar(e, nota);
    if (!prox) return this.encerrar(e, "concluida", MOTIVO.concluido);
    e.no = prox.id;
    e.estado = "rodando";
    e.acordarEm = null;
    e.desde = null;
    await this.salvar(e);
    void this.rodar(e.id);
  }

  private agendar(e: Execucao) {
    this.cancelar(e.id);
    if (e.acordarEm === null) return;
    const ms = Math.max(0, e.acordarEm - this.relogio.agora());
    this.timers.set(e.id, this.relogio.agendar(ms, () => void this.acordar(e.id)));
  }

  private cancelar(id: string) {
    this.timers.get(id)?.();
    this.timers.delete(id);
  }

  private async acordar(id: string) {
    this.timers.delete(id);
    if (this.fechado) return;
    const e = this.porId(id);
    if (!e || !this.ativa(e)) return;
    const no = e.grafo.nos.find((n) => n.id === e.no);
    if (!no) return this.encerrar(e, "interrompida", MOTIVO.fluxoMudou);
    if (e.estado === "esperando") return this.seguir(e, no, "proximo");
    if (e.estado === "aguardando") return this.seguir(e, no, "nao_respondeu", "Sem resposta no prazo");
  }

  // Laço de uma execução: anda pelos nós que não esperam; para em Esperar, Aguardar e no fim.
  private async rodar(id: string) {
    if (this.rodandoAgora.has(id)) return;
    this.rodandoAgora.add(id);
    try {
      for (;;) {
        const e = this.porId(id);
        if (!e || e.estado !== "rodando" || !this.ativa(e) || this.fechado) return;
        const no = e.grafo.nos.find((n) => n.id === e.no);
        if (!no) return await this.encerrar(e, "interrompida", MOTIVO.fluxoMudou);
        e.passos += 1;
        if (e.passos > LIMITE_PASSOS_EXECUCAO) return await this.encerrar(e, "interrompida", MOTIVO.limitePassos);

        if (no.tipo === "iniciar") {
          const prox = proximoNo(e.grafo, no.id, "proximo");
          if (!prox) return await this.encerrar(e, "concluida", MOTIVO.concluido);
          e.no = prox.id;
          continue;
        }
        if (no.tipo === "esperar") {
          const s = segundosDaEspera(no.dados, this.sorteio);
          e.estado = "esperando";
          e.acordarEm = this.relogio.agora() + s * 1000;
          this.anotar(e, `Esperando ${formatarDuracao(s)}`);
          await this.salvar(e);
          this.agendar(e);
          return;
        }
        if (no.tipo === "aguardar") {
          e.estado = "aguardando";
          e.desde = this.relogio.agora();
          e.acordarEm = e.desde + no.dados.segundos * 1000;
          this.anotar(e, `Aguardando resposta (até ${formatarDuracao(no.dados.segundos)})`);
          await this.salvar(e);
          this.agendar(e);
          return;
        }
        if (no.tipo === "aleatorio") {
          const saida = caminhoSorteado(no.dados, this.sorteio);
          const prox = proximoNo(e.grafo, no.id, saida);
          this.anotar(e, `Aleatório: caminho ${saida.slice(1)}`);
          if (!prox) return await this.encerrar(e, "concluida", MOTIVO.concluido);
          e.no = prox.id;
          continue;
        }
        if (ehEnvio(no.tipo)) {
          // o envio já anda o ponteiro para o próximo nó (ou conclui): parar no meio nunca repete
          if (!(await this.enviarNo(e, no))) return;
          continue;
        }
        return;
      }
    } finally {
      this.rodandoAgora.delete(id);
    }
  }

  // Um envio: um de cada vez na conta, com o intervalo mínimo; registra no banco antes; nunca repete.
  private enviarNo(e: Execucao, no: No): Promise<boolean> {
    const vez = this.filaEnvio.then(() => this.enviarNaVez(e.id, no));
    this.filaEnvio = vez.catch(() => {});
    return vez;
  }

  private async enviarNaVez(id: string, no: No): Promise<boolean> {
    const espera = this.estado.ultimoEnvio + this.intervaloMs - this.relogio.agora();
    if (espera > 0) await new Promise<void>((ok) => this.relogio.agendar(espera, ok));
    let e = this.porId(id);
    if (!e || e.estado !== "rodando" || !this.ativa(e) || this.fechado) return false;
    if (e.enviados >= LIMITE_ENVIOS_EXECUCAO) {
      await this.encerrar(e, "interrompida", MOTIVO.limiteExecucao);
      return false;
    }

    const conteudo = await this.banco.conteudo(no).catch(() => null);
    e = this.porId(id);
    if (!e || e.estado !== "rodando" || !this.ativa(e) || this.fechado) return false;
    const rotulo = ROTULO_NO[no.tipo];
    if (!conteudo) {
      // item apagado ou sem dado: o passo sai, como na sequência
      this.anotar(e, `${rotulo}: pulado (item não encontrado)`);
      return this.avancar(e, no);
    }

    // 1) marca o envio como começado (se a página recarregar agora, não reenvia)
    if (this.fechado) return false;
    e.enviando = no.id;
    await this.gravar();
    // 2) registra no banco: limites do dia, da execução e intervalo
    const resumo = conteudo.tipo === "texto" ? conteudo.texto.slice(0, 200) : conteudo.tipo === "arquivo" ? conteudo.nome.slice(0, 200) : "Áudio de voz";
    const reserva = await this.banco
      .reservarEnvio({ execucaoId: e.id, noId: no.id, tipo: no.tipo as TipoEnvio, resumo })
      .catch(() => ({ ok: false as const, motivo: "erro" as const }));
    if (!reserva.ok) {
      e.enviando = null;
      const local = this.porId(id);
      // pausada ou parada aqui enquanto o banco respondia: fica como está (pausada continua pausada)
      if (!local || local.estado !== "rodando") {
        await this.gravar();
        return false;
      }
      const motivo =
        reserva.motivo === "limite-dia"
          ? MOTIVO.limiteDia
          : reserva.motivo === "limite-execucao"
            ? MOTIVO.limiteExecucao
            : reserva.motivo === "fluxo-desligado"
              ? MOTIVO.fluxoDesligado
              : reserva.motivo === "parada"
                ? MOTIVO.parado
                : MOTIVO.semRegistro;
      await this.encerrar(e, reserva.motivo === "erro" || reserva.motivo === "intervalo" ? "erro" : "interrompida", motivo);
      return false;
    }
    // 2b) falha fechada: o dono pode ter pausado, parado ou desligado enquanto o banco respondia.
    // Nesse caso não envia (o registro fica como tentativa; nunca manda por cima do dono).
    const depois = this.porId(id);
    if (!depois || depois.estado !== "rodando" || !this.ativa(depois) || this.fechado) {
      e.enviando = null;
      this.estado.ultimoEnvio = this.relogio.agora(); // a reserva conta como envio no intervalo
      await this.gravar();
      return false;
    }
    // 2c) a aba ainda é a conectada? (outra aba pode ter usado "Usar aqui"). Sem certeza, não envia:
    // a conversa fica pausada para o dono decidir; nada fica na fila para sair depois.
    const conectada = this.wa.conectada ? await this.wa.conectada().catch(() => false) : true;
    const aindaRodando = this.porId(id);
    if (!conectada || !aindaRodando || aindaRodando.estado !== "rodando" || !this.ativa(aindaRodando) || this.fechado) {
      e.enviando = null;
      this.estado.ultimoEnvio = this.relogio.agora();
      if (!conectada && aindaRodando && aindaRodando.estado === "rodando" && !this.fechado) {
        this.cancelar(aindaRodando.id);
        aindaRodando.estado = "pausada";
        aindaRodando.pausadaEm = this.relogio.agora();
        aindaRodando.acordarEm = null;
        this.anotar(aindaRodando, "Pausado: WhatsApp desconectado nesta aba");
        await this.banco.atualizar(aindaRodando.id, { estado: "pausada", no: aindaRodando.no, passo: aindaRodando.ultimoPasso, motivo: MOTIVO.desconectado }).catch(() => {});
      }
      await this.gravar();
      return false;
    }
    // 3) envia
    const textoEco = conteudo.tipo === "texto" ? conteudo.texto : conteudo.tipo === "arquivo" ? conteudo.legenda : "";
    // o eco do envio tem o mesmo texto e o tipo da mensagem que saiu (figurinha ou outro tipo do dono pausa)
    const tiposEco = conteudo.tipo === "texto" ? ["chat"] : conteudo.tipo === "voz" ? ["ptt", "audio"] : [conteudo.como];
    const chaveEco = e.chave ?? e.conversa;
    this.eco.set(chaveEco, { texto: textoEco, tipos: tiposEco, ate: Number.MAX_SAFE_INTEGER });
    let r: ResultadoEnvio;
    try {
      r = await this.wa.enviar(e.conversa, conteudo);
    } catch {
      r = { ok: false, motivo: "erro" };
    }
    if (this.eco.get(chaveEco)?.texto === textoEco) this.eco.set(chaveEco, { texto: textoEco, tipos: tiposEco, ate: this.relogio.agora() + 5000 });
    this.estado.ultimoEnvio = this.relogio.agora();
    e = this.porId(id) ?? e;
    e.enviando = null;
    if (!r.ok) {
      await this.encerrar(e, "erro", MOTIVO.falhaEnvio);
      return false;
    }
    e.enviados += 1;
    if (r.id) e.idsEnviados = [...e.idsEnviados, r.id].slice(-LIMITE_ENVIOS_EXECUCAO);
    this.anotar(e, `Enviou: ${rotulo}`);
    // parado ou pausado durante o envio: o envio já saiu; o ponteiro anda, mas o laço não segue
    return this.avancar(e, no);
  }

  // Depois do envio (ou do passo pulado): próximo nó ou fim. Devolve se o laço segue.
  private async avancar(e: Execucao, no: No): Promise<boolean> {
    const prox = proximoNo(e.grafo, no.id, "proximo");
    const viva = this.estado.execucoes.includes(e);
    if (!prox) {
      if (viva) await this.encerrar(e, "concluida", MOTIVO.concluido);
      return false;
    }
    e.no = prox.id;
    if (!viva) return false;
    await this.salvar(e);
    return e.estado === "rodando";
  }

  private async encerrar(e: Execucao, estado: "concluida" | "interrompida" | "erro", motivo: string) {
    this.cancelar(e.id);
    this.estado.execucoes = this.estado.execucoes.filter((x) => x.id !== e.id);
    this.anotar(e, motivo);
    await this.banco.atualizar(e.id, { estado, no: e.no, passo: e.ultimoPasso, motivo }).catch(() => {});
    await this.gravar();
  }

  private async salvar(e: Execucao) {
    if (!this.estado.execucoes.includes(e)) return;
    e.marca = this.relogio.agora();
    await this.banco.atualizar(e.id, { estado: e.estado, no: e.no, passo: e.ultimoPasso }).catch(() => {});
    await this.gravar();
  }

  private gravar() {
    if (this.fechado) return Promise.resolve();
    const copia = structuredClone(this.estado);
    const vez = this.gravando.then(() => this.guardado.gravar(copia));
    this.gravando = vez.catch(() => {});
    this.opcoes.aoMudar?.();
    return vez.catch(() => {});
  }
}

export function ativa(e: { estado: string }) {
  return (ESTADOS_ATIVOS as string[]).includes(e.estado);
}
