import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO, somarDias } from "@/lib/format";
import { lerTudo } from "@/lib/ler-tudo";

export interface VendaResumo {
  forma_pagamento: string | null;
  canal: string | null;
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
      .select("forma_pagamento, canal, valor_total")
      .gte("data", desde)
      .neq("status", "cancelada")
      .order("data")
      .order("id")
      .range(de, ate),
  );
}

// quanto entrou em cada item cadastrado (a venda guarda o nome, não só o id)
export function comTotais(itens: { id: string; nome: string }[], vendas: VendaResumo[], campo: "forma_pagamento" | "canal"): ItemComTotal[] {
  const chave = (s: string) => s.trim().toLowerCase();
  const soma = new Map<string, { qtd: number; total: number }>();
  for (const v of vendas) {
    const nome = v[campo];
    if (!nome) continue;
    const atual = soma.get(chave(nome)) ?? { qtd: 0, total: 0 };
    soma.set(chave(nome), { qtd: atual.qtd + 1, total: atual.total + Number(v.valor_total) });
  }
  return itens.map((i) => ({ id: i.id, nome: i.nome, ...(soma.get(chave(i.nome)) ?? { qtd: 0, total: 0 }) }));
}
