import Link from "next/link";
import type { ReactNode } from "react";
import { iniciais } from "./formato";

// Peças que se repetem nas telas do admin.

export function AbasAdmin({ atual, saques }: { atual: "visao" | "contas" | "indicacoes"; saques: number }) {
  const abas = [
    { valor: "visao", href: "/admin", rotulo: "Visão geral" },
    { valor: "contas", href: "/admin/contas", rotulo: "Contas" },
    { valor: "indicacoes", href: "/admin/indicacoes", rotulo: "Indicações" },
  ];
  return (
    <nav aria-label="Seções do admin" className="mb-5 flex gap-6 border-b border-line">
      {abas.map((a) => (
        <Link
          key={a.valor}
          href={a.href}
          aria-current={atual === a.valor ? "page" : undefined}
          className={`-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-[15px] ${atual === a.valor ? "border-brand font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}
        >
          {a.rotulo}
          {a.valor === "indicacoes" && saques > 0 && (
            <span className="rounded-full bg-fill px-1.5 text-[12px] font-semibold tabular-nums text-ink-2">{saques}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}

// iniciais no lugar da foto, como o avatar da loja no menu
export function Avatar({ nome, grande = false }: { nome: string; grande?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-[14px] bg-fill font-semibold text-ink-2 ${grande ? "h-14 w-14 text-[18px]" : "h-11 w-11 text-[14px]"}`}
    >
      {iniciais(nome)}
    </span>
  );
}

// cartão com título pequeno e, à direita, o período ou uma troca
export function Cartao({ titulo, lado, children, className = "" }: { titulo: string; lado?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`hairline flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{titulo}</h2>
        {lado}
      </div>
      {children}
    </section>
  );
}

export function Pilula({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">{children}</span>;
}

// linha "nome, número" com a barra do tamanho dele perto do maior
export function LinhaBarra({
  rotulo,
  valor,
  fracao,
  classe = "bg-line-strong",
  rodape,
}: {
  rotulo: ReactNode;
  valor: ReactNode;
  fracao: number;
  classe?: string;
  rodape?: ReactNode;
}) {
  return (
    <li>
      <p className="mb-1 flex justify-between gap-2 text-[13px]">
        <span className="min-w-0 truncate text-ink">{rotulo}</span>
        <span className="shrink-0 tabular-nums text-ink-muted">{valor}</span>
      </p>
      <span className="block h-2 overflow-hidden rounded-full bg-fill">
        <span className={`graf-barra-h block h-full rounded-full ${classe}`} style={{ width: `${Math.min(Math.max(fracao, 0), 1) * 100}%` }} />
      </span>
      {rodape && <p className="mt-1 text-[12px] text-ink-muted">{rodape}</p>}
    </li>
  );
}
