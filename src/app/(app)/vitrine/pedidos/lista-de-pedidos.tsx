"use client";

import { useState, type ReactNode } from "react";
import { EmptyState, inputClass } from "@/components/ui";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
import type { PedidoRecebido } from "@/lib/vitrine";
import { LinhaDoPedido } from "./linha-do-pedido";

export type FiltroDePedido = "novo" | "vendido" | "descartado" | "todos";

const FILTROS: { valor: FiltroDePedido; rotulo: string }[] = [
  { valor: "novo", rotulo: "Novos" },
  { valor: "vendido", rotulo: "Vendidos" },
  { valor: "descartado", rotulo: "Descartados" },
  { valor: "todos", rotulo: "Todos" },
];

// Busca por nome ou código (o código vem na mensagem do WhatsApp) e filtro por situação.
export function ListaDePedidos({ pedidos, filtro, vazio }: { pedidos: PedidoRecebido[]; filtro: FiltroDePedido; vazio: ReactNode }) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim().replace(/^#/, "").toLowerCase();
  const visiveis = termo ? pedidos.filter((p) => `${p.cliente_nome ?? ""} ${p.codigo}`.toLowerCase().includes(termo)) : pedidos;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nome ou código"
          aria-label="Buscar nome ou código"
          className={`${inputClass} min-w-0 flex-1`}
        />
        <MenuPopover rotulo={FILTROS.find((f) => f.valor === filtro)?.rotulo} titulo="Mostrar" alinhar="direita" className="shrink-0">
          {FILTROS.map((f) => (
            <ItemMenu key={f.valor} href={`/vitrine/pedidos?status=${f.valor}`} ativo={f.valor === filtro}>
              {f.rotulo}
            </ItemMenu>
          ))}
        </MenuPopover>
      </div>
      {visiveis.length === 0 ? (
        <EmptyState title="Nenhum pedido aqui" description={termo ? `Nada corresponde a “${busca.trim()}”.` : vazio} />
      ) : (
        <div className="hairline overflow-hidden rounded-3xl bg-surface">
          {visiveis.map((p) => (
            <LinhaDoPedido key={p.id} pedido={p} />
          ))}
        </div>
      )}
    </div>
  );
}
