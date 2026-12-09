// Fluxos automáticos no banco (migration 0079), com o login do dono (RLS e gatilhos valem como no
// site). Chamado pelo service worker a pedido do motor (que roda na aba do WhatsApp) e do painel.
// Separado do service worker para dar para testar contra o Staging (teste/fluxos-staging.ts).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Resposta } from "./mensagens.ts";
import { preencherVariaveis, type DadosDaConta } from "./respostas.ts";
import { formatarMensagem } from "./formatar.ts";
import { produtoPorId } from "./busca.ts";
import { BUCKET_MIDIAS } from "./midias.ts";
import { paraBase64 } from "./base64.ts";
import { bloqueadosDaConta } from "./plano-db.ts";
import { lerGrafo, validarGrafo, type EstadoExecucao, type No, type TipoEnvio } from "../../src/lib/fluxos.ts";
import type { FluxoAtivo, RecusaEnvio, RecusaInicio } from "./motor.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESTADOS: EstadoExecucao[] = ["rodando", "esperando", "aguardando", "pausada", "concluida", "interrompida", "erro"];

async function logado(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  return data.session?.user.id ?? null;
}

// Fluxos ligados da conta, na ordem do app. O grafo vai cru: o motor lê e valida de novo.
export async function fluxosAtivos(db: SupabaseClient): Promise<Resposta<FluxoAtivo[]>> {
  if (!(await logado(db))) return { ok: true, dados: [] };
  const { data, error } = await db.from("fluxos").select("id, titulo, grafo, reiniciar_horas").eq("ativo", true).order("ordem").order("created_at");
  if (error) return { ok: false, erro: "Não deu para carregar os fluxos." };
  // fluxo guardado (fora do plano grátis) não vai ao motor; a trava de verdade é do banco (0088)
  const guardados = new Set((await bloqueadosDaConta(db)).fluxos);
  return {
    ok: true,
    dados: (data ?? []).filter((f) => !guardados.has(f.id as string)).map((f) => ({ id: f.id as string, titulo: f.titulo as string, grafo: f.grafo, reiniciarHoras: Number(f.reiniciar_horas) || 24 })),
  };
}

// O fluxo que o dono quer iniciar à mão, lido com o login dele. Só fluxo ligado e válido.
export async function fluxoParaDisparo(db: SupabaseClient, id: string): Promise<{ ok: true; fluxo: FluxoAtivo } | { ok: false; motivo: "erro" | "desligado" | "invalido" }> {
  if (!UUID.test(id)) return { ok: false, motivo: "erro" };
  const { data, error } = await db.from("fluxos").select("id, titulo, ativo, grafo, reiniciar_horas").eq("id", id).maybeSingle();
  if (error || !data) return { ok: false, motivo: "erro" };
  if (data.ativo === false) return { ok: false, motivo: "desligado" };
  if (!validarGrafo(lerGrafo(data.grafo)).ok) return { ok: false, motivo: "invalido" };
  return { ok: true, fluxo: { id: data.id as string, titulo: data.titulo as string, grafo: data.grafo, reiniciarHoras: Number(data.reiniciar_horas) || 24 } };
}

export async function iniciarExecucao(
  db: SupabaseClient,
  e: { id: string; fluxoId: string; conversa: string; chave?: string; nome: string; no: string; passo: string },
): Promise<{ ok: true } | { ok: false; motivo: RecusaInicio }> {
  if (!UUID.test(e.id) || !UUID.test(e.fluxoId)) return { ok: false, motivo: "erro" };
  const { error } = await db.from("fluxo_execucoes").insert({
    id: e.id,
    fluxo_id: e.fluxoId,
    conversa: e.conversa,
    conversa_chave: e.chave || e.conversa,
    contato_nome: e.nome.slice(0, 80) || null,
    no_atual: e.no.slice(0, 40),
    passo_atual: e.passo.slice(0, 120),
  });
  if (!error) return { ok: true };
  const m = error.message ?? "";
  if (error.code === "23505") return { ok: false, motivo: "ocupada" };
  if (m.includes("há pouco")) return { ok: false, motivo: "repetido" };
  if (m.includes("Limite")) return { ok: false, motivo: "limite" };
  if (m.includes("desligado") || m.includes("relacionado")) return { ok: false, motivo: "desligado" };
  return { ok: false, motivo: "erro" };
}

