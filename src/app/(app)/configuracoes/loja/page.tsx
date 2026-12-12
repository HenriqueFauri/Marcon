import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { lerUso } from "@/lib/uso";
import { PageHeader } from "@/components/ui";
import { LojaForm } from "./loja-form";

export const metadata: Metadata = { title: "Sua loja" };

export default async function LojaPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: vitrine },
    uso,
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("vitrines").select("slug, ativa").maybeSingle(), lerUso(supabase)]);

  const meta = user?.user_metadata ?? {};
  const texto = (chave: string) => (meta[chave] as string | undefined) ?? "";
  const logoPath = texto("empresa_logo_path");
  const { data: logo } = logoPath ? await supabase.storage.from("logo-empresa").createSignedUrl(logoPath, 3600) : { data: null };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Sua loja" back={{ href: "/configuracoes", label: "Configurações" }} />
      <LojaForm
        inicial={{
          nome_negocio: texto("nome_negocio"),
          empresa_telefone: texto("empresa_telefone"),
          empresa_email: texto("empresa_email"),
          empresa_endereco: texto("empresa_endereco"),
          empresa_documento: texto("empresa_documento"),
          empresa_pix: texto("empresa_pix"),
        }}
        logoUrl={logo?.signedUrl ?? null}
        enderecoDaVitrine={vitrine?.ativa && uso?.plano !== "gratis" ? (vitrine.slug as string) : null}
      />
    </div>
  );
}
