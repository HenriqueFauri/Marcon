// Respostas prontas do dono e os dados da conta que preenchem as variáveis. Recebe o cliente
// Supabase já logado (RLS por owner_id, como no site). Separada do service worker para dar para
// testar contra o Staging (teste/respostas-staging.ts). Nada aqui lê conversa.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Resposta } from "./mensagens.ts";
import { preencherVariaveis, type DadosDaConta, type RespostaPronta } from "./respostas.ts";
import { favoritosDaBarra, juntarItens } from "../../src/lib/itens-whatsapp.ts";
import type { TipoMidia } from "./midias.ts";
import { bloqueadosDaConta, esquecerBloqueados, itensGuardados, type Bloqueados } from "./plano-db.ts";

// mídia ligada a uma resposta (parte 3): aparece junto dela, com o botão Anexar
export interface MidiaDaResposta {
  id: string;
  tipo: TipoMidia;
  titulo: string;
  resposta_id: string;
}

export interface RespostasDaConta {
  respostas: RespostaPronta[];
  dados: DadosDaConta;
  midias?: MidiaDaResposta[];
  // itens fora do plano grátis (0088): o painel mostra o selo Guardado e não oferece Inserir nem Anexar
  bloqueados?: Bloqueados;
}

// Link da loja só quando ela está no ar para o cliente: ativa e plano pago ou teste (a mesma regra
// da vitrine_publica), conferido pelo uso_do_plano, que é leve. Guardado por 2 minutos, porque o
// painel recarrega a lista toda vez que volta a ficar visível. Erro não é guardado.
let cacheLink: { ate: number; link: string | null } | null = null;
export function esquecerLinkDaVitrine() {
  cacheLink = null;
  esquecerBloqueados();
}

async function linkDaVitrine(db: SupabaseClient, baseLoja: string): Promise<string | null> {
  if (cacheLink && cacheLink.ate > Date.now()) return cacheLink.link;
  const [{ data: vt, error }, { data: uso, error: erroUso }] = await Promise.all([
    db.from("vitrines").select("slug, ativa").maybeSingle(),
    db.rpc("uso_do_plano"),
  ]);
  if (error || erroUso) return null;
  const plano = (uso as { plano?: string } | null)?.plano;
  const link =
    vt?.ativa && vt.slug && (plano === "pago" || plano === "teste")
      ? `${baseLoja.replace(/\/+$/, "")}/loja/${encodeURIComponent(vt.slug as string)}`
      : null;
  cacheLink = { ate: Date.now() + 2 * 60 * 1000, link };
  return link;
}

// Só os dados que preenchem as variáveis (fluxos automáticos e o autocomplete com / montam o texto na hora).
// getUser busca no servidor; se falhar ou vier sem usuário, cai na sessão guardada (user_metadata), como
// carregarRespostas. `falhou` avisa quem guarda cache para não prender uma falha.
export async function lerDadosDasVariaveis(db: SupabaseClient, baseLoja: string): Promise<{ dados: DadosDaConta; falhou: boolean }> {
  const [{ data: usuario, error }, vitrine] = await Promise.all([db.auth.getUser(), linkDaVitrine(db, baseLoja)]);
  let user = usuario?.user ?? null;
  if (!user) user = (await db.auth.getSession()).data.session?.user ?? null;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  const dados = { negocio: texto(meta.nome_negocio), pix: texto(meta.empresa_pix), endereco: texto(meta.empresa_endereco), telefone: texto(meta.empresa_telefone), vitrine };
  return { dados, falhou: Boolean(error) || !usuario?.user };
}

export async function dadosDasVariaveis(db: SupabaseClient, baseLoja: string): Promise<DadosDaConta> {
  return (await lerDadosDasVariaveis(db, baseLoja)).dados;
}

// Mensagem pronta para a paleta "/"
export interface AtalhoDaMensagem {
  id: string;
  titulo: string;
  atalho: string | null;
  texto: string;
}

// Paleta "/": mensagens já preenchidas e arquivos, sem os itens Guardados do plano grátis. Mensagem que
// fica sem texto depois de preenchida (todas as linhas caíram por variável sem valor) fica fora.
export interface PaletaDaConta {
  mensagens: (AtalhoDaMensagem & { favorito: boolean })[];
  midias: { id: string; tipo: TipoMidia; titulo: string; duracao: number | null; tamanho: number; mime: string; path: string; favorito: boolean }[];
}

export async function carregarPaleta(db: SupabaseClient, baseLoja: string): Promise<Resposta<PaletaDaConta>> {
  const r = await carregarRespostas(db, baseLoja);
  if (!r.ok) return r;
  const { respostas, dados, bloqueados } = r.dados;
  const guardados = bloqueados ? itensGuardados(bloqueados) : new Set<string>();
  const mensagens = respostas
    .filter((x) => !guardados.has(x.id))
    .map((x) => ({ id: x.id, titulo: x.titulo, atalho: x.atalho, texto: preencherVariaveis(x.texto, dados), favorito: !!x.favorito }))
    .filter((x) => x.texto.trim() !== "");
  const { data } = await db.from("midias").select("id, tipo, titulo, duracao, tamanho, mime, path, favorito").order("created_at", { ascending: false }).limit(200);
  const midias = ((data ?? []) as PaletaDaConta["midias"]).filter((m) => !guardados.has(m.id));
  return { ok: true, dados: { mensagens, midias } };
}

