import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { IconBox } from "@/components/icons";

// Cartões de baixo do Início, como no protótipo aprovado (Melhorias, 11/12): o que pede ação
// fica em destaque com a contagem; o que está em dia aparece discreto, com um visto.

export interface ItemAtencao {
  href: string;
  // com contagem > 0 o item pede ação; 0 mostra o texto de tudo em dia
  contagem: number;
  texto: string;
  emDia: string;
  valor?: number;
}

export function CartaoAtencao({ itens, atraso }: { itens: ItemAtencao[]; atraso: number }) {
  const ordenados = [...itens.filter((i) => i.contagem > 0), ...itens.filter((i) => i.contagem === 0)];
  return (
    <section className="hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] lg:col-span-5" style={{ animationDelay: `${atraso}s` }}>
      <h2 className="mb-3 text-[15px] font-semibold text-ink">Precisa de atenção</h2>
      <div className="flex flex-col gap-1">
        {ordenados.map((i) =>
          i.contagem > 0 ? (
            <Link key={i.href} href={i.href} className="flex items-center gap-3 rounded-xl bg-fill px-3 py-2.5 text-[14px] font-semibold text-ink transition hover:bg-fill-strong">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-lg bg-brand px-1.5 text-[13px] font-bold tabular-nums text-on-brand">{i.contagem}</span>
              <span className="min-w-0 flex-1 truncate">{i.texto}</span>
              {i.valor !== undefined && <span className="tabular-nums text-ink-2">{formatBRL(i.valor)}</span>}
              <span aria-hidden="true" className="text-ink-muted">›</span>
            </Link>
          ) : (
            <Link key={i.href} href={i.href} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] text-ink-muted transition hover:bg-fill">
              <span aria-hidden="true" className="w-6 text-center font-bold text-positive">✓</span>
              <span className="min-w-0 flex-1 truncate">{i.emDia}</span>
              <span aria-hidden="true">›</span>
            </Link>
          ),
        )}
      </div>
    </section>
  );
}

export interface VendaRecente {
  id: string;
  titulo: string;
  detalhe: string;
  total: number;
  foto: string | null;
}

export function UltimasVendas({ vendas, atraso }: { vendas: VendaRecente[]; atraso: number }) {
  return (
    <section className="hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] lg:col-span-7" style={{ animationDelay: `${atraso}s` }}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Últimas vendas</h2>
        <Link href="/vendas" className="text-[13px] font-semibold text-brand-text hover:underline">
          Ver todas
        </Link>
      </div>
      {vendas.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-ink-muted">Nenhuma venda ainda</p>
      ) : (
        vendas.map((v, i) => (
          <Link key={v.id} href={`/vendas/${v.id}`} style={{ animationDelay: `${atraso + 0.25 + i * 0.12}s` }} className="vivo-linha -mx-2 flex items-center gap-3 rounded-xl border-t border-line px-2 py-2 transition first-of-type:border-t-0 hover:bg-fill/60">
            {v.foto ? (
              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
              <img src={v.foto} alt="" className="h-[46px] w-[46px] shrink-0 rounded-xl object-cover" />
            ) : (
              <span aria-hidden="true" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-fill text-ink-muted">
                <IconBox width={20} height={20} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px] font-semibold text-ink">{v.titulo}</b>
              <small className="block truncate text-[12px] text-ink-muted">{v.detalhe}</small>
            </span>
            <strong className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-ink">{formatBRL(v.total)}</strong>
          </Link>
        ))
      )}
    </section>
  );
}
