import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { normalizarParcelamento } from "@/lib/vitrine";
import { ConfiguracaoForm } from "./configuracao-form";
import { ParcelamentoConfig } from "./parcelamento";
import { RegioesDeFrete } from "./regioes-de-frete";

export const metadata: Metadata = { title: "Vitrine | Ajustes da loja" };

export default async function VitrineConfiguracoesPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: vitrine },
    { data: regioes },
    base,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("vitrines").select("slug, ativa, whatsapp, entrega, frete_fixo, parcelamento, mostrar_parcelamento").maybeSingle(),
    supabase.from("vitrine_regioes_frete").select("id, nome, valor").order("nome"),
    enderecoDoApp(),
  ]);
  const meta = user?.user_metadata ?? {};

  return (
    <div className="flex flex-col gap-4">
        <ConfiguracaoForm
          config={
            vitrine
              ? {
                  slug: vitrine.slug,
                  ativa: vitrine.ativa,
                  whatsapp: vitrine.whatsapp,
                  entrega: vitrine.entrega,
                  freteFixo: vitrine.frete_fixo === null ? "" : String(vitrine.frete_fixo).replace(".", ","),
                }
              : null
          }
          nomeNegocio={(meta.nome_negocio as string | undefined) ?? ""}
          telefoneEmpresa={(meta.empresa_telefone as string | undefined) ?? ""}
          base={base}
        />
      {vitrine && vitrine.entrega !== "retirada" && <RegioesDeFrete regioes={(regioes ?? []) as { id: string; nome: string; valor: number }[]} />}
      {vitrine && <ParcelamentoConfig inicial={normalizarParcelamento(vitrine.parcelamento)} mostrarInicial={vitrine.mostrar_parcelamento !== false} />}
      <p className="px-4 text-[13px] text-ink-muted">
        As formas de pagamento que o cliente escolhe no pedido são as mesmas das vendas, em{" "}
        <Link href="/configuracoes" className="font-medium text-brand-text hover:underline">
          Configurações do app
        </Link>
        .
      </p>
    </div>
  );
}
