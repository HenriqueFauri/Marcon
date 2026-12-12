import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, hojeISO } from "@/lib/format";
import { PageHeader, Segmentos, StatCard } from "@/components/ui";

// Área Caixa: Hoje, Extrato e Resultado são as abas. A receber e A pagar são listas abertas pela
// Hoje (voltam para ela). As rotas continuam as de sempre (/fluxo-de-caixa, /contas-a-receber,
// /contas-a-pagar, /relatorios/fechamento), que links, avisos do WhatsApp, notificações e o PDF já usam.
export const ABAS_CAIXA = [
  { aba: "hoje", href: "/caixa", label: "Hoje" },
  { aba: "extrato", href: "/fluxo-de-caixa", label: "Extrato" },
  { aba: "resultado", href: "/relatorios/fechamento", label: "Resultado" },
] as const;

export type AbaCaixa = (typeof ABAS_CAIXA)[number]["aba"] | "receber" | "pagar";

const TITULO_LISTA = { receber: "A receber", pagar: "A pagar" } as const;

export async function CaixaTopo({ aba, action }: { aba: AbaCaixa; action?: ReactNode }) {
  // A receber e A pagar: lista aberta pela Hoje, com "‹ Caixa" no lugar das abas
  if (aba === "receber" || aba === "pagar") {
    return <PageHeader title={TITULO_LISTA[aba]} action={action} back={{ href: "/caixa", label: "Caixa" }} />;
  }

  // o saldo fica só no Extrato: na Hoje ele é o primeiro número, e no Resultado o assunto é o mês
  let saldoCard: ReactNode = null;
  if (aba === "extrato") {
    const supabase = await createClient();
    const hoje = hojeISO();
    const [{ data: saldoData }, { data: hojeData }] = await Promise.all([
      // saldo somado no banco (somar no app cortava em 1000 lançamentos); lançamento futuro ainda não conta
      supabase.rpc("saldo_caixa", { p_ate: hoje }),
      supabase.from("lancamentos_caixa").select("tipo, valor").eq("data", hoje).eq("afeta_caixa", true),
    ]);
    const saldo = Number(saldoData ?? 0);
    const movimento = (hojeData ?? []).reduce((s, l) => s + (l.tipo === "entrada" ? Number(l.valor) : -Number(l.valor)), 0);
    saldoCard = (
      <StatCard
        label="Saldo em caixa"
        value={formatBRL(saldo)}
        tone={saldo >= 0 ? "neutral" : "negative"}
        hint={movimento ? `${movimento > 0 ? "+" : "−"} ${formatBRL(Math.abs(movimento))} hoje` : "Nada entrou nem saiu hoje"}
        className="sm:max-w-xs"
      />
    );
  }

  return (
    <>
      <PageHeader title="Caixa" action={action} />
      <div className="mb-7 flex flex-col gap-4">
        {saldoCard}
        <Segmentos
          rotulo="Seções do caixa"
          substituir={false}
          className="sm:w-[24rem]"
          itens={ABAS_CAIXA.map((a) => ({ href: a.href, label: a.label, ativo: a.aba === aba }))}
        />
      </div>
    </>
  );
}
