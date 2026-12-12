import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO, somarDias } from "@/lib/format";
import { lerTudo } from "@/lib/ler-tudo";

export interface VendaResumo {
  forma_pagamento: string | null;
  forma_pagamento_id: string | null;
  canal: string | null;
  canal_id: string | null;
  valor_total: number;
}

export interface ItemComTotal {
  id: string;
  nome: string;
  qtd: number;
  total: number;
}

export async function vendasDe90Dias(supabase: SupabaseClient) {
  const desde = somarDias(hojeISO(), -89);
  return lerTudo<VendaResumo>((de, ate) =>
    supabase
      .from("vendas")
      .select("forma_pagamento, forma_pagamento_id, canal, canal_id, valor_total")
      .gte("data", desde)
      .neq("status", "cancelada")
      .order("data")
      .order("id")
      .range(de, ate),
  );
}

// quanto vendeu em cada item cadastrado. Soma pelo id, para renomear não apagar o histórico;
// venda sem id (digitada à mão ou antiga) entra pelo nome
export function comTotais(itens: { id: string; nome: string }[], vendas: VendaResumo[], campo: "forma_pagamento" | "canal"): ItemComTotal[] {
  const chave = (s: string) => s.trim().toLowerCase();
  const campoId = campo === "canal" ? "canal_id" : "forma_pagamento_id";
  const porNome = new Map(itens.map((i) => [chave(i.nome), i.id]));
  const soma = new Map<string, { qtd: number; total: number }>();
  for (const v of vendas) {
    const id = v[campoId] ?? porNome.get(chave(v[campo] ?? ""));
    if (!id) continue;
    const atual = soma.get(id) ?? { qtd: 0, total: 0 };
    soma.set(id, { qtd: atual.qtd + 1, total: atual.total + Number(v.valor_total) });
  }
  return itens.map((i) => ({ id: i.id, nome: i.nome, ...(soma.get(i.id) ?? { qtd: 0, total: 0 }) }));
}
