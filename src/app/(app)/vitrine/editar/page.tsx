import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { formatarTelefone, hojeISO } from "@/lib/format";
import { coresDaLoja, normalizarParcelamento } from "@/lib/vitrine";
import { normalizarFonte } from "@/lib/vitrine-fontes";
import { normalizarPagina } from "@/lib/vitrine-pagina";
import { PageHeader } from "@/components/ui";
import { BannerImagens } from "../banner-imagens";
import { ConfiguracaoForm } from "../configuracoes/configuracao-form";
import { RegioesDeFrete } from "../configuracoes/regioes-de-frete";
import { Cupons, type CupomDaLista } from "../cupons";
import { EditarLoja, type AbaDaLoja } from "./editar-loja";

export const metadata: Metadata = { title: "Vitrine | Editar loja" };

const ABAS: AbaDaLoja[] = ["aparencia", "vendas", "loja"];

export default async function EditarLojaPage({ searchParams }: PageProps<"/vitrine/editar">) {
  const { aba } = await searchParams;
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: vitrine },
    { data: regioes },
    { data: cuponsData },
    { data: produto },
    base,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("vitrines").select("*").maybeSingle(),
    supabase.from("vitrine_regioes_frete").select("id, nome, valor").order("nome"),
    supabase.from("vitrine_cupons").select("id, codigo, tipo, valor, minimo, validade, ativo").order("created_at", { ascending: false }),
    // um preço de verdade para o exemplo do parcelamento
    supabase.from("produtos").select("preco_varejo").eq("status", "ativo").eq("na_vitrine", true).gt("preco_varejo", 0).limit(1).maybeSingle(),
    enderecoDoApp(),
  ]);
  const meta = user?.user_metadata ?? {};

  if (!vitrine) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Criar minha loja" back={{ href: "/vitrine", label: "Vitrine" }} />
        <ConfiguracaoForm
          config={null}
          nomeNegocio={(meta.nome_negocio as string | undefined) ?? ""}
          telefoneEmpresa={(meta.empresa_telefone as string | undefined) ?? ""}
          base={base}
        />
      </div>
    );
  }

  const paths = (vitrine.banner_paths as string[] | undefined) ?? [];
  const { data: assinadas } = paths.length > 0 ? await supabase.storage.from("vitrine-banner").createSignedUrls(paths, 3600) : { data: [] };
  const imagens = paths.flatMap((path) => {
    const url = assinadas?.find((a) => a.path === path)?.signedUrl;
    return url ? [{ path, url }] : [];
  });
  const cupons = (cuponsData ?? []).map((c) => ({
    ...c,
    valor: Number(c.valor),
    minimo: c.minimo === null ? null : Number(c.minimo),
  })) as CupomDaLista[];

  return (
    <EditarLoja
      abaInicial={ABAS.find((a) => a === aba) ?? "aparencia"}
      inicial={{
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
        estiloCartao: vitrine.estilo_cartao === "quadrado" || vitrine.estilo_cartao === "suave" ? vitrine.estilo_cartao : "arredondado",
        colunasCelular: vitrine.colunas_celular === 1 ? 1 : 2,
        apresentacaoTitulo: vitrine.apresentacao_titulo ?? "",
        apresentacaoTexto: vitrine.apresentacao_texto ?? "",
        horarioAtendimento: vitrine.horario_atendimento ?? "",
        pagina: normalizarPagina(vitrine.pagina),
        slug: vitrine.slug,
        whatsapp: formatarTelefone(vitrine.whatsapp),
        ativa: vitrine.ativa,
        entrega: vitrine.entrega,
        freteFixo: vitrine.frete_fixo === null ? "" : Number(vitrine.frete_fixo).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        parcelamento: normalizarParcelamento(vitrine.parcelamento),
        mostrarParcelamento: vitrine.mostrar_parcelamento !== false,
      }}
      dominio={base.replace(/^https?:\/\//, "")}
      temEndereco={!!(meta.empresa_endereco as string | undefined)}
      precoExemplo={Number(produto?.preco_varejo ?? 100)}
      bannerImagens={<BannerImagens imagens={imagens} habilitado />}
      bannerUrls={imagens.map((i) => i.url)}
      regioes={<RegioesDeFrete regioes={(regioes ?? []) as { id: string; nome: string; valor: number }[]} />}
      cupons={<Cupons cupons={cupons} hoje={hojeISO()} />}
    />
  );
}
