import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import type { PedidoRecebido } from "@/lib/vitrine";
import { ListaDePedidos, type FiltroDePedido } from "./lista-de-pedidos";

export const metadata: Metadata = { title: "Vitrine | Pedidos" };

const VAZIO: Record<FiltroDePedido, string> = {
  novo: "Quando um cliente tocar em Enviar pedido na sua loja, ele aparece aqui.",
  vendido: "Nenhum pedido virou venda ainda.",
  descartado: "Nenhum pedido descartado.",
  todos: "A loja ainda não recebeu pedidos.",
};

// Pedidos montados na loja. O cliente pode desistir no WhatsApp, então pedido aqui não quer dizer
// pedido enviado: o código (#K7P2Q) na mensagem do Zap ajuda a conferir.
export default async function VitrinePedidosPage({ searchParams }: PageProps<"/vitrine/pedidos">) {
  const { status: bruto } = await searchParams;
  const filtro = (Object.keys(VAZIO) as FiltroDePedido[]).find((f) => f === bruto) ?? "novo";
  const supabase = await createClient();
  let consulta = supabase.from("vitrine_pedidos").select("*").order("created_at", { ascending: false }).limit(100);
  if (filtro !== "todos") consulta = consulta.eq("status", filtro);
  const { data } = await consulta;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Pedidos" back={{ href: "/vitrine", label: "Vitrine" }} />
      <ListaDePedidos pedidos={(data ?? []) as PedidoRecebido[]} filtro={filtro} vazio={VAZIO[filtro]} />
    </div>
  );
}
