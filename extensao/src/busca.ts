// Busca de produtos do dono. Recebe o cliente Supabase já logado (RLS por owner_id vale como no site).
// Separada do service worker para dar para testar contra o Staging (teste/busca-staging.mjs).
import type { SupabaseClient } from "@supabase/supabase-js";
import { linkDoProduto, termoSeguro, type ProdutoBusca } from "./formatar.ts";
import type { Resposta } from "./mensagens.ts";


interface LinhaProduto {
  id: string;
  nome: string;
  marca: string | null;
  sku: string | null;
  codigo_barras: string | null;
  preco_varejo: number | string;
  custo: number | string | null;
  estoque_atual: number;
  tem_variacoes: boolean;
  na_vitrine: boolean;
  produto_variacoes: { id: string; nome_combinacao: string; preco_venda: number | string | null; custo: number | string | null; estoque: number; sku: string | null; created_at: string }[];
}

const CAMPOS =
  "id, nome, marca, sku, codigo_barras, preco_varejo, custo, estoque_atual, tem_variacoes, na_vitrine, produto_variacoes(id, nome_combinacao, preco_venda, custo, estoque, sku, created_at)";

// Produtos com link que vale: os que a própria vitrine pública devolve (vitrine ativa, plano pago
// ou teste, produto na vitrine e ativo). Guardado por 2 minutos para não pesar a cada tecla.
let cacheVitrine: { ate: number; slug: string | null; ids: Set<string> } | null = null;
export function esquecerVitrine() {
  cacheVitrine = null;
}

// Com erro de rede ou do banco, não guarda nada: devolve sem link e com conferida = false, para o
// painel não afirmar que a loja está fora do ar.
async function produtosComLink(db: SupabaseClient): Promise<{ slug: string | null; ids: Set<string>; conferida: boolean }> {
  if (cacheVitrine && cacheVitrine.ate > Date.now()) return { ...cacheVitrine, conferida: true };
  let slug: string | null = null;
  const ids = new Set<string>();
  const semConferir = { slug: null, ids: new Set<string>(), conferida: false };
  const { data: vt, error: erroVitrine } = await db.from("vitrines").select("slug, ativa").maybeSingle();
  if (erroVitrine) return semConferir;
  if (vt?.ativa && vt.slug) {
    const { data, error } = await db.rpc("vitrine_publica", { p_slug: vt.slug });
    if (error) return semConferir;
    const lista = (data as { produtos?: { id: string }[] } | null)?.produtos ?? [];
    if (lista.length > 0) {
      slug = vt.slug;
      for (const p of lista) ids.add(p.id);
    }
  }
  cacheVitrine = { ate: Date.now() + 2 * 60 * 1000, slug, ids };
  return { ...cacheVitrine, conferida: true };
}

interface Capa {
  url: string;
  path: string;
  total: number;
}

async function capas(db: SupabaseClient, ids: string[]): Promise<Map<string, Capa>> {
  const capas = new Map<string, Capa>();
  if (ids.length === 0) return capas;
  const { data } = await db.from("produto_capas").select("produto_id, path, total_fotos").in("produto_id", ids);
  const caminhos = [...new Set((data ?? []).map((c) => c.path as string))];
  if (caminhos.length === 0) return capas;
  const { data: assinadas } = await db.storage.from("produto-fotos").createSignedUrls(caminhos, 3600);
  // caminho sem arquivo (erro na assinatura) não gera URL: a capa cai direto na inicial
  const porCaminho = new Map((assinadas ?? []).filter((a) => !a.error && a.path && a.signedUrl).map((a) => [a.path as string, a.signedUrl]));
  for (const c of data ?? []) {
    const url = porCaminho.get(c.path as string);
    if (url) capas.set(c.produto_id as string, { url, path: c.path as string, total: Number(c.total_fotos) || 1 });
  }
  return capas;
}

