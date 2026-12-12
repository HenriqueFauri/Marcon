import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { formatBRL } from "@/lib/format";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/ui";
import { FotoProduto } from "@/components/foto-produto";
import { SeloEstoque } from "@/components/selo-estoque";
import { rotuloDoFrete, type PedidoRecebido } from "@/lib/vitrine";
import { Grupo, LinhaInfo } from "../../campos";
import { quandoFoi } from "../linha-do-pedido";
import { AcaoDeStatus } from "./acoes-do-pedido";
import { AndamentoDoPedidoControle } from "./andamento-do-pedido";

export const metadata: Metadata = { title: "Vitrine | Pedido" };

export default async function PedidoPage({ params }: PageProps<"/vitrine/pedidos/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data }, { data: vitrine }, base] = await Promise.all([
    supabase.from("vitrine_pedidos").select("*").eq("id", id).maybeSingle(),
    supabase.from("vitrines").select("slug").maybeSingle(),
    enderecoDoApp(),
  ]);
  if (!data) notFound();
  const p = data as PedidoRecebido;

  // foto e estoque de hoje de cada item, para separar sem abrir o produto
  const ids = [...new Set(p.itens.map((i) => i.produto_id))];
  const [{ data: estoques }, { data: variacoes }, { data: fotos }] = await Promise.all([
    supabase.from("produtos_com_estoque").select("id, estoque_total, alerta_estoque_baixo, unidade_medida").in("id", ids),
    supabase.from("produto_variacoes").select("id, estoque").in("produto_id", ids),
    supabase.from("produto_fotos").select("produto_id, path, variacao_id").in("produto_id", ids).order("ordem").order("created_at"),
  ]);
  const capa = (produtoId: string, variacaoId: string | null) => {
    const doProduto = (fotos ?? []).filter((f) => f.produto_id === produtoId);
    return (doProduto.find((f) => f.variacao_id === variacaoId) ?? doProduto.find((f) => f.variacao_id === null) ?? doProduto[0])?.path;
  };
  const caminhos = [...new Set(p.itens.flatMap((i) => capa(i.produto_id, i.variacao_id) ?? []))];
  const { data: assinadas } = caminhos.length ? await supabase.storage.from("produto-fotos").createSignedUrls(caminhos, 3600) : { data: [] };
  const urls = new Map((assinadas ?? []).map((a) => [a.path, a.signedUrl]));

  const estoqueDoItem = (produtoId: string, variacaoId: string | null) => {
    const e = (estoques ?? []).find((x) => x.id === produtoId);
    if (!e) return null;
    const v = variacaoId ? (variacoes ?? []).find((x) => x.id === variacaoId) : null;
    return {
      estoque_total: Number(v ? v.estoque : (e.estoque_total ?? 0)),
      alerta_estoque_baixo: v ? null : e.alerta_estoque_baixo,
      unidade_medida: e.unidade_medida ?? "un",
    };
  };

  const quando = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(p.created_at));
  const situacao = p.status === "vendido" ? "Virou venda" : p.status === "descartado" ? "Descartado" : quandoFoi(p.created_at);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={p.cliente_nome || "Cliente sem nome"} back={{ href: "/vitrine/pedidos", label: "Pedidos" }} />
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Grupo>
            <p className="text-[13px] text-ink-muted">
              Pedido #{p.codigo} · {quando} · {situacao}
            </p>
            {p.status === "novo" && (
              <>
                <Link href={`/vendas/novo?pedido=${p.id}`} className={`${btnPrimary} w-full py-3`}>
                  Registrar venda
                </Link>
                <AndamentoDoPedidoControle
                  id={p.id}
                  andamento={p.andamento}
                  entrega={p.entrega}
                  aviso={{
                    nome: p.cliente_nome,
                    codigo: p.codigo,
                    link: vitrine && p.token ? `${base}/loja/${vitrine.slug}/pedido/${p.token}` : null,
                  }}
                />
              </>
            )}
            {p.status === "vendido" && p.venda_id && (
              <Link href={`/vendas/${p.venda_id}`} className={`${btnSecondary} w-full py-3`}>
                Ver a venda
              </Link>
            )}
          </Grupo>

          <Grupo titulo="Itens" semPadding>
            {p.itens.map((i, n) => {
              const caminho = capa(i.produto_id, i.variacao_id);
              const estoque = p.status === "novo" ? estoqueDoItem(i.produto_id, i.variacao_id) : null;
              return (
                <div key={n} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
                  <FotoProduto url={caminho ? (urls.get(caminho) ?? null) : null} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[16px] leading-snug text-ink">{i.nome}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted">
                      <span className="tabular-nums">{[i.variacao, `${i.quantidade} x ${formatBRL(Number(i.preco))}`].filter(Boolean).join(" · ")}</span>
                      {estoque && <SeloEstoque produto={estoque} />}
                    </div>
                  </div>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{formatBRL(Number(i.preco) * Number(i.quantidade))}</span>
                </div>
              );
            })}
          </Grupo>
        </div>

        <Grupo titulo="Entrega e pagamento" semPadding rodape={p.frete ? "O frete não entra na venda do app: fica só no total do cliente." : undefined}>
          <LinhaInfo rotulo="Recebe por" valor={p.entrega === "entrega" ? "Entrega" : "Retirada no local"} />
          {p.entrega === "entrega" && (
            <div className="border-t border-line px-4 py-3">
              <p className="whitespace-pre-line text-[15px] text-ink">{p.endereco || "Endereço não informado"}</p>
            </div>
          )}
          <LinhaInfo rotulo="Pagamento" valor={p.pagamento || "Não escolheu"} />
          <LinhaInfo rotulo="Produtos" valor={formatBRL(p.subtotal)} />
          {Number(p.desconto) > 0 && <LinhaInfo rotulo={`Cupom ${p.cupom ?? ""}`.trim()} valor={`−${formatBRL(p.desconto)}`} />}
          {p.entrega === "entrega" && <LinhaInfo rotulo={p.regiao_frete ? `Frete (${p.regiao_frete})` : "Frete"} valor={rotuloDoFrete(p.frete)} />}
          <div className="flex items-baseline justify-between gap-3 border-t border-line px-4 py-3">
            <span className="text-[17px] text-ink">Total</span>
            <span className="text-[22px] font-bold tracking-tight tabular-nums text-ink">{formatBRL(p.total)}</span>
          </div>
        </Grupo>

        {p.status !== "vendido" && (
          <div className="flex flex-col lg:col-start-1">
            <AcaoDeStatus id={p.id} status={p.status} />
          </div>
        )}
      </div>
    </div>
  );
}
