"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import type { LinhaMovimento } from "@/lib/movimento-estoque";
import { Grupo } from "@/components/ajustes";
import { IconBox, IconCart, IconCheck, IconMinus, IconPencil } from "@/components/icons";

const ICONES: Record<LinhaMovimento["tipo"], { Icone: ComponentType<SVGProps<SVGSVGElement>>; tom: string }> = {
  venda: { Icone: IconCart, tom: "bg-fill text-ink-muted" },
  compra: { Icone: IconBox, tom: "bg-positive-tint text-positive" },
  saida: { Icone: IconMinus, tom: "bg-danger-tint text-danger" },
  contagem: { Icone: IconCheck, tom: "bg-fill text-ink-muted" },
  ajuste: { Icone: IconPencil, tom: "bg-fill text-ink-muted" },
};

const A_VISTA = 8;

// Vendas, compras, saídas e contagens numa lista só, com quanto ficou depois de cada uma.
export function Movimento({ linhas, hoje, ontem }: { linhas: LinhaMovimento[]; hoje: string; ontem: string }) {
  const [tudo, setTudo] = useState(false);
  const quando = (data: string) => (data === hoje ? "Hoje" : data === ontem ? "Ontem" : `${data.slice(8)}/${data.slice(5, 7)}${data.slice(0, 4) === hoje.slice(0, 4) ? "" : `/${data.slice(0, 4)}`}`);
  const visiveis = tudo ? linhas : linhas.slice(0, A_VISTA);

  return (
    <Grupo titulo="Movimento" semPadding>
      <ul className="divide-y divide-line">
        {visiveis.map((l) => {
          const { Icone, tom } = ICONES[l.tipo];
          return (
            <li key={l.id} className={`relative flex items-center gap-3 px-4 py-2.5 ${l.href ? "transition hover:bg-fill/40 active:bg-fill" : ""}`}>
              <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl ${tom}`}>
                <Icone width={18} height={18} />
              </span>
              <div className="min-w-0 flex-1">
                {l.href ? (
                  <Link href={l.href} className="block truncate text-[16px] text-ink after:absolute after:inset-0">
                    {l.titulo}
                  </Link>
                ) : (
                  <p className="truncate text-[16px] text-ink">{l.titulo}</p>
                )}
                <p className="line-clamp-2 text-[13px] leading-snug text-ink-muted">
                  {[quando(l.data), l.detalhe].filter(Boolean).join(", ")}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className={`text-[17px] font-semibold ${l.quantidade > 0 ? "text-positive" : "text-ink"}`}>{l.quantidade > 0 ? `+${l.quantidade}` : `−${-l.quantidade}`}</p>
                <p className="text-[13px] text-ink-muted">{l.saldo === null ? "" : l.saldo < 0 ? `faltou ${-l.saldo}` : `ficou ${l.saldo}`}</p>
              </div>
              {(l.tipo === "venda" || l.tipo === "compra") && (
                <p className="hidden w-[104px] shrink-0 text-right text-[15px] tabular-nums text-ink-muted sm:block">{formatBRL(l.valor)}</p>
              )}
              {l.tipo !== "venda" && l.tipo !== "compra" && <span className="hidden w-[104px] shrink-0 sm:block" />}
            </li>
          );
        })}
      </ul>
      {linhas.length > A_VISTA && !tudo && (
        <button type="button" onClick={() => setTudo(true)} className="block w-full border-t border-line px-4 py-3 text-[15px] font-medium text-brand-text transition hover:bg-fill/40">
          Ver os {linhas.length} movimentos
        </button>
      )}
    </Grupo>
  );
}
