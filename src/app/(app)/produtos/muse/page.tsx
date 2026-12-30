import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { capasDosProdutos } from "@/lib/capas-produto";
import { ErrorMessage, PageHeader } from "@/components/ui";
import { conexaoMuse, situacaoMuse } from "../muse-actions";
import { CartaoDaFila } from "./cartao";
import { EscolherAnuncios } from "./escolher";
import { ListaDoMuse, RelerAoVoltar } from "./lista";

export const metadata: Metadata = { title: "Muse" };

// Tudo o que está marcado para o Muse publicar no Marketplace, e o que ele já publicou.
export default async function MusePage() {
  const supabase = await createClient();
  const [situacao, conexao] = await Promise.all([situacaoMuse(), conexaoMuse()]);
  const back = { href: "/produtos", label: "Produtos" };

  if (!situacao.ok) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Muse" back={back} />
        <ErrorMessage>{situacao.error}</ErrorMessage>
      </div>
    );
  }

  const capas = await capasDosProdutos(
    supabase,
    situacao.versoes.map((v) => v.produtoId),
  );
  const linhas = situacao.versoes.map((versao) => ({ versao, foto: capas.get(versao.produtoId) ?? null }));
  // na ordem em que o Muse publica: quem foi marcado antes sai antes
  const fila = linhas.filter((l) => l.versao.status === "pendente").reverse();
  const publicados = linhas.filter((l) => l.versao.status === "publicado");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Muse" back={back} />
      <RelerAoVoltar />
      <div className="flex flex-col gap-7">
        {conexao.ok ? (
          <CartaoDaFila conectado={!!conexao.chave} fila={fila.map((l) => l.versao)} mensagem={conexao.mensagemParaPublicar} />
        ) : (
          <ErrorMessage>{conexao.error}</ErrorMessage>
        )}
        <ListaDoMuse
          titulo="Na fila"
          linhas={fila}
          acao={
            <EscolherAnuncios className="w-full border-t border-line px-4 py-3 text-left text-[17px] text-brand-text transition hover:bg-fill/60">
              Adicionar anúncios
            </EscolherAnuncios>
          }
        />
        <ListaDoMuse titulo="Publicados" linhas={publicados} />
      </div>
    </div>
  );
}
