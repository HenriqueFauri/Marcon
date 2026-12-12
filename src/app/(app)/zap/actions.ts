"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { falha, ok, texto, type ActionResult } from "@/lib/action";
import { nomeDaCopia } from "@/lib/itens-whatsapp";
import {
  BUCKET_MIDIAS,
  FORMATOS,
  LIMITE_TITULO_MIDIA,
  caminhoDaMidia,
  caminhoValido,
  conferirTituloMidia,
  erroDaMidiaNoBanco,
  extensaoDoCaminho,
  nomeParaEnvio,
  type TipoMidia,
} from "@/lib/midias";
import {
  ERRO_ATALHO_REPETIDO,
  LIMITE_RESPOSTAS,
  LIMITE_TITULO,
  atalhoRepetido,
  conferirResposta,
  ehUuid,
  exemplosDaConta,
  idsParaOrdenar,
  proximaOrdem,
} from "@/lib/respostas";

// Área WhatsApp (/zap): mensagens (respostas prontas) e arquivos (áudio, foto, vídeo e documento).
// Toda action confere o login; a RLS e os gatilhos das migrations 0073, 0074 e 0077 conferem de novo
// posse, tamanho e limites. Sequências saíram da tela na 0.8.1; as tabelas ficam no banco.

function atualizar() {
  revalidatePath("/zap", "layout");
  revalidatePath("/configuracoes", "layout");
}

async function usuario() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

// nomes que a conta já usa (RLS: só os do dono), para a cópia ganhar um número livre
async function titulosDaConta(supabase: Awaited<ReturnType<typeof createClient>>, tabela: "respostas_prontas" | "midias"): Promise<string[]> {
  const { data } = await supabase.from(tabela).select("titulo").limit(500);
  return (data ?? []).map((x) => String(x.titulo ?? ""));
}

const SEM_SESSAO: ActionResult = { ok: false, error: "Sua sessão expirou. Entre novamente." };

function favoritoDo(formData: FormData): boolean {
  const v = formData.get("favorito");
  return v === "on" || v === "true" || v === "1";
}

// ---------------------------------------------------------------------------------------------
// Favorito (coração nas listas e no editor)

const TABELAS = { mensagem: "respostas_prontas", midia: "midias" } as const;

export async function marcarFavorito(qual: keyof typeof TABELAS, id: string, favorito: boolean): Promise<ActionResult> {
  try {
    if (!Object.hasOwn(TABELAS, qual) || !ehUuid(id)) return { ok: false, error: "Item não encontrado." };
    const tabela = TABELAS[qual];
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data, error } = await supabase.from(tabela).update({ favorito: favorito === true }).eq("id", id).select("id");
    if (error) return falha(error);
    if (!data || data.length === 0) return { ok: false, error: "Item não encontrado." };
    atualizar();
    return ok();
  } catch (e) {
    return falha(e);
  }
}

// ---------------------------------------------------------------------------------------------
// Mensagens

function erroDaResposta(e: { message?: string; code?: string } | null): ActionResult {
  if (atalhoRepetido(e)) return { ok: false, error: ERRO_ATALHO_REPETIDO };
  return falha(e);
}

// cria (sem id) ou edita (com id). O banco repete as travas de tamanho, atalho e limite por conta.
export async function salvarResposta(formData: FormData): Promise<ActionResult> {
  try {
    const id = texto(formData, "id");
    const conferida = conferirResposta({ titulo: formData.get("titulo"), texto: formData.get("texto"), atalho: formData.get("atalho") });
    if (!conferida.ok) return { ok: false, error: conferida.erro };
    if (id && !ehUuid(id)) return { ok: false, error: "Mensagem não encontrada." };
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const dados = { ...conferida.dados, favorito: favoritoDo(formData) };

    if (id) {
      // a RLS só deixa mexer na própria; sem linha de volta, não era dele (ou já foi apagada)
      const { data, error } = await supabase.from("respostas_prontas").update(dados).eq("id", id).select("id");
      if (error) return erroDaResposta(error);
      if (!data || data.length === 0) return { ok: false, error: "Mensagem não encontrada." };
      atualizar();
      return { ok: true, message: "Mensagem salva.", id };
    }

    const { data: ultima } = await supabase.from("respostas_prontas").select("ordem").order("ordem", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase
      .from("respostas_prontas")
      .insert({ ...dados, owner_id: user.id, ordem: proximaOrdem(ultima?.ordem as number | undefined) })
      .select("id")
      .single();
    if (error) return erroDaResposta(error);
    atualizar();
    return { ok: true, message: "Mensagem criada.", id: data.id as string };
  } catch (e) {
    return falha(e);
  }
}

// cópia no fim da lista, sem o atalho (ele é único na conta) e sem favorito
export async function duplicarResposta(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return { ok: false, error: "Mensagem não encontrada." };
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: original } = await supabase.from("respostas_prontas").select("titulo, texto").eq("id", id).maybeSingle();
    if (!original) return { ok: false, error: "Mensagem não encontrada." };
    const { data: ultima } = await supabase.from("respostas_prontas").select("ordem").order("ordem", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase
      .from("respostas_prontas")
      .insert({
        owner_id: user.id,
        titulo: nomeDaCopia(original.titulo as string, LIMITE_TITULO, await titulosDaConta(supabase, "respostas_prontas")),
        texto: original.texto as string,
        atalho: null,
        ordem: proximaOrdem(ultima?.ordem as number | undefined),
      })
      .select("id")
      .single();
    if (error) return erroDaResposta(error);
    atualizar();
    return { ok: true, message: "Mensagem duplicada.", id: data.id as string };
  } catch (e) {
    return falha(e);
  }
}

