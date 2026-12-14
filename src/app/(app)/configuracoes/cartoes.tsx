import { classeDaParte } from "@/components/graficos/cartao";
import { formatBRL } from "@/lib/format";
import type { ItemComTotal } from "./dados";

// Peças das telas de Configurações: gráficos, logo e o exemplo de aviso.

export const vendasEmTexto = (n: number) => (n === 1 ? "1 venda" : `${n} vendas`);

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).slice(0, 2);
  return partes.map((p) => p[0] ?? "").join("").toUpperCase() || "M";
}

export function Logo({ nome, url, className }: { nome: string; url: string | null; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
    <img src={url} alt="" className={`shrink-0 object-cover ${className}`} />
  ) : (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center bg-ink font-bold text-canvas ${className}`}>
      {iniciais(nome)}
    </span>
  );
}

export function Rosca({ itens }: { itens: ItemComTotal[] }) {
  const ordenados = [...itens].filter((i) => i.total > 0).sort((a, b) => b.total - a.total);
  const soma = ordenados.reduce((s, i) => s + i.total, 0);
  if (!soma) return <p className="text-[14px] text-ink-muted">Sem vendas nos últimos 90 dias.</p>;
  const volta = 2 * Math.PI * 48;
  const fatias = ordenados.map((i, n) => ({
    ...i,
    tamanho: (i.total / soma) * volta,
    inicio: (ordenados.slice(0, n).reduce((s, x) => s + x.total, 0) / soma) * volta,
  }));
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-[104px] w-[104px] shrink-0">
        <svg width="104" height="104" viewBox="0 0 116 116" className="-rotate-90" aria-hidden="true">
          {fatias.map((f, n) => (
            <circle key={f.id} cx="58" cy="58" r="48" fill="none" strokeWidth="14" className={`${classeDaParte(n, false)}-traco`} strokeDasharray={`${Math.max(f.tamanho - 2, 1)} ${volta}`} strokeDashoffset={-f.inicio} />
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-[22px] font-bold tracking-tight text-ink tabular-nums">
          {Math.round((ordenados[0].total / soma) * 100)}%
        </div>
      </div>
      <ul className="flex min-w-0 flex-1 flex-col gap-2 text-[13px]">
        {ordenados.slice(0, 4).map((i, n) => (
          <li key={i.id} className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${classeDaParte(n, false)}`} />
            <span className="min-w-0 flex-1 truncate text-ink">{i.nome}</span>
            <span className="shrink-0 text-ink-muted tabular-nums">R$ {Math.round(i.total).toLocaleString("pt-BR")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Barra({ fracao, classe = "bg-brand" }: { fracao: number; classe?: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-fill">
      <span className={`block h-full rounded-full ${classe}`} style={{ width: `${Math.min(Math.max(fracao, 0), 1) * 100}%` }} />
    </span>
  );
}

export function Barras({ itens, max = 4 }: { itens: ItemComTotal[]; max?: number }) {
  const ordenados = [...itens].filter((i) => i.total > 0).sort((a, b) => b.total - a.total).slice(0, max);
  if (!ordenados.length) return <p className="text-[14px] text-ink-muted">Sem vendas nos últimos 90 dias.</p>;
  return (
    <ul className="flex flex-col gap-2.5">
      {ordenados.map((i, n) => (
        <li key={i.id}>
          <p className="mb-1 flex justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate text-ink">{i.nome}</span>
            <span className="shrink-0 text-ink-muted tabular-nums">{formatBRL(i.total)}</span>
          </p>
          <Barra fracao={i.total / ordenados[0].total} classe={n === 0 ? "bg-brand" : "bg-line-strong"} />
        </li>
      ))}
    </ul>
  );
}

// como o aviso chega na tela do celular
export function AvisoExemplo({ titulo, corpo }: { titulo: string; corpo: string }) {
  return (
    <div className="cartao-vivo rounded-2xl p-3">
      <div className="hairline relative flex gap-2.5 rounded-2xl bg-surface p-3">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand text-[15px] font-bold text-on-brand">
          M
        </span>
        <span className="min-w-0">
          <b className="block truncate text-[14px] font-semibold text-ink">{titulo}</b>
          <span className="block whitespace-pre-line text-[13px] leading-snug text-ink-2">{corpo}</span>
        </span>
      </div>
    </div>
  );
}
