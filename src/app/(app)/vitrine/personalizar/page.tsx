import type { Metadata } from "next";
import { normalizarFonte } from "@/lib/vitrine-fontes";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { coresDaLoja } from "@/lib/vitrine";
import { normalizarPagina } from "@/lib/vitrine-pagina";
import { Card, btnPrimary } from "@/components/ui";
import { BannerImagens } from "../banner-imagens";
import { PersonalizacaoForm } from "./personalizacao-form";

export const metadata: Metadata = { title: "Vitrine | Personalizar" };

export default async function VitrinePersonalizarPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: vitrine },
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("vitrines").select("*").maybeSingle()]);

  if (!vitrine) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-ink-2">
            Crie sua loja primeiro: escolha o endereço e o WhatsApp. Depois volte aqui para deixar com a sua cara.
          </p>
          <Link href="/vitrine/configuracoes" className={btnPrimary}>
            Criar minha loja
          </Link>
        </div>
      </Card>
    );
  }

  const meta = user?.user_metadata ?? {};
  const paths = (vitrine.banner_paths as string[] | undefined) ?? [];
  const { data: assinadas } =
    paths.length > 0 ? await supabase.storage.from("vitrine-banner").createSignedUrls(paths, 3600) : { data: [] };
  const imagens = paths.flatMap((path) => {
    const url = assinadas?.find((a) => a.path === path)?.signedUrl;
    return url ? [{ path, url }] : [];
  });

  return (
    <PersonalizacaoForm
      config={{
        cores: coresDaLoja(vitrine),
        boasVindas: vitrine.boas_vindas ?? "",
        anuncio: vitrine.anuncio ?? "",
        instagram: vitrine.instagram ?? "",
        mostrarEndereco: vitrine.mostrar_endereco,
        ultimasUnidades: vitrine.ultimas_unidades,
        bannerTitulo: vitrine.banner_titulo ?? "",
        bannerSubtitulo: vitrine.banner_subtitulo ?? "",
        bannerBotao: vitrine.banner_botao ?? "",
        fonte: normalizarFonte(vitrine.fonte),
        estiloCartao:
          vitrine.estilo_cartao === "quadrado" || vitrine.estilo_cartao === "suave" ? vitrine.estilo_cartao : "arredondado",
        colunasCelular: vitrine.colunas_celular === 1 ? 1 : 2,
        apresentacaoTitulo: vitrine.apresentacao_titulo ?? "",
        apresentacaoTexto: vitrine.apresentacao_texto ?? "",
        horarioAtendimento: vitrine.horario_atendimento ?? "",
        pagina: normalizarPagina(vitrine.pagina),
      }}
      temEndereco={!!(meta.empresa_endereco as string | undefined)}
      bannerImagens={<BannerImagens imagens={imagens} habilitado />}
      bannerUrls={imagens.map((i) => i.url)}
    />
  );
}