export async function apagarResposta(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return { ok: false, error: "Mensagem não encontrada." };
    const { supabase } = await usuario();
    const { data, error } = await supabase.from("respostas_prontas").delete().eq("id", id).select("id");
    if (error) return falha(error);
    if (!data || data.length === 0) return { ok: false, error: "Mensagem não encontrada." };
    atualizar();
    return ok("Mensagem apagada.");
  } catch (e) {
    return falha(e);
  }
}

// a lista inteira na ordem nova; a função do banco só mexe nas do próprio dono
export async function reordenarRespostas(ids: string[]): Promise<ActionResult> {
  try {
    if (!idsParaOrdenar(ids, LIMITE_RESPOSTAS)) return { ok: false, error: "Não deu para mudar a ordem." };
    const { supabase } = await usuario();
    const { error } = await supabase.rpc("reordenar_respostas_prontas", { p_ids: ids });
    if (error) return falha(error);
    atualizar();
    return ok();
  } catch (e) {
    return falha(e);
  }
}

// estado vazio: cria os exemplos de uma vez, só se a lista ainda está vazia (dois cliques não duplicam)
export async function criarExemplos(): Promise<ActionResult> {
  try {
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { count, error: erroContagem } = await supabase.from("respostas_prontas").select("id", { count: "exact", head: true });
    if (erroContagem) return falha(erroContagem);
    if ((count ?? 0) > 0) return ok();
    const { data: formas } = await supabase.from("formas_pagamento").select("nome").order("nome");
    const exemplos = exemplosDaConta((formas ?? []).map((f) => String(f.nome ?? "")));
    const { error } = await supabase.from("respostas_prontas").insert(exemplos.map((e, i) => ({ ...e, owner_id: user.id, ordem: i })));
    if (error) return erroDaResposta(error);
    atualizar();
    return ok("Exemplos criados. Edite do seu jeito.");
  } catch (e) {
    return falha(e);
  }
}

// ---------------------------------------------------------------------------------------------
// Arquivos (áudio, foto, vídeo e documento)

function erroDaMidia(e: { message?: string } | null): ActionResult {
  const conhecido = erroDaMidiaNoBanco(e?.message ?? "");
  return conhecido ? { ok: false, error: conhecido } : falha(e);
}

// O arquivo já subiu direto do navegador para a pasta do dono no Storage (a política do bucket
// trava tipo, 16 MB e o total da conta). Aqui só o registro; o banco lê do Storage o tamanho e o
// tipo de verdade, confere o limite do tipo e recusa se o arquivo não estiver lá.
export async function registrarMidia(dados: { path: string; titulo: string; duracao: number | null; favorito?: boolean; tipos?: TipoMidia[] }): Promise<ActionResult> {
  try {
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const path = String(dados?.path ?? "");
    if (!caminhoValido(path, user.id)) return { ok: false, error: "Arquivo inválido. Envie de novo." };
    const ext = extensaoDoCaminho(path);
    const formato = FORMATOS[ext];
    if (dados.tipos && !dados.tipos.includes(formato.tipo)) return { ok: false, error: "Esse tipo de arquivo não vai nesta lista." };
    const conferido = conferirTituloMidia(dados.titulo);
    const titulo = conferido.ok ? conferido.titulo : String(dados.titulo ?? "").trim().slice(0, LIMITE_TITULO_MIDIA) || "Arquivo";
    const duracaoBruta = dados.duracao == null ? NaN : Number(dados.duracao); // sem duração lida: null, não 0
    const comDuracao = formato.tipo === "audio" || formato.tipo === "video";
    const duracao = comDuracao && Number.isFinite(duracaoBruta) && duracaoBruta >= 0 ? Math.min(900, Math.round(duracaoBruta)) : null;

    const { data, error } = await supabase
      .from("midias")
      .insert({
        owner_id: user.id,
        tipo: formato.tipo,
        titulo,
        nome_arquivo: nomeParaEnvio(titulo, ext),
        path,
        mime: formato.mime,
        tamanho: 1, // o gatilho troca pelo tamanho real do arquivo no Storage
        duracao,
        origem: "arquivo",
        favorito: dados.favorito === true,
      })
      .select("id")
      .single();
    if (error) return erroDaMidia(error);
    atualizar();
    return { ok: true, message: "Arquivo adicionado.", id: data.id as string };
  } catch (e) {
    return falha(e);
  }
}

