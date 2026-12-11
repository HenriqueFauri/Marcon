"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconChevronDown } from "@/components/icons";

// Menu que abre por cima da tela: lista suspensa no computador, folha de baixo no celular.
// Os filhos são links; tocar em um (ou fora, ou Esc) fecha. Serve a qualquer filtro que mude a URL.
export function MenuPopover({
  rotulo,
  destaque = false,
  titulo,
  alinhar = "esquerda",
  className = "",
  embutido = false,
  children,
}: {
  rotulo: ReactNode;
  // há um filtro valendo: o rótulo ganha a cor da marca
  destaque?: boolean;
  // título pequeno da folha no celular
  titulo: string;
  alinhar?: "esquerda" | "direita";
  className?: string;
  // sem borda e fundo próprios: o botão vive dentro de outra pílula (setas de mês)
  embutido?: boolean;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-label={embutido ? titulo : undefined}
        className={`flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-[15px] transition active:bg-fill ${
          embutido ? "px-1 text-[14px] font-semibold sm:px-3.5 sm:text-[15px]" : "hairline bg-surface px-3.5"
        } ${destaque ? "font-semibold text-brand-text" : "text-ink"}`}
      >
        {rotulo}
        <IconChevronDown width={14} height={14} className="shrink-0 text-ink-muted" />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-[45] bg-black/40 sm:hidden" aria-hidden="true" onClick={() => setAberto(false)} />
          <div
            onClick={(e) => (e.target as HTMLElement).closest("a") && setAberto(false)}
            className={`fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-3xl bg-surface px-4 pb-8 pt-2 shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-12 sm:max-h-none sm:w-60 sm:overflow-visible sm:rounded-2xl sm:p-1.5 sm:shadow-xl sm:ring-1 sm:ring-line ${
              alinhar === "direita" ? "sm:right-0" : "sm:left-0"
            }`}
          >
            <div className="mx-auto mb-3 mt-1 h-1.5 w-9 rounded-full bg-line sm:hidden" aria-hidden="true" />
            <p className="px-1 pb-2 text-[13px] uppercase text-ink-muted sm:hidden">{titulo}</p>
            {children}
          </div>
        </>
      )}
    </div>
  );
}

// Linha de um MenuPopover: link com visto na opção que vale.
export function ItemMenu({ children, ativo, href }: { children: ReactNode; ativo: boolean; href: string }) {
  return (
    <Link
      aria-current={ativo ? "true" : undefined}
      href={href}
      replace
      className={`flex items-center justify-between gap-3 border-t border-line px-1 py-3.5 text-[17px] first-of-type:border-t-0 sm:rounded-xl sm:border-0 sm:px-3 sm:py-2 sm:text-[15px] sm:hover:bg-fill ${
        ativo ? "font-semibold text-ink" : "text-ink"
      }`}
    >
      <span className="min-w-0 truncate">{children}</span>
      {ativo && (
        <span aria-hidden="true" className="text-brand-text">
          ✓
        </span>
      )}
    </Link>
  );
}