export async function atualizarExecucao(
  db: SupabaseClient,
  id: string,
  m: { estado: EstadoExecucao; no: string | null; passo: string | null; motivo?: string | null },
): Promise<Resposta<null>> {
  if (!UUID.test(id) || !ESTADOS.includes(m.estado)) return { ok: false, erro: "Execução inválida." };
  const campos: Record<string, unknown> = { estado: m.estado, no_atual: m.no?.slice(0, 40) ?? null, passo_atual: m.passo?.slice(0, 120) ?? null };
  if (m.motivo !== undefined) campos.motivo = m.motivo?.slice(0, 200) ?? null;
  const { data, error } = await db.from("fluxo_execucoes").update(campos).eq("id", id).select("id");
  return error || !data?.length ? { ok: false, erro: "Não deu para atualizar a execução." } : { ok: true, dados: null };
}

const TIPOS_ENVIO: TipoEnvio[] = ["texto", "resposta", "audio", "midia", "documento", "produto"];

export async function reservarEnvio(
  db: SupabaseClient,
  e: { execucaoId: string; noId: string; tipo: TipoEnvio; resumo: string },
): Promise<{ ok: true } | { ok: false; motivo: RecusaEnvio }> {
  if (!UUID.test(e.execucaoId) || !TIPOS_ENVIO.includes(e.tipo)) return { ok: false, motivo: "erro" };
  const { error } = await db.from("fluxo_envios").insert({ execucao_id: e.execucaoId, no_id: e.noId.slice(0, 40), tipo: e.tipo, resumo: e.resumo.slice(0, 200) || null });
  if (!error) return { ok: true };
  const m = error.message ?? "";
  if (m.includes("por dia")) return { ok: false, motivo: "limite-dia" };
  if (m.includes("por execução")) return { ok: false, motivo: "limite-execucao" };
  if (m.includes("Espere")) return { ok: false, motivo: "intervalo" };
  if (m.includes("não está rodando")) return { ok: false, motivo: "parada" };
  if (m.includes("desligado")) return { ok: false, motivo: "fluxo-desligado" };
  return { ok: false, motivo: "erro" };
}

// ---------------------------------------------------------------------------------------------
// Conteúdo de um nó de envio, montado na hora (acompanha a edição do item no app)

export type ConteudoBruto =
  | { tipo: "texto"; texto: string }
  | { tipo: "voz"; base64: string; mime: string } // a aba converte para OGG/Opus quando precisa
  | { tipo: "arquivo"; como: "image" | "video" | "document"; base64: string; mime: string; nome: string; legenda: string };

async function baixarMidia(db: SupabaseClient, id: string): Promise<{ base64: string; mime: string; nome: string; tipo: string } | null> {
  if (!UUID.test(id)) return null;
  const { data } = await db.from("midias").select("path, mime, nome_arquivo, tipo").eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: blob } = await db.storage.from(BUCKET_MIDIAS).download(data.path as string);
  if (!blob) return null;
  return { base64: paraBase64(await blob.arrayBuffer()), mime: data.mime as string, nome: data.nome_arquivo as string, tipo: data.tipo as string };
}

export async function conteudoDoNo(db: SupabaseClient, bruto: unknown, dados: () => Promise<DadosDaConta>, baseLoja: string): Promise<Resposta<ConteudoBruto | null>> {
  if (!(await logado(db))) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  // o nó vem da aba: passa pelo mesmo leitor do grafo, que só deixa o formato conhecido
  const no = lerGrafo({ nos: [bruto], ligacoes: [] }).nos[0] as No | undefined;
  if (!no) return { ok: true, dados: null };
  const preenchido = async (texto: string) => {
    const t = preencherVariaveis(texto, await dados()).trim();
    return t ? { tipo: "texto" as const, texto: t } : null;
  };
  switch (no.tipo) {
    case "texto":
      return { ok: true, dados: await preenchido(no.dados.texto) };
    case "resposta": {
      if (!no.dados.respostaId) return { ok: true, dados: null };
      const { data } = await db.from("respostas_prontas").select("texto").eq("id", no.dados.respostaId).maybeSingle();
      return { ok: true, dados: data ? await preenchido(data.texto as string) : null };
    }
    case "produto": {
      if (!no.dados.produtoId) return { ok: true, dados: null };
      const p = await produtoPorId(db, no.dados.produtoId, baseLoja);
      return { ok: true, dados: p ? { tipo: "texto", texto: formatarMensagem(p) } : null };
    }
    case "audio": {
      const m = await baixarMidia(db, no.dados.midiaId);
      return { ok: true, dados: m && m.tipo === "audio" ? { tipo: "voz", base64: m.base64, mime: m.mime } : null };
    }
    case "midia": {
      const m = await baixarMidia(db, no.dados.midiaId);
      if (!m || (m.tipo !== "imagem" && m.tipo !== "video")) return { ok: true, dados: null };
      const legenda = no.dados.legenda.trim() ? preencherVariaveis(no.dados.legenda, await dados()).trim() : "";
      return { ok: true, dados: { tipo: "arquivo", como: m.tipo === "video" ? "video" : "image", base64: m.base64, mime: m.mime, nome: m.nome, legenda } };
    }
    case "documento": {
      const m = await baixarMidia(db, no.dados.midiaId);
      if (!m || m.tipo !== "documento") return { ok: true, dados: null };
      const legenda = no.dados.legenda.trim() ? preencherVariaveis(no.dados.legenda, await dados()).trim() : "";
      return { ok: true, dados: { tipo: "arquivo", como: "document", base64: m.base64, mime: m.mime, nome: m.nome, legenda } };
    }
    default:
      return { ok: true, dados: null };
  }
}