// muda o título (e com ele o nome do arquivo na conversa), o favorito e a mensagem ligada
export async function salvarMidia(formData: FormData): Promise<ActionResult> {
  try {
    const id = texto(formData, "id");
    const resposta = texto(formData, "resposta_id");
    if (!ehUuid(id)) return { ok: false, error: "Arquivo não encontrado." };
    const conferido = conferirTituloMidia(formData.get("titulo"));
    if (!conferido.ok) return { ok: false, error: conferido.erro };
    if (resposta && !ehUuid(resposta)) return { ok: false, error: "Mensagem não encontrada." };
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: atual } = await supabase.from("midias").select("path").eq("id", id).maybeSingle();
    if (!atual) return { ok: false, error: "Arquivo não encontrado." };
    const mudancas: Record<string, unknown> = {
      titulo: conferido.titulo,
      nome_arquivo: nomeParaEnvio(conferido.titulo, extensaoDoCaminho(atual.path as string)),
      favorito: favoritoDo(formData),
    };
    // o campo só vem quando a tela mostra a escolha (a conta tem mensagens)
    if (formData.has("resposta_id")) mudancas.resposta_id = resposta || null;
    const { data, error } = await supabase.from("midias").update(mudancas).eq("id", id).select("id");
    if (error) return erroDaMidia(error);
    if (!data || data.length === 0) return { ok: false, error: "Arquivo não encontrado." };
    atualizar();
    return { ok: true, message: "Arquivo salvo.", id };
  } catch (e) {
    return falha(e);
  }
}

// cópia do arquivo no Storage (mesma pasta do dono, id novo) e registro novo; erro no registro tira a cópia
export async function duplicarMidia(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return { ok: false, error: "Arquivo não encontrado." };
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: original } = await supabase.from("midias").select("tipo, titulo, path, mime, duracao, resposta_id").eq("id", id).maybeSingle();
    if (!original) return { ok: false, error: "Arquivo não encontrado." };
    const ext = extensaoDoCaminho(original.path as string);
    const novo = caminhoDaMidia(user.id, crypto.randomUUID(), ext);
    const { error: erroCopia } = await supabase.storage.from(BUCKET_MIDIAS).copy(original.path as string, novo);
    if (erroCopia) {
      if (/row-level|policy|unauthorized/i.test(erroCopia.message)) {
        return { ok: false, error: "A biblioteca chegou ao limite. Apague algum arquivo antes." };
      }
      return falha(erroCopia);
    }
    const titulo = nomeDaCopia(original.titulo as string, LIMITE_TITULO_MIDIA, await titulosDaConta(supabase, "midias"));
    const { data, error } = await supabase
      .from("midias")
      .insert({
        owner_id: user.id,
        tipo: original.tipo,
        titulo,
        nome_arquivo: nomeParaEnvio(titulo, ext),
        path: novo,
        mime: original.mime,
        tamanho: 1,
        duracao: original.duracao,
        origem: "arquivo",
        resposta_id: original.resposta_id,
      })
      .select("id")
      .single();
    if (error) {
      await supabase.storage.from(BUCKET_MIDIAS).remove([novo]);
      return erroDaMidia(error);
    }
    atualizar();
    return { ok: true, message: "Arquivo duplicado.", id: data.id as string };
  } catch (e) {
    return falha(e);
  }
}

// apaga o registro (a RLS só deixa o do dono) e depois o arquivo do Storage
export async function apagarMidia(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return { ok: false, error: "Arquivo não encontrado." };
    const { supabase } = await usuario();
    const { data, error } = await supabase.from("midias").delete().eq("id", id).select("path");
    if (error) return falha(error);
    if (!data || data.length === 0) return { ok: false, error: "Arquivo não encontrado." };
    await supabase.storage.from(BUCKET_MIDIAS).remove([data[0].path as string]);
    atualizar();
    return ok("Arquivo apagado.");
  } catch (e) {
    return falha(e);
  }
}

// link assinado para ouvir, ver ou abrir o arquivo no editor (a RLS só devolve o do dono)
export async function linkDaMidia(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    if (!ehUuid(id)) return { ok: false, error: "Arquivo não encontrado." };
    const { supabase } = await usuario();
    const { data } = await supabase.from("midias").select("path").eq("id", id).maybeSingle();
    if (!data) return { ok: false, error: "Arquivo não encontrado." };
    const { data: assinada } = await supabase.storage.from(BUCKET_MIDIAS).createSignedUrl(data.path as string, 3600);
    if (!assinada?.signedUrl) return { ok: false, error: "Não deu para abrir o arquivo agora." };
    return { ok: true, url: assinada.signedUrl };
  } catch {
    return { ok: false, error: "Não deu para abrir o arquivo agora." };
  }
}

// arquivo que subiu mas não virou registro (erro no meio): sai do Storage para não ocupar espaço
export async function descartarEnvio(path: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await usuario();
    if (!user || !caminhoValido(String(path), user.id)) return ok();
    const { count } = await supabase.from("midias").select("id", { count: "exact", head: true }).eq("path", path);
    if ((count ?? 0) === 0) await supabase.storage.from(BUCKET_MIDIAS).remove([path]);
    return ok();
  } catch (e) {
    return falha(e);
  }
}