export async function buscarProdutos(db: SupabaseClient, bruto: string, baseLoja: string): Promise<Resposta<ProdutoBusca[]>> {
  const termo = termoSeguro(bruto);
  if (termo.length < 2) return { ok: true, dados: [] };
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };

  // Cada palavra tem de aparecer em nome, marca, SKU ou código de barras (ilike).
  let consulta = db.from("produtos").select(CAMPOS).eq("status", "ativo");
  for (const palavra of termo.split(" ")) {
    const p = `%${palavra}%`;
    consulta = consulta.or(`nome.ilike.${p},marca.ilike.${p},sku.ilike.${p},codigo_barras.ilike.${p}`);
  }
  const [principal, porVariacao] = await Promise.all([
    consulta.order("nome").limit(20),
    db.from("produto_variacoes").select("produto_id").ilike("sku", `%${termo}%`).limit(20),
  ]);
  if (principal.error) return { ok: false, erro: "Não deu para buscar agora. Tente de novo." };

  const linhas = (principal.data ?? []) as unknown as LinhaProduto[];
  const achados = new Set(linhas.map((l) => l.id));
  const faltam = [...new Set((porVariacao.data ?? []).map((v) => v.produto_id as string))].filter((id) => !achados.has(id));
  if (faltam.length > 0) {
    const { data } = await db.from("produtos").select(CAMPOS).eq("status", "ativo").in("id", faltam);
    linhas.push(...((data ?? []) as unknown as LinhaProduto[]));
  }

  return { ok: true, dados: await montar(db, linhas, baseLoja) };
}

// Primeira foto de cada variação (para anexar a foto daquela opção)
async function fotosDasVariacoes(db: SupabaseClient, produtos: string[]): Promise<Map<string, string>> {
  const fotos = new Map<string, string>();
  if (produtos.length === 0) return fotos;
  const { data } = await db.from("produto_fotos").select("variacao_id, path").in("produto_id", produtos).not("variacao_id", "is", null).order("ordem").order("created_at");
  for (const f of data ?? []) {
    const id = f.variacao_id as string;
    if (!fotos.has(id)) fotos.set(id, f.path as string);
  }
  return fotos;
}

// Linhas do banco viram o que o painel mostra: capa assinada, variações, link da vitrine quando vale
async function montar(db: SupabaseClient, linhas: LinhaProduto[], baseLoja: string): Promise<ProdutoBusca[]> {
  const ids = linhas.map((l) => l.id);
  const comVariacoes = linhas.filter((l) => l.tem_variacoes).map((l) => l.id);
  const [fotos, vitrine, porVariacao] = await Promise.all([capas(db, ids), produtosComLink(db), fotosDasVariacoes(db, comVariacoes)]);

  const dados: ProdutoBusca[] = linhas.map((l) => {
    const preco = Number(l.preco_varejo) || 0;
    const custo = Number(l.custo) || 0;
    const variacoes = l.tem_variacoes
      ? [...(l.produto_variacoes ?? [])]
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((v) => ({
            id: v.id,
            nome: v.nome_combinacao,
            preco: v.preco_venda === null || v.preco_venda === "" ? preco : Number(v.preco_venda),
            custo: v.custo === null || v.custo === "" ? custo : Number(v.custo),
            estoque: v.estoque,
            sku: v.sku,
            fotoPath: porVariacao.get(v.id) ?? null,
          }))
      : [];
    return {
      id: l.id,
      nome: l.nome,
      marca: l.marca,
      sku: l.sku,
      codigoBarras: l.codigo_barras,
      preco,
      custo,
      estoque: l.estoque_atual,
      naVitrine: l.na_vitrine,
      vitrineConferida: vitrine.conferida,
      capa: fotos.get(l.id)?.url ?? null,
      capaPath: fotos.get(l.id)?.path ?? null,
      totalFotos: fotos.get(l.id)?.total ?? 0,
      variacoes,
      link: vitrine.slug && vitrine.ids.has(l.id) ? linkDoProduto(baseLoja, vitrine.slug, l.id) : null,
    };
  });
  return dados;
}

