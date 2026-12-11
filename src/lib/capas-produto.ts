import type { createClient } from "@/lib/supabase/server";

// Capa só dos produtos pedidos: lê a view produto_capas filtrada e assina esses caminhos.
// Devolve produto_id → link assinado (1 hora). Produto sem foto fica de fora do mapa.
export async function capasDosProdutos(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]) {
  const fotos = new Map<string, string>();
  if (ids.length === 0) return fotos;
  const { data: capas } = await supabase.from("produto_capas").select("produto_id, path").in("produto_id", [...new Set(ids)]);
  const caminhos = [...new Set((capas ?? []).map((c) => c.path as string))];
  if (caminhos.length === 0) return fotos;
  const { data: assinadas } = await supabase.storage.from("produto-fotos").createSignedUrls(caminhos, 3600);
  const url = new Map((assinadas ?? []).map((a) => [a.path, a.signedUrl]));
  for (const c of capas ?? []) {
    const link = url.get(c.path as string);
    if (link) fotos.set(c.produto_id as string, link);
  }
  return fotos;
}
