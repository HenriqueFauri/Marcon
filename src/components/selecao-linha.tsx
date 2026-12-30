"use client";

import { useEffect, useRef, useState } from "react";
import { IconChevronDown } from "./icons";
import { valorLinha } from "./ui";

export interface OpcaoLinha {
  valor: string;
  label: string;
}

// lista aberta perto do rodapé: rola até caber, com folga pra barra fixa de baixo (scroll-mb)
const mostrar = (lista: HTMLElement | null) => lista?.scrollIntoView({ block: "nearest" });

// Escolha de uma opção numa linha de formulário (LinhaCampo). No celular fica o seletor do aparelho,
// que já é a melhor tela para escolher; no computador abre uma lista no padrão do app, em vez da
// lista nativa do navegador (que não segue o claro e o escuro nem os cantos do resto da tela).
export function SelecaoLinha({
  valor,
  opcoes,
  onMudar,
  rotulo,
}: {
  valor: string;
  opcoes: OpcaoLinha[];
  onMudar: (valor: string) => void;
  rotulo: string;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const atual = opcoes.find((o) => o.valor === valor) ?? opcoes[0];

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <>
      <select value={valor} onChange={(e) => onMudar(e.target.value)} aria-label={rotulo} className={`${valorLinha} sm:hidden`}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.label}
          </option>
        ))}
      </select>

      <div ref={raiz} className="relative hidden sm:block">
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-haspopup="listbox"
          aria-expanded={aberto}
          aria-label={rotulo}
          className={`${valorLinha} flex items-center justify-end gap-1.5 ${valor ? "text-ink" : ""}`}
        >
          <span className="truncate">{atual?.label}</span>
          <IconChevronDown width={14} height={14} className={`shrink-0 text-ink-muted transition ${aberto ? "rotate-180" : ""}`} />
        </button>
        {aberto && (
          // dentro de um <label>: o clique no vão da lista não pode reabrir o botão
          <ul
            ref={mostrar}
            role="listbox"
            aria-label={rotulo}
            onClick={(e) => e.preventDefault()}
            className="hairline absolute right-0 top-full z-30 mt-2 max-h-80 scroll-mb-24 min-w-[15rem] overflow-y-auto rounded-2xl bg-surface p-1.5 shadow-lg shadow-black/15"
          >
            {opcoes.map((o) => {
              const ativa = o.valor === valor;
              return (
                <li key={o.valor} role="option" aria-selected={ativa}>
                  <button
                    type="button"
                    onClick={() => {
                      onMudar(o.valor);
                      setAberto(false);
                    }}
                    className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[15px] transition hover:bg-fill ${
                      ativa ? "font-semibold text-ink" : "text-ink-2"
                    } ${o.valor === "" ? "text-ink-muted" : ""}`}
                  >
                    <span className="truncate">{o.label}</span>
                    {ativa && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-brand-text" aria-hidden="true">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