// Aba Produtos com a busca vazia: os produtos ativos da conta em ordem de nome, 30 por página
export const POR_PAGINA = 30;
export async function listarProdutos(db: SupabaseClient, pagina: number, baseLoja: string): Promise<Resposta<{ produtos: ProdutoBusca[]; temMais: boolean }>> {
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const de = Math.max(0, Math.floor(pagina)) * POR_PAGINA;
  // um a mais que a página, para saber se tem a próxima
  const { data, error } = await db.from("produtos").select(CAMPOS).eq("status", "ativo").order("nome").order("id").range(de, de + POR_PAGINA);
  if (error) return { ok: false, erro: "Não deu para carregar os produtos. Tente de novo." };
  const linhas = (data ?? []) as unknown as LinhaProduto[];
  const temMais = linhas.length > POR_PAGINA;
  return { ok: true, dados: { produtos: await montar(db, linhas.slice(0, POR_PAGINA), baseLoja), temMais } };
}

// Catálogo da conta para a aba Responder, a sugestão pela mensagem e a paleta "/": até 500 produtos
// ativos em ordem de nome, em fatias de 100 (o filtro "in" das capas tem limite de tamanho).
export const MAX_CATALOGO = 500;
export async function carregarCatalogo(db: SupabaseClient, baseLoja: string): Promise<Resposta<ProdutoBusca[]>> {
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const { data, error } = await db.from("produtos").select(CAMPOS).eq("status", "ativo").order("nome").order("id").range(0, MAX_CATALOGO - 1);
  if (error) return { ok: false, erro: "Não deu para carregar os produtos. Tente de novo." };
  const linhas = (data ?? []) as unknown as LinhaProduto[];
  const fatias: LinhaProduto[][] = [];
  for (let i = 0; i < linhas.length; i += 100) fatias.push(linhas.slice(i, i + 100));
  const montadas = await Promise.all(fatias.map((f) => montar(db, f, baseLoja)));
  return { ok: true, dados: montadas.flat() };
}

// Aba Mídia: produtos com foto no estoque, para anexar a foto direto dali. Sem termo, os primeiros 30
// com foto em ordem de nome; com termo, a mesma busca da aba Produtos, só os que têm foto.
export type ProdutoComFoto = Pick<ProdutoBusca, "id" | "nome" | "capa" | "capaPath" | "totalFotos">;

export async function produtosComFoto(db: SupabaseClient, bruto: string, baseLoja: string): Promise<Resposta<ProdutoComFoto[]>> {
  const resumo = (p: ProdutoComFoto): ProdutoComFoto => ({ id: p.id, nome: p.nome, capa: p.capa, capaPath: p.capaPath, totalFotos: p.totalFotos });
  if (termoSeguro(bruto).length >= 2) {
    const r = await buscarProdutos(db, bruto, baseLoja);
    return r.ok ? { ok: true, dados: r.dados.filter((p) => p.capaPath).map(resumo) } : r;
  }
  const { data: sessao } = await db.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const { data: comFoto, error } = await db.from("produto_capas").select("produto_id").limit(1000);
  if (error) return { ok: false, erro: "Não deu para carregar os produtos. Tente de novo." };
  const ids = [...new Set((comFoto ?? []).map((c) => c.produto_id as string))];
  if (ids.length === 0) return { ok: true, dados: [] };
  const { data, error: erroProdutos } = await db.from("produtos").select("id, nome").eq("status", "ativo").in("id", ids.slice(0, 150)).order("nome").limit(30);
  if (erroProdutos) return { ok: false, erro: "Não deu para carregar os produtos. Tente de novo." };
  const linhas = (data ?? []) as { id: string; nome: string }[];
  const fotos = await capas(db, linhas.map((l) => l.id));
  return {
    ok: true,
    dados: linhas.flatMap((l) => {
      const f = fotos.get(l.id);
      return f ? [{ id: l.id, nome: l.nome, capa: f.url, capaPath: f.path, totalFotos: f.total }] : [];
    }),
  };
}

// Um produto pelo id (fluxo automático com nó Produto): o mesmo texto da aba Produtos, com preço e
// "Disponível" ou "Sob consulta", nunca a quantidade. Produto inativo ou de outra conta: nada.
export async function produtoPorId(db: SupabaseClient, id: string, baseLoja: string): Promise<ProdutoBusca | null> {
  const { data, error } = await db.from("produtos").select(CAMPOS).eq("status", "ativo").eq("id", id).maybeSingle();
  if (error || !data) return null;
  const [p] = await montar(db, [data as unknown as LinhaProduto], baseLoja);
  return p ?? null;
}
