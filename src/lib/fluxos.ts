// Fluxos automáticos (migration 0079): o grafo de passos, o validador e as condições do Iniciar.
// Arquivo puro, sem import, usado pelo app (editor e server actions) e pela extensão do WhatsApp Web
// (o motor em extensao/src/motor.ts importa este arquivo direto). Testes em extensao/teste/fluxos.test.ts.
//
// Um fluxo é um grafo: nós (Iniciar, Esperar, Aguardar resposta, Aleatório e os envios) ligados por
// saídas. O fluxo começa sozinho quando a mensagem do cliente bate nas condições do Iniciar e anda de
// nó em nó. Saída sem ligação termina o fluxo. Os limites do banco (0079) repetem os daqui.

export const LIMITE_FLUXOS = 30;
export const LIMITE_NOS = 60;
export const LIMITE_LIGACOES = 200;
export const LIMITE_TITULO_FLUXO = 60;
export const LIMITE_TEXTO_NO = 2000;
export const LIMITE_REGRAS = 20;
export const LIMITE_TEXTO_REGRA = 60;
export const LIMITE_RAMOS = 5;
export const MIN_CAMINHOS = 2;
export const LIMITE_CAMINHOS = 5;
export const ESPERA_MAX_S = 24 * 3600;
export const AGUARDAR_MIN_S = 30;
export const AGUARDAR_MAX_S = 24 * 3600;
export const REINICIAR_PADRAO_H = 24;
export const REINICIAR_MAX_H = 720;
// travas da conta, conferidas também no banco
export const LIMITE_ENVIOS_DIA = 200;
export const LIMITE_EXECUCOES_DIA = 300;
export const LIMITE_ENVIOS_EXECUCAO = 30;
export const INTERVALO_MINIMO_BANCO_S = 2;
// travas do motor na extensão
export const INTERVALO_ENVIOS_PADRAO_S = 5;
export const LIMITE_PASSOS_EXECUCAO = 200;

export type TipoNo = "iniciar" | "esperar" | "aguardar" | "aleatorio" | "texto" | "resposta" | "audio" | "midia" | "documento" | "produto";
export type TipoEnvio = "texto" | "resposta" | "audio" | "midia" | "documento" | "produto";
export const TIPOS_ENVIO: TipoEnvio[] = ["texto", "resposta", "audio", "midia", "documento", "produto"];

export type ModoRegra = "igual" | "contem" | "comeca" | "nao_contem";
export interface Regra {
  modo: ModoRegra;
  texto: string;
}

export interface DadosIniciar {
  regras: Regra[];
  salvos: boolean;
  naoSalvos: boolean;
  grupos: boolean;
  dias: number[]; // 0 = domingo
  de: string; // "08:00"
  ate: string; // "18:00"
}
export interface DadosEsperar {
  modo: "fixo" | "aleatorio";
  segundos: number;
  ate: number; // só no aleatório: o fim do intervalo
}
export interface Ramo {
  id: string;
  modo: Exclude<ModoRegra, "nao_contem">;
  texto: string;
}
export interface DadosAguardar {
  segundos: number;
  ramos: Ramo[];
}
export interface DadosAleatorio {
  caminhos: number;
}
export interface DadosTexto {
  texto: string;
}
export interface DadosResposta {
  respostaId: string;
}
export interface DadosMidia {
  midiaId: string;
  legenda: string;
}
export interface DadosProduto {
  produtoId: string;
}

interface NoBase {
  id: string;
  x: number;
  y: number;
}
export type No = NoBase &
  (
    | { tipo: "iniciar"; dados: DadosIniciar }
    | { tipo: "esperar"; dados: DadosEsperar }
    | { tipo: "aguardar"; dados: DadosAguardar }
    | { tipo: "aleatorio"; dados: DadosAleatorio }
    | { tipo: "texto"; dados: DadosTexto }
    | { tipo: "resposta"; dados: DadosResposta }
    | { tipo: "audio"; dados: DadosMidia }
    | { tipo: "midia"; dados: DadosMidia }
    | { tipo: "documento"; dados: DadosMidia }
    | { tipo: "produto"; dados: DadosProduto }
  );

export interface Ligacao {
  id: string;
  de: string;
  saida: string;
  para: string;
}

export interface Grafo {
  versao: 1;
  nos: No[];
  ligacoes: Ligacao[];
}

