"use client";

import { useRef, useState } from "react";
import { IconChevronDown } from "@/components/icons";
import { VARIAVEIS_DE_FONTE } from "@/app/loja/fontes";
import { FONTES_DA_LOJA, type FonteVitrine } from "@/lib/vitrine-fontes";

// Seletor de fonte: cada opção aparece escrita na própria fonte. Abre no lugar (um popup seria
// cortado pelo cartão do grupo).
export function SeletorDeFonte({ valor, onMudar }: { valor: FonteVitrine; onMudar: (v: FonteVitrine) => void }) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const atual = FONTES_DA_LOJA.find((f) => f.valor === valor) ?? FONTES_DA_LOJA[0];

  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  return (
    <div className={VARIAVEIS_DE_FONTE} onKeyDown={(e) => e.key === "Escape" && aberto && fechar()}>
      <input type="hidden" name="fonte" value={valor} />
      <button
        ref={botao}
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        aria-label={`Fonte da loja: ${atual.nome}`}
        className="flex w-full items-center gap-3 rounded-2xl bg-fill px-3.5 py-2.5 text-left transition hover:bg-fill-strong"
      >
        <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-[20px] text-ink ${atual.classe}`}>
          <b className="font-semibold">Aa</b>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[17px] text-ink ${atual.classe}`}>{atual.nome}</span>
          <span className="block truncate text-[13px] text-ink-muted">{atual.resumo}</span>
        </span>
        <IconChevronDown width={18} height={18} className={`shrink-0 text-ink-muted transition-transform motion-reduce:transition-none ${aberto ? "rotate-180" : ""}`} />
      </button>
      {aberto && (
        <ul className="entra mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Fontes disponíveis">
          {FONTES_DA_LOJA.map((f) => {
            const ativo = f.valor === valor;
            return (
              <li key={f.valor}>
                <button
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => {
                    onMudar(f.valor);
                    fechar();
                  }}
                  className={`flex h-full w-full flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                    ativo ? "border-brand bg-brand/10" : "border-line bg-surface hover:bg-fill"
                  }`}
                >
                  <span aria-hidden="true" className={`text-[24px] leading-tight text-ink ${f.classe}`}>
                    <b className="font-semibold">Aa</b>
                  </span>
                  <span className={`text-[14px] font-semibold text-ink ${f.classe}`}>{f.nome}</span>
                  <span className="text-[11px] leading-snug text-ink-muted">{f.resumo}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
