import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { ordenarFormas } from "@/lib/ajustes-venda";
import { Rosca } from "../cartoes";
import { comTotais, vendasDe90Dias } from "../dados";
import { ListaAjuste } from "../lista-ajuste";

export const metadata: Metadata = { title: "Formas de pagamento" };

export default async function PagamentosPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: formas },
    vendas,
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("formas_pagamento").select("id, nome").order("nome"), vendasDe90Dias(supabase)]);

  const itens = comTotais(ordenarFormas(formas ?? [], user?.user_metadata), vendas, "forma_pagamento");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Pagamentos" back={{ href: "/configuracoes", label: "Configurações" }} />
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ListaAjuste tipo="formas" titulo="Ordem na Nova venda" itens={itens} />
        </div>
        <div className="lg:col-span-5">
          <Card title="Quanto vendeu em cada" rodape="Últimos 90 dias">
            <Rosca itens={itens} />
          </Card>
        </div>
      </div>
    </div>
  );
}
