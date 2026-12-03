"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { falha, ok, type ActionResult } from "@/lib/action";
import { ehUuid } from "@/lib/respostas";
import { nomeDaCopia } from "@/lib/itens-whatsapp";
import {
  LIMITE_FLUXOS,
  LIMITE_TITULO_FLUXO,
  REINICIAR_MAX_H,
  conferirTituloFluxo,
  copiarGrafo,
  grafoInicial,
  lerGrafo,
  validarGrafo,
} from "@/lib/fluxos";

// Fluxos automáticos (/zap/fluxos). Toda action confere o login; a RLS e os gatilhos da 0079 conferem
// de novo posse, forma do grafo, limite de fluxos e que só liga fluxo com um Iniciar. O grafo que vem
// do navegador passa por lerGrafo (só o formato conhecido) e por validarGrafo antes de ficar ligado.

function atualizar(id?: string) {
  revalidatePath("/zap", "layout");
  if (id) revalidatePath(`/zap/fluxos/${id}`);
}

async function usuario() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const SEM_SESSAO: ActionResult = { ok: false, error: "Sua sessão expirou. Entre novamente." };
const NAO_ACHEI: ActionResult = { ok: false, error: "Fluxo não encontrado." };

function erroDoLimite(e: { message?: string } | null): ActionResult {
  if (e?.message?.includes("30 fluxos")) return { ok: false, error: `Limite de ${LIMITE_FLUXOS} fluxos por conta.` };
  return falha(e);
}

export async function criarFluxo(titulo: string): Promise<ActionResult> {
  try {
    const t = conferirTituloFluxo(titulo);
    if (!t.ok) return { ok: false, error: t.erro };
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: ultimo } = await supabase.from("fluxos").select("ordem").order("ordem", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase
      .from("fluxos")
      .insert({ titulo: t.titulo, grafo: grafoInicial(), ordem: Math.min(10000, (ultimo?.ordem ?? -1) + 1) })
      .select("id")
      .single();
    if (error) return erroDoLimite(error);
    atualizar();
    return { ok: true, id: data.id as string };
  } catch (e) {
    return falha(e);
  }
}

// Salva nome, grafo e intervalo de reinício. Se o fluxo está ligado e o grafo novo não passa no
// validador, salva desligado e avisa (nunca fica ligado um fluxo quebrado).
export async function salvarFluxo(id: string, dados: { titulo: string; grafo: unknown; reiniciarHoras: number }): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return NAO_ACHEI;
    const t = conferirTituloFluxo(dados.titulo);
    if (!t.ok) return { ok: false, error: t.erro };
    const horas = Math.round(Number(dados.reiniciarHoras));
    if (!Number.isFinite(horas) || horas < 1 || horas > REINICIAR_MAX_H) return { ok: false, error: `Intervalo para recomeçar entre 1 e ${REINICIAR_MAX_H} horas.` };
    const grafo = lerGrafo(dados.grafo);
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: atual } = await supabase.from("fluxos").select("ativo").eq("id", id).maybeSingle();
    if (!atual) return NAO_ACHEI;
    const valido = validarGrafo(grafo).ok;
    const desligar = atual.ativo && !valido;
    const { error } = await supabase
      .from("fluxos")
      .update({ titulo: t.titulo, grafo, reiniciar_horas: horas, ...(desligar ? { ativo: false } : {}) })
      .eq("id", id);
    if (error) return falha(error);
    atualizar(id);
    return ok(desligar ? "Salvo e desligado: arrume os avisos para ligar de novo." : "Fluxo salvo.");
  } catch (e) {
    return falha(e);
  }
}

// Ligar confere o grafo salvo no banco (não o da tela), com o mesmo validador da extensão.
export async function ligarFluxo(id: string, ativo: boolean): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return NAO_ACHEI;
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    if (ativo) {
      const { data } = await supabase.from("fluxos").select("grafo").eq("id", id).maybeSingle();
      if (!data) return NAO_ACHEI;
      const v = validarGrafo(lerGrafo(data.grafo));
      if (!v.ok) return { ok: false, error: `Para ligar, arrume: ${v.erros[0].mensagem}` };
    }
    const { data, error } = await supabase.from("fluxos").update({ ativo: ativo === true }).eq("id", id).select("id");
    if (error) return falha(error);
    if (!data?.length) return NAO_ACHEI;
    atualizar(id);
    return ok(ativo ? "Fluxo ligado. Roda com os Fluxos ligados no painel da extensão." : "Fluxo desligado.");
  } catch (e) {
    return falha(e);
  }
}

export async function favoritarFluxo(id: string, favorito: boolean): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return NAO_ACHEI;
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data, error } = await supabase.from("fluxos").update({ favorito: favorito === true }).eq("id", id).select("id");
    if (error) return falha(error);
    if (!data?.length) return NAO_ACHEI;
    atualizar();
    return ok();
  } catch (e) {
    return falha(e);
  }
}

// A cópia nasce desligada, com ids novos nos passos
export async function duplicarFluxo(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return NAO_ACHEI;
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data: f } = await supabase.from("fluxos").select("titulo, grafo, reiniciar_horas, ordem").eq("id", id).maybeSingle();
    if (!f) return NAO_ACHEI;
    const { data, error } = await supabase
      .from("fluxos")
      .insert({
        titulo: nomeDaCopia(f.titulo as string, LIMITE_TITULO_FLUXO),
        grafo: copiarGrafo(lerGrafo(f.grafo)),
        reiniciar_horas: f.reiniciar_horas,
        ordem: Math.min(10000, Number(f.ordem) + 1),
        ativo: false,
      })
      .select("id")
      .single();
    if (error) return erroDoLimite(error);
    atualizar();
    return { ok: true, id: data.id as string, message: "Fluxo duplicado, desligado." };
  } catch (e) {
    return falha(e);
  }
}

// Apagar tira o fluxo; o histórico das execuções fica (sem o fluxo), mas deixa de travar o reinício
// daquele fluxo (a cópia de um fluxo apagado pode rodar de novo para o mesmo contato)
export async function apagarFluxo(id: string): Promise<ActionResult> {
  try {
    if (!ehUuid(id)) return NAO_ACHEI;
    const { supabase, user } = await usuario();
    if (!user) return SEM_SESSAO;
    const { data, error } = await supabase.from("fluxos").delete().eq("id", id).select("id");
    if (error) return falha(error);
    if (!data?.length) return NAO_ACHEI;
    atualizar();
    return ok("Fluxo apagado.");
  } catch (e) {
    return falha(e);
  }
}
