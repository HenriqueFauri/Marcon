"use client";

import { Suspense } from "react";
import { SearchInput } from "@/components/search-input";

// Busca da lista (?q=): sempre visível, ocupa a largura que sobra na barra (a linha toda no celular).
export function BuscaVendas() {
  return (
    <Suspense fallback={<div className="h-10 min-w-0 basis-full sm:flex-1 sm:basis-auto" />}>
      <SearchInput placeholder="Buscar cliente, produto ou valor" className="min-w-0 basis-full sm:flex-1 sm:basis-auto" />
    </Suspense>
  );
}
