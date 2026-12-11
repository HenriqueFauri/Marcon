"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SearchInput } from "@/components/search-input";
import { IconSearch } from "@/components/icons";

// Busca da lista (?q=): no computador o campo fica aberto; no celular vira um ícone ao lado dos
// filtros e abre o campo numa linha própria (já aberto quando há busca valendo).
function Busca() {
  const temBusca = !!useSearchParams().get("q");
  const [aberta, setAberta] = useState(false);
  const mostrar = aberta || temBusca;
  return (
    <>
      <button
        type="button"
        onClick={() => setAberta((a) => !a)}
        aria-label="Buscar"
        aria-expanded={mostrar}
        className={`hairline flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface sm:hidden ${temBusca ? "text-brand-text" : "text-ink-muted"}`}
      >
        <IconSearch width={18} height={18} />
      </button>
      {mostrar && (
        <div className="order-first basis-full sm:hidden">
          <SearchInput placeholder="Buscar cliente, produto ou valor" />
        </div>
      )}
      <div className="hidden min-w-0 flex-1 sm:block sm:order-first">
        <SearchInput placeholder="Buscar cliente, produto ou valor" />
      </div>
    </>
  );
}

export function BuscaVendas() {
  return (
    <Suspense fallback={null}>
      <Busca />
    </Suspense>
  );
}
