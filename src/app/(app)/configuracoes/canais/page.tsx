import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { canalPadrao } from "@/lib/ajustes-venda";
import { Barras } from "../cartoes";
import { comTotais, vendasDe90Dias } from "../dados";
import { ListaAjuste } from "../lista-ajuste";

export const metadata: Metadata = { title: "Canais de venda" };

export default async function CanaisPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: canais },
    vendas,
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("canais_venda").select("id, nome").order("nome"), vendasDe90Dias(supabase)]);

  const itens = comTotais(canais ?? [], vendas, "canal").sort((a, b) => b.total - a.total);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Canais de venda" back={{ href: "/configuracoes", label: "Configurações" }} />
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ListaAjuste tipo="canais" titulo="Últimos 90 dias" itens={itens} padraoId={canalPadrao(user?.user_metadata)} />
        </div>
        <div className="lg:col-span-5">
          <Card title="Onde você mais vende">
            <Barras itens={itens} max={6} />
          </Card>
        </div>
      </div>
    </div>
  );
}
