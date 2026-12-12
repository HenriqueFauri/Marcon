"use client";

import { IconMinus, IconPlus } from "./icons";

// Quantidade grande no meio, com − e + dos lados: para quando a quantidade é o assunto da janela
// (mexer no estoque). Aceita digitar. O valor é sempre inteiro, de zero para cima.
export function Contador({ valor, onMudar, rotulo, minimo = 0 }: { valor: number; onMudar: (n: number) => void; rotulo: string; minimo?: number }) {
  const mudar = (n: number) => onMudar(Math.min(Math.max(n, minimo), 99999));
  const botao =
    "flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-fill text-ink transition hover:bg-fill-strong active:scale-95 disabled:opacity-40";
  return (
    <div className="flex items-center justify-center gap-4">
      <button type="button" onClick={() => mudar(valor - 1)} disabled={valor <= minimo} aria-label="Diminuir" className={botao}>
        <IconMinus width={22} height={22} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={rotulo}
        value={valor}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => mudar(Number(e.target.value.replace(/\D/g, "").slice(0, 5)) || 0)}
        className="h-[68px] w-[150px] rounded-2xl bg-transparent text-center !text-[56px] font-bold leading-none tracking-tighter tabular-nums text-ink outline-none transition focus-visible:bg-fill/60"
      />
      <button type="button" onClick={() => mudar(valor + 1)} aria-label="Aumentar" className={botao}>
        <IconPlus width={22} height={22} />
      </button>
    </div>
  );
}
