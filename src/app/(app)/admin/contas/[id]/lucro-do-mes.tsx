import { formatBRL } from "@/lib/format";
import { Card } from "@/components/ui";
import { Pilula } from "../../pecas";

// Lucro do mês de uma conta: o arco é a margem, a barra divide o vendido em custo e lucro.
export function LucroDoMes({ vendido, lucro, vendas }: { vendido: number; lucro: number; vendas: number }) {
  const margem = vendido > 0 ? Math.min(Math.max(lucro / vendido, 0), 1) : 0;
  const arco = Math.round(margem * 100);
  const pct = vendido > 0 ? Math.round((lucro / vendido) * 100) : 0;

  return (
    <Card title="Lucro" action={<Pilula>Este mês</Pilula>} className="entra-cartao">
      <div className="grid items-center gap-4 sm:grid-cols-[210px_minmax(0,1fr)] sm:gap-7">
        <div className="relative mx-auto w-[200px]">
          <svg viewBox="0 0 200 112" className="block w-full overflow-visible" aria-hidden="true">
            <path d="M14 104 A86 86 0 0 1 186 104" className="vivo-riscos" />
            <path d="M28 104 A72 72 0 0 1 172 104" pathLength={100} className="vivo-arco-fundo" />
            {arco > 0 && <path d="M28 104 A72 72 0 0 1 172 104" pathLength={100} className="vivo-arco" style={{ strokeDasharray: `${arco} 100` }} />}
          </svg>
          <p className="absolute inset-x-0 bottom-0 text-center">
            <b className="block text-[30px] leading-none tracking-tight text-ink">{pct}%</b>
            <span className="text-[12px] text-ink-muted">de margem</span>
          </p>
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <p className={`text-[34px] font-bold tracking-tight tabular-nums ${lucro < 0 ? "text-danger" : "text-positive"}`}>{formatBRL(lucro)}</p>
          {vendido > 0 && (
            <div className="mt-3 flex h-2.5 gap-[3px]" aria-hidden="true">
              <i className="vivo-barra-h block rounded-full bg-fill-strong" style={{ width: `${(1 - margem) * 100}%` }} />
              <i className="vivo-barra-h block flex-1 rounded-full bg-positive" />
            </div>
          )}
          <p className="mt-2 flex justify-between gap-2 text-[12px] text-ink-muted">
            <span>Vendido {formatBRL(vendido)}</span>
            <span>
              {vendas} {vendas === 1 ? "venda" : "vendas"}
            </span>
          </p>
        </div>
      </div>
    </Card>
  );
}
