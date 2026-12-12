import type { ReactNode } from "react";

// Cartão de gráfico: o assunto em cima, pequeno, e a conclusão como título. O gráfico só confirma.
export function CartaoGrafico({
  titulo,
  achado,
  acao,
  valor,
  className = "",
  children,
}: {
  titulo: string;
  achado: string;
  acao?: ReactNode;
  valor?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`hairline flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] lg:p-[22px] ${className}`}>
      <div className={`mb-4 flex gap-3 ${acao ? "flex-col sm:flex-row sm:items-start sm:justify-between" : "items-start justify-between"}`}>
        <div className="min-w-0">
          <h2 className="text-[13px] text-ink-muted">{titulo}</h2>
          <p className="mt-0.5 line-clamp-2 text-balance text-[19px] font-semibold leading-tight tracking-tight text-ink">{achado}</p>
        </div>
        {acao && <div className="shrink-0">{acao}</div>}
        {valor && <p className="shrink-0 text-[19px] font-semibold leading-tight tabular-nums text-ink">{valor}</p>}
      </div>
      {children}
    </section>
  );
}

// Escala da marca para partes de um todo: terracota para a maior, tinta para a segunda e tons para o resto.
// "Outros" é sempre a listrada. Classes em globals.css (parte-*).
export const classeDaParte = (i: number, outros: boolean) => (outros ? "parte-outros" : `parte-${(i % 5) + 1}`);