export const ROTULO_NO: Record<TipoNo, string> = {
  iniciar: "Iniciar",
  esperar: "Esperar",
  aguardar: "Aguardar resposta",
  aleatorio: "Aleatório",
  texto: "Texto",
  resposta: "Mensagem salva",
  audio: "Áudio",
  midia: "Foto ou vídeo",
  documento: "Documento",
  produto: "Produto",
};

export const ROTULO_MODO: Record<ModoRegra, string> = {
  igual: "É igual a",
  contem: "Contém",
  comeca: "Começa com",
  nao_contem: "Não contém",
};

export const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function ehEnvio(tipo: TipoNo): tipo is TipoEnvio {
  return (TIPOS_ENVIO as string[]).includes(tipo);
}

// ---------------------------------------------------------------------------------------------
// Criar nós

export function idNovo(prefixo = "n"): string {
  const aleatorio =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefixo}${aleatorio}`;
}

export function dadosPadrao(tipo: TipoNo): No["dados"] {
  switch (tipo) {
    case "iniciar":
      return { regras: [{ modo: "contem", texto: "" }], salvos: true, naoSalvos: true, grupos: false, dias: [0, 1, 2, 3, 4, 5, 6], de: "00:00", ate: "23:59" };
    case "esperar":
      return { modo: "fixo", segundos: 10, ate: 30 };
    case "aguardar":
      return { segundos: 600, ramos: [] };
    case "aleatorio":
      return { caminhos: 2 };
    case "texto":
      return { texto: "" };
    case "resposta":
      return { respostaId: "" };
    case "audio":
    case "midia":
    case "documento":
      return { midiaId: "", legenda: "" };
    case "produto":
      return { produtoId: "" };
  }
}

export function novoNo(tipo: TipoNo, x = 0, y = 0): No {
  return { id: idNovo(), tipo, x, y, dados: dadosPadrao(tipo) } as No;
}

// Fluxo novo: o Iniciar ligado a um texto
export function grafoInicial(): Grafo {
  const ini = novoNo("iniciar", 0, 0);
  const txt = novoNo("texto", 0, 220);
  (txt.dados as DadosTexto).texto = "Oi! Já te respondo.";
  return { versao: 1, nos: [ini, txt], ligacoes: [{ id: idNovo("l"), de: ini.id, saida: "proximo", para: txt.id }] };
}

// ---------------------------------------------------------------------------------------------
// Saídas de cada nó

export interface Saida {
  id: string;
  rotulo: string;
}

export function saidasDoNo(no: No): Saida[] {
  if (no.tipo === "aguardar") {
    return [
      ...no.dados.ramos.map((r) => ({ id: `ramo:${r.id}`, rotulo: `${ROTULO_MODO[r.modo]} "${r.texto}"` })),
      { id: "respondeu", rotulo: no.dados.ramos.length ? "Respondeu outra coisa" : "Respondeu" },
      { id: "nao_respondeu", rotulo: "Não respondeu" },
    ];
  }
  if (no.tipo === "aleatorio") {
    return Array.from({ length: no.dados.caminhos }, (_, i) => ({ id: `c${i + 1}`, rotulo: `Caminho ${i + 1}` }));
  }
  return [{ id: "proximo", rotulo: "" }];
}

export function proximoNo(g: Grafo, de: string, saida: string): No | null {
  const l = g.ligacoes.find((x) => x.de === de && x.saida === saida);
  return l ? (g.nos.find((n) => n.id === l.para) ?? null) : null;
}

// ---------------------------------------------------------------------------------------------
// Ler o grafo vindo do banco ou do navegador: nunca confia no formato. O que não for reconhecido sai.

const ID_OK = /^[A-Za-z0-9_:-]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function texto(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\r\n?/g, "\n").slice(0, max) : "";
}
function inteiro(v: unknown, min: number, max: number, padrao: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, Math.round(n)));
}
function coord(v: unknown): number {
  const n = typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? Math.max(-100000, Math.min(100000, Math.round(n))) : 0;
}
function uuidOuVazio(v: unknown): string {
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : "";
}
function modo(v: unknown): ModoRegra {
  return v === "igual" || v === "comeca" || v === "nao_contem" ? v : "contem";
}

function lerDados(tipo: TipoNo, d: Record<string, unknown>): No["dados"] {
  switch (tipo) {
    case "iniciar": {
      const regras = (Array.isArray(d.regras) ? d.regras : [])
        .slice(0, LIMITE_REGRAS)
        .map((r) => ({ modo: modo((r as Regra)?.modo), texto: texto((r as Regra)?.texto, LIMITE_TEXTO_REGRA) }));
      const dias = [...new Set((Array.isArray(d.dias) ? d.dias : []).filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
      return {
        regras,
        salvos: d.salvos !== false,
        naoSalvos: d.naoSalvos !== false,
        grupos: d.grupos === true,
        dias,
        de: typeof d.de === "string" && HORA.test(d.de) ? d.de : "00:00",
        ate: typeof d.ate === "string" && HORA.test(d.ate) ? d.ate : "23:59",
      };
    }
    case "esperar": {
      const segundos = inteiro(d.segundos, 1, ESPERA_MAX_S, 10);
      return { modo: d.modo === "aleatorio" ? "aleatorio" : "fixo", segundos, ate: inteiro(d.ate, 1, ESPERA_MAX_S, Math.max(segundos, 30)) };
    }
    case "aguardar": {
      const ramos = (Array.isArray(d.ramos) ? d.ramos : []).slice(0, LIMITE_RAMOS).map((r, i) => {
        const x = r as Partial<Ramo>;
        const m = modo(x?.modo);
        return { id: typeof x?.id === "string" && ID_OK.test(x.id) ? x.id : `r${i + 1}`, modo: m === "nao_contem" ? "contem" : m, texto: texto(x?.texto, LIMITE_TEXTO_REGRA) };
      });
      return { segundos: inteiro(d.segundos, AGUARDAR_MIN_S, AGUARDAR_MAX_S, 600), ramos };
    }
    case "aleatorio":
      return { caminhos: inteiro(d.caminhos, MIN_CAMINHOS, LIMITE_CAMINHOS, 2) };
    case "texto":
      return { texto: texto(d.texto, LIMITE_TEXTO_NO) };
    case "resposta":
      return { respostaId: uuidOuVazio(d.respostaId) };
    case "audio":
    case "midia":
    case "documento":
      return { midiaId: uuidOuVazio(d.midiaId), legenda: tipo === "audio" ? "" : texto(d.legenda, 1000) };
    case "produto":
      return { produtoId: uuidOuVazio(d.produtoId) };
  }
}

const TIPOS: TipoNo[] = ["iniciar", "esperar", "aguardar", "aleatorio", "texto", "resposta", "audio", "midia", "documento", "produto"];

export function lerGrafo(bruto: unknown): Grafo {
  const g = (bruto && typeof bruto === "object" ? bruto : {}) as { nos?: unknown; ligacoes?: unknown };
  const nos: No[] = [];
  const vistos = new Set<string>();
  for (const n of (Array.isArray(g.nos) ? g.nos : []).slice(0, LIMITE_NOS)) {
    const x = (n ?? {}) as Partial<NoBase> & { tipo?: unknown; dados?: unknown };
    if (typeof x.id !== "string" || !ID_OK.test(x.id) || vistos.has(x.id)) continue;
    if (!TIPOS.includes(x.tipo as TipoNo)) continue;
    vistos.add(x.id);
    const tipo = x.tipo as TipoNo;
    const dados = lerDados(tipo, (x.dados && typeof x.dados === "object" ? x.dados : {}) as Record<string, unknown>);
    nos.push({ id: x.id, tipo, x: coord(x.x), y: coord(x.y), dados } as No);
  }
  const ligacoes: Ligacao[] = [];
  const ids = new Set<string>();
  for (const l of (Array.isArray(g.ligacoes) ? g.ligacoes : []).slice(0, LIMITE_LIGACOES)) {
    const x = (l ?? {}) as Partial<Ligacao>;
    if (typeof x.de !== "string" || typeof x.para !== "string" || typeof x.saida !== "string") continue;
    if (!vistos.has(x.de) || !vistos.has(x.para) || !ID_OK.test(x.saida)) continue;
    const id = typeof x.id === "string" && ID_OK.test(x.id) && !ids.has(x.id) ? x.id : idNovo("l");
    ids.add(id);
    ligacoes.push({ id, de: x.de, saida: x.saida, para: x.para });
  }
  return { versao: 1, nos, ligacoes };
}

// ---------------------------------------------------------------------------------------------
// Validar antes de ligar: um Iniciar, nada solto, nenhum ciclo sem espera e cada nó completo.

export interface ErroGrafo {
  noId?: string;
  mensagem: string;
}

function rotuloCurto(no: No): string {
  return ROTULO_NO[no.tipo];
}

export function errosDoNo(no: No): string[] {
  const e: string[] = [];
  switch (no.tipo) {
    case "iniciar": {
      const d = no.dados;
      if (!d.salvos && !d.naoSalvos && !d.grupos) e.push("Escolha para quem o fluxo vale (contatos salvos, não salvos ou grupos).");
      if (d.dias.length === 0) e.push("Escolha pelo menos um dia da semana.");
      if (d.regras.some((r) => !r.texto.trim())) e.push("Preencha a palavra de cada condição ou tire a condição vazia.");
      else if (!temCondicaoPositiva(d.regras)) e.push("Escreva pelo menos uma palavra com é igual a, contém ou começa com.");
      break;
    }
    case "esperar":
      if (no.dados.modo === "aleatorio" && no.dados.ate <= no.dados.segundos) e.push("No intervalo aleatório, o fim tem de ser maior que o começo.");
      break;
    case "aguardar":
      if (no.dados.ramos.some((r) => !r.texto.trim())) e.push("Preencha a palavra de cada caminho da resposta.");
      break;
    case "texto":
      if (!no.dados.texto.trim()) e.push("Escreva o texto.");
      break;
    case "resposta":
      if (!no.dados.respostaId) e.push("Escolha a mensagem salva.");
      break;
    case "audio":
      if (!no.dados.midiaId) e.push("Escolha o áudio.");
      break;
    case "midia":
      if (!no.dados.midiaId) e.push("Escolha a foto ou o vídeo.");
      break;
    case "documento":
      if (!no.dados.midiaId) e.push("Escolha o documento.");
      break;
    case "produto":
      if (!no.dados.produtoId) e.push("Escolha o produto.");
      break;
    case "aleatorio":
      break;
  }
  return e;
}

export function validarGrafo(g: Grafo): { ok: true } | { ok: false; erros: ErroGrafo[] } {
  const erros: ErroGrafo[] = [];
  const porId = new Map(g.nos.map((n) => [n.id, n]));
  const inicios = g.nos.filter((n) => n.tipo === "iniciar");
  if (g.nos.length > LIMITE_NOS) erros.push({ mensagem: `O fluxo passa de ${LIMITE_NOS} passos.` });
  if (inicios.length === 0) erros.push({ mensagem: "Falta o Iniciar." });
  if (inicios.length > 1) for (const n of inicios.slice(1)) erros.push({ noId: n.id, mensagem: "Só pode ter um Iniciar." });

  // ligações: cada saída leva a um passo só, ninguém volta para o Iniciar
  const usadas = new Set<string>();
  for (const l of g.ligacoes) {
    const de = porId.get(l.de);
    const para = porId.get(l.para);
    if (!de || !para) {
      erros.push({ mensagem: "Há uma ligação para um passo que não existe." });
      continue;
    }
    if (!saidasDoNo(de).some((s) => s.id === l.saida)) erros.push({ noId: de.id, mensagem: `${rotuloCurto(de)}: uma ligação sai de um caminho que não existe mais.` });
    const chave = `${l.de}|${l.saida}`;
    if (usadas.has(chave)) erros.push({ noId: de.id, mensagem: `${rotuloCurto(de)}: cada saída liga a um passo só.` });
    usadas.add(chave);
    if (para.tipo === "iniciar") erros.push({ noId: para.id, mensagem: "Nada pode voltar para o Iniciar." });
  }

  // passos soltos: o que não se alcança a partir do Iniciar
  if (inicios.length >= 1) {
    const alcancados = new Set<string>([inicios[0].id]);
    const fila = [inicios[0].id];
    while (fila.length) {
      const atual = fila.shift()!;
      for (const l of g.ligacoes) {
        if (l.de === atual && porId.has(l.para) && !alcancados.has(l.para)) {
          alcancados.add(l.para);
          fila.push(l.para);
        }
      }
    }
    for (const n of g.nos) {
      if (!alcancados.has(n.id) && n.tipo !== "iniciar") erros.push({ noId: n.id, mensagem: `${rotuloCurto(n)}: passo solto. Ligue a outro passo ou apague.` });
    }
    if (!g.nos.some((n) => alcancados.has(n.id) && ehEnvio(n.tipo))) erros.push({ mensagem: "O fluxo não envia nada. Ligue um envio ao Iniciar." });
  }

  // ciclo sem espera: tirando Esperar e Aguardar resposta, o resto não pode ter volta
  const pausa = (n: No | undefined) => !n || n.tipo === "esperar" || n.tipo === "aguardar";
  const cor = new Map<string, 0 | 1 | 2>();
  let temCiclo = false;
  let noDoCiclo: string | undefined;
  const visitar = (id: string) => {
    cor.set(id, 1);
    for (const l of g.ligacoes) {
      if (l.de !== id || pausa(porId.get(l.para))) continue;
      const c = cor.get(l.para) ?? 0;
      if (c === 1) {
        temCiclo = true;
        noDoCiclo ??= l.para;
      } else if (c === 0) visitar(l.para);
    }
    cor.set(id, 2);
  };
  for (const n of g.nos) if (!pausa(n) && (cor.get(n.id) ?? 0) === 0) visitar(n.id);
  if (temCiclo) erros.push({ noId: noDoCiclo, mensagem: "O fluxo volta para trás sem Esperar ou Aguardar resposta no caminho." });

  for (const n of g.nos) for (const m of errosDoNo(n)) erros.push({ noId: n.id, mensagem: `${rotuloCurto(n)}: ${m.charAt(0).toLowerCase()}${m.slice(1)}` });

  return erros.length ? { ok: false, erros } : { ok: true };
}

export function conferirTituloFluxo(bruto: unknown): { ok: true; titulo: string } | { ok: false; erro: string } {
  const titulo = typeof bruto === "string" ? bruto.trim().replace(/\s+/g, " ") : "";
  if (!titulo) return { ok: false, erro: "Dê um nome ao fluxo." };
  if (titulo.length > LIMITE_TITULO_FLUXO) return { ok: false, erro: `Nome com até ${LIMITE_TITULO_FLUXO} letras.` };
  return { ok: true, titulo };
}

// ---------------------------------------------------------------------------------------------
// Condições: palavras inteiras, sem diferenciar maiúsculas e acentos.

export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function bateRegra(m: ModoRegra, termo: string, mensagem: string): boolean {
  const t = normalizarTexto(termo);
  const msg = normalizarTexto(mensagem);
  if (!t) return false;
  switch (m) {
    case "igual":
      return msg === t;
    case "comeca":
      return msg === t || msg.startsWith(`${t} `);
    case "contem":
    case "nao_contem": {
      const tem = ` ${msg} `.includes(` ${t} `);
      return m === "contem" ? tem : !tem;
    }
  }
}

// Sem condição positiva, vale qualquer mensagem (menos as que batem num "não contém")
// Falha fechada: sem pelo menos uma condição positiva (é igual a, contém ou começa com) com palavra,
// nada dispara. "Qualquer mensagem" não existe.
export function batePalavras(regras: Regra[], mensagem: string): boolean {
  const validas = regras.filter((r) => r.texto.trim());
  for (const r of validas) if (r.modo === "nao_contem" && !bateRegra("nao_contem", r.texto, mensagem)) return false;
  const positivas = validas.filter((r) => r.modo !== "nao_contem");
  return positivas.length > 0 && positivas.some((r) => bateRegra(r.modo, r.texto, mensagem));
}

export function temCondicaoPositiva(regras: Regra[]): boolean {
  return regras.some((r) => r.modo !== "nao_contem" && r.texto.trim().length > 0);
}

// Só mensagens de conteúdo contam (para começar, para a resposta e para a pausa pelo dono).
// Aviso de criptografia, mensagem apagada, chamada, notificação de grupo e afins, nunca.
export const TIPOS_DE_CONTEUDO = ["chat", "image", "video", "document", "ptt", "audio", "sticker", "location", "vcard"];
export function ehMensagemDeConteudo(tipo: string | undefined): boolean {
  return typeof tipo === "string" && TIPOS_DE_CONTEUDO.includes(tipo);
}

// Mensagem minha pausa o fluxo em qualquer tipo (vídeo redondo, enquete, produto, tipo novo...), menos
// os avisos do sistema. Sem tipo, pausa (falha fechada).
export const AVISOS_DO_SISTEMA = ["e2e_notification", "notification_template", "gp2", "protocol", "ciphertext", "call_log"];
export function ehAvisoDoSistema(tipo: string | undefined): boolean {
  return typeof tipo === "string" && AVISOS_DO_SISTEMA.includes(tipo);
}

// "Fluxos ligados" da extensão, como o app mostra. Cada navegador grava a sua linha (0083) e regrava a
// cada 10 minutos com o WhatsApp Web aberto. "Sim" se algum navegador recente diz Sim; "Não" só se todos
// os recentes dizem Não; "Não sei" quando não há informação recente.
export const VALIDADE_INTERRUPTOR_MS = 30 * 60 * 1000;
export function estadoDoInterruptor(
  linhas: { ligado: boolean; atualizadoEm: string }[],
  agora: number,
): { tipo: "sim" | "nao" | "nao-sei"; desde: string | null; ultimo: boolean | null } {
  const comHora = linhas
    .map((l) => ({ ...l, ms: new Date(l.atualizadoEm).getTime() }))
    .filter((l) => Number.isFinite(l.ms))
    .sort((a, b) => b.ms - a.ms);
  const recentes = comHora.filter((l) => agora - l.ms <= VALIDADE_INTERRUPTOR_MS);
  const ligado = recentes.find((l) => l.ligado);
  if (ligado) return { tipo: "sim", desde: ligado.atualizadoEm, ultimo: true };
  if (recentes.length > 0) return { tipo: "nao", desde: recentes[0].atualizadoEm, ultimo: false };
  const ultimo = comHora[0];
  return { tipo: "nao-sei", desde: ultimo?.atualizadoEm ?? null, ultimo: ultimo ? ultimo.ligado : null };
}

// O interruptor "Ligado" do editor: liga só o que está salvo (salva antes, se mudou) e volta a desligado
// quando salvar ou ligar falha. Nunca fica "Ligado" sem ter ligado.
export function mudarLigadoDoEditor(
  v: boolean,
  p: {
    mudou: boolean;
    setAtivo: (v: boolean) => void;
    gravar: (depois: () => void, seFalhar: () => void) => void;
    ligar: (v: boolean, seFalhar: () => void) => void;
  },
) {
  p.setAtivo(v);
  const fazer = () => p.ligar(v, () => p.setAtivo(!v));
  if (v && p.mudou) p.gravar(fazer, () => p.setAtivo(!v));
  else fazer();
}

// Dia da semana e minuto do dia no fuso do Brasil (o mesmo do app)
export function horaNoBrasil(agora: Date): { dia: number; minutos: number } {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(agora);
  const dias: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "0";
  return { dia: dias[p("weekday")] ?? 0, minutos: (Number(p("hour")) % 24) * 60 + Number(p("minute")) };
}

function minutosDe(h: string): number {
  const [a, b] = h.split(":").map(Number);
  return a * 60 + b;
}

export function dentroDoHorario(d: Pick<DadosIniciar, "dias" | "de" | "ate">, agora: Date): boolean {
  const { dia, minutos } = horaNoBrasil(agora);
  if (!d.dias.includes(dia)) return false;
  const de = minutosDe(d.de);
  const ate = minutosDe(d.ate);
  return de <= ate ? minutos >= de && minutos <= ate : minutos >= de || minutos <= ate; // de 22:00 até 06:00 atravessa a noite
}

export type TipoConversa = "contato" | "grupo" | "proibida";

// Status, listas de transmissão, canais e qualquer coisa fora do formato: nunca.
export function tipoDaConversa(id: string): TipoConversa {
  if (/^[0-9]{5,20}@(c\.us|lid)$/.test(id)) return "contato";
  if (/^[0-9]{5,20}(-[0-9]{5,20})?@g\.us$/.test(id)) return "grupo";
  return "proibida";
}

export interface MensagemParaGatilho {
  texto: string;
  conversa: string;
  // null = não deu para saber se o contato é salvo (contato @lid sem dados, WhatsApp não respondeu)
  salvo: boolean | null;
}

export function bateIniciar(d: DadosIniciar, m: MensagemParaGatilho, agora: Date): boolean {
  const tipo = tipoDaConversa(m.conversa);
  if (tipo === "proibida") return false;
  if (tipo === "grupo") {
    if (!d.grupos) return false;
  } else if (m.salvo === null) {
    // na dúvida, só dispara quando o Iniciar vale para salvos e não salvos
    if (!(d.salvos && d.naoSalvos)) return false;
  } else if (m.salvo ? !d.salvos : !d.naoSalvos) return false;
  if (!dentroDoHorario(d, agora)) return false;
  return batePalavras(d.regras, m.texto);
}

// Para onde vai a resposta do cliente num Aguardar resposta
export function saidaDaResposta(d: DadosAguardar, texto: string): string {
  const r = d.ramos.find((x) => x.texto.trim() && bateRegra(x.modo, x.texto, texto));
  return r ? `ramo:${r.id}` : "respondeu";
}

export function segundosDaEspera(d: DadosEsperar, sorteio: () => number): number {
  if (d.modo === "fixo") return d.segundos;
  return d.segundos + Math.floor(sorteio() * (d.ate - d.segundos + 1));
}

export function caminhoSorteado(d: DadosAleatorio, sorteio: () => number): string {
  return `c${Math.min(d.caminhos, Math.floor(sorteio() * d.caminhos) + 1)}`;
}

// ---------------------------------------------------------------------------------------------
// Textos para a tela

export function formatarDuracao(s: number): string {
  if (s < 60) return s === 1 ? "1 segundo" : `${s} segundos`;
  if (s < 3600) {
    const m = Math.round(s / 60);
    return m === 1 ? "1 minuto" : `${m} minutos`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  const th = h === 1 ? "1 hora" : `${h} horas`;
  return m ? `${th} e ${m} min` : th;
}

export function resumoDoIniciar(d: DadosIniciar): string {
  if (d.regras.some((r) => !r.texto.trim()) || !temCondicaoPositiva(d.regras)) return "Falta a palavra";
  const validas = d.regras.filter((r) => r.texto.trim());
  const palavras = validas.length === 0 ? "Falta a palavra" : validas.map((r) => `${ROTULO_MODO[r.modo].toLowerCase()} "${r.texto.trim()}"`).join(", ");
  return palavras.charAt(0).toUpperCase() + palavras.slice(1);
}

export function resumoDoNo(no: No, nomes: { respostas?: Record<string, string>; midias?: Record<string, string>; produtos?: Record<string, string> } = {}): string {
  switch (no.tipo) {
    case "iniciar":
      return resumoDoIniciar(no.dados);
    case "esperar":
      return no.dados.modo === "fixo" ? formatarDuracao(no.dados.segundos) : `De ${formatarDuracao(no.dados.segundos)} a ${formatarDuracao(no.dados.ate)}`;
    case "aguardar":
      return `Até ${formatarDuracao(no.dados.segundos)}`;
    case "aleatorio":
      return `${no.dados.caminhos} caminhos`;
    case "texto":
      return no.dados.texto.trim() || "Sem texto";
    case "resposta":
      return (no.dados.respostaId && nomes.respostas?.[no.dados.respostaId]) || (no.dados.respostaId ? "Mensagem apagada" : "Escolher");
    case "audio":
    case "midia":
    case "documento":
      return (no.dados.midiaId && nomes.midias?.[no.dados.midiaId]) || (no.dados.midiaId ? "Arquivo apagado" : "Escolher");
    case "produto":
      return (no.dados.produtoId && nomes.produtos?.[no.dados.produtoId]) || (no.dados.produtoId ? "Produto" : "Escolher");
  }
}

// Cópia com ids novos (Duplicar)
export function copiarGrafo(g: Grafo): Grafo {
  const mapa = new Map(g.nos.map((n) => [n.id, idNovo()]));
  return {
    versao: 1,
    nos: g.nos.map((n) => ({ ...n, id: mapa.get(n.id)!, dados: JSON.parse(JSON.stringify(n.dados)) }) as No),
    ligacoes: g.ligacoes.map((l) => ({ id: idNovo("l"), de: mapa.get(l.de) ?? l.de, saida: l.saida, para: mapa.get(l.para) ?? l.para })),
  };
}

// ---------------------------------------------------------------------------------------------
// Execuções (registro no banco)

export type EstadoExecucao = "rodando" | "esperando" | "aguardando" | "pausada" | "concluida" | "interrompida" | "erro";
export const ESTADOS_ATIVOS: EstadoExecucao[] = ["rodando", "esperando", "aguardando", "pausada"];

export const ROTULO_ESTADO: Record<EstadoExecucao, string> = {
  rodando: "Rodando",
  esperando: "Esperando",
  aguardando: "Aguardando resposta",
  pausada: "Pausado",
  concluida: "Concluído",
  interrompida: "Interrompido",
  erro: "Erro",
};