export async function carregarRespostas(db: SupabaseClient, baseLoja: string): Promise<Resposta<RespostasDaConta>> {
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  // getUser busca no servidor: pega Pix, endereço e telefone que o dono acabou de mudar no app
  const [{ data: usuario }, lista, vitrine, ligadas, bloqueados] = await Promise.all([
    db.auth.getUser(),
    db.from("respostas_prontas").select("id, titulo, texto, atalho, ordem, favorito").order("ordem").order("created_at"),
    linkDaVitrine(db, baseLoja),
    // sem a tabela (banco sem a 0074) ou com erro, as respostas seguem sem mídia
    db.from("midias").select("id, tipo, titulo, resposta_id").not("resposta_id", "is", null).order("created_at"),
    bloqueadosDaConta(db),
  ]);
  if (lista.error) return { ok: false, erro: "Não deu para carregar as respostas. Tente de novo." };
  const meta = (usuario.user?.user_metadata ?? sessao.session.user.user_metadata ?? {}) as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return {
    ok: true,
    dados: {
      respostas: (lista.data ?? []) as RespostaPronta[],
      dados: {
        negocio: texto(meta.nome_negocio),
        pix: texto(meta.empresa_pix),
        endereco: texto(meta.empresa_endereco),
        telefone: texto(meta.empresa_telefone),
        vitrine,
      },
      midias: ligadas.error ? [] : ((ligadas.data ?? []) as MidiaDaResposta[]),
      bloqueados,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Barra de favoritos (acima da caixa do WhatsApp): mensagens com o texto já preenchido e arquivos.
// Leve: só o que é favorito.

export interface FavoritoDaBarra {
  tipo: "mensagem" | TipoMidia | "fluxo";
  id: string;
  titulo: string;
  // mensagem: o texto pronto para a caixa, com as variáveis preenchidas
  texto?: string;
  // áudio: segundos, para a confirmação de voz
  duracao?: number | null;
}

export async function carregarFavoritos(db: SupabaseClient, baseLoja: string): Promise<Resposta<FavoritoDaBarra[]>> {
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const [{ data: usuario }, respostas, midias, fluxosFav, vitrine, bloqueados] = await Promise.all([
    db.auth.getUser(),
    db.from("respostas_prontas").select("id, titulo, texto, atalho").eq("favorito", true).order("ordem").order("created_at").limit(30),
    db.from("midias").select("id, tipo, titulo, nome_arquivo, duracao").eq("favorito", true).order("created_at", { ascending: false }).limit(30),
    // fluxo favorito e ligado; sem a coluna (banco sem a 0079) ou com erro, a barra segue sem fluxo
    db.from("fluxos").select("id, titulo").eq("favorito", true).eq("ativo", true).order("ordem").order("created_at").limit(30),
    linkDaVitrine(db, baseLoja),
    bloqueadosDaConta(db),
  ]);
  if (respostas.error && midias.error) return { ok: false, erro: "Não deu para carregar os favoritos." };
  const meta = (usuario.user?.user_metadata ?? sessao.session.user.user_metadata ?? {}) as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  const dados: DadosDaConta = {
    negocio: texto(meta.nome_negocio),
    pix: texto(meta.empresa_pix),
    endereco: texto(meta.empresa_endereco),
    telefone: texto(meta.empresa_telefone),
    vitrine,
  };
  // item guardado (fora do plano grátis) não vira atalho na barra
  const guardados = itensGuardados(bloqueados);
  const msgs = ((respostas.data ?? []) as { id: string; titulo: string; texto: string; atalho: string | null }[]).filter((m) => !guardados.has(m.id));
  const arqs = ((midias.data ?? []) as { id: string; tipo: TipoMidia; titulo: string; nome_arquivo: string }[]).filter((m) => !guardados.has(m.id));
  const itens = favoritosDaBarra(
    juntarItens(
      msgs.map((m) => ({ ...m, favorito: true })),
      arqs.map((m) => ({ ...m, favorito: true })),
    ),
  );
  const porId = new Map(msgs.map((m) => [m.id, m]));
  const duracoes = new Map(((midias.data ?? []) as { id: string; duracao?: number | null }[]).map((m) => [m.id, m.duracao ?? null]));
  // fluxos entram por último (fluxo não é Item); o total continua cortado em 30
  const fluxos: FavoritoDaBarra[] = fluxosFav.error ? [] : ((fluxosFav.data ?? []) as { id: string; titulo: string }[]).filter((f) => !bloqueados.fluxos.includes(f.id)).map((f) => ({ tipo: "fluxo", id: f.id, titulo: f.titulo }));
  const principais = itens.map((i): FavoritoDaBarra =>
      i.tipo === "mensagem"
        ? { tipo: "mensagem", id: i.id, titulo: i.titulo, texto: preencherVariaveis(porId.get(i.id)?.texto ?? "", dados) }
        : { tipo: i.tipo as TipoMidia, id: i.id, titulo: i.titulo, duracao: duracoes.get(i.id) ?? null },
    );
  return { ok: true, dados: [...principais, ...fluxos].slice(0, 30) };
}