// ---------------------------------------------------------------------------------------------
// Painel: histórico e uso do dia

export interface ExecucaoHistorico {
  id: string;
  fluxo_titulo: string;
  contato_nome: string | null;
  conversa: string;
  estado: EstadoExecucao;
  passo_atual: string | null;
  motivo: string | null;
  iniciada_em: string;
  terminada_em: string | null;
  enviados: number;
}

export interface FluxoResumo {
  id: string;
  titulo: string;
  ativo: boolean;
}

export interface HistoricoFluxos {
  fluxos: FluxoResumo[];
  execucoes: ExecucaoHistorico[];
  enviosHoje: number;
}

export async function historicoFluxos(db: SupabaseClient): Promise<Resposta<HistoricoFluxos>> {
  if (!(await logado(db))) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const [fluxos, execs, uso] = await Promise.all([
    db.from("fluxos").select("id, titulo, ativo").order("ordem").order("created_at"),
    db
      .from("fluxo_execucoes")
      .select("id, fluxo_titulo, contato_nome, conversa, estado, passo_atual, motivo, iniciada_em, terminada_em, fluxo_envios(count)")
      .order("iniciada_em", { ascending: false })
      .limit(30),
    db.from("fluxo_uso_diario").select("envios").eq("dia", hoje).maybeSingle(),
  ]);
  if (fluxos.error || execs.error) return { ok: false, erro: "Não deu para carregar os fluxos. Tente de novo." };
  return {
    ok: true,
    dados: {
      fluxos: (fluxos.data ?? []) as FluxoResumo[],
      execucoes: (execs.data ?? []).map((x) => {
        const { fluxo_envios, ...resto } = x as typeof x & { fluxo_envios?: { count: number }[] };
        return { ...(resto as unknown as Omit<ExecucaoHistorico, "enviados">), enviados: fluxo_envios?.[0]?.count ?? 0 };
      }),
      enviosHoje: Number(uso.data?.envios) || 0,
    },
  };
}

// O "Fluxos ligados" deste navegador, guardado na conta para o app mostrar (0081). Quem manda é a
// extensão: falha aqui não muda nada no motor.
export async function gravarInterruptor(db: SupabaseClient, ligado: boolean, dispositivo: string): Promise<void> {
  const dono = await logado(db);
  if (!dono) return;
  const { error } = await db.from("fluxo_interruptor").upsert({ owner_id: dono, dispositivo, ligado }, { onConflict: "owner_id,dispositivo" });
  if (error) throw error;
}

// Liga ou desliga um fluxo pelo painel. Ligar só se o grafo passa no validador (o mesmo do app).
export async function ligarFluxo(db: SupabaseClient, id: string, ativo: boolean, validar: (g: unknown) => string | null): Promise<Resposta<null>> {
  if (!UUID.test(id)) return { ok: false, erro: "Fluxo não encontrado." };
  if (ativo) {
    const { data } = await db.from("fluxos").select("grafo").eq("id", id).maybeSingle();
    if (!data) return { ok: false, erro: "Fluxo não encontrado." };
    const erro = validar(data.grafo);
    if (erro) return { ok: false, erro };
  }
  const { data, error } = await db.from("fluxos").update({ ativo }).eq("id", id).select("id");
  if (error) return { ok: false, erro: "Não deu para mudar o fluxo." };
  return data?.length ? { ok: true, dados: null } : { ok: false, erro: "Fluxo não encontrado." };
}
