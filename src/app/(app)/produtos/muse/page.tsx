import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { capasDosProdutos } from "@/lib/capas-produto";
import { EmptyState, ErrorMessage, PageHeader, btnPrimary, btnSecondary } from "@/components/ui";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { BotaoCopiar } from "@/components/botao-copiar";
import { LogoMuse } from "@/components/logo-muse";
import { conexaoMuse, situacaoMuse } from "../muse-actions";
import { ListaDoMuse, RelerAoVoltar } from "./lista";

export const metadata: Metadata = { title: "Muse" };

// Tudo o que está marcado para o Muse publicar no Marketplace, e o que ele já publicou.
export default async function MusePage() {
  const supabase = await createClient();
  const [situacao, conexao] = await Promise.all([situacaoMuse(), conexaoMuse()]);
  const back = { href: "/produtos", label: "Produtos" };
  const titulo = (
    <span className="flex items-center gap-2.5">
      <LogoMuse tamanho="titulo" />
      Muse
    </span>
  );

  if (!situacao.ok) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title={titulo} back={back} />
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
  const prontos = fila.some((l) => l.versao.problemas.length === 0);
  const conectado = conexao.ok && !!conexao.chave;

  const acao = !conexao.ok ? null : !conectado ? (
    <Link href="/configuracoes/muse" className={btnPrimary}>
      Conectar o Muse
    </Link>
  ) : prontos ? (
    <BotaoCopiar texto={conexao.mensagemParaPublicar} aviso="Pedido copiado. Agora cole no Muse." className={btnPrimary}>
      Copiar pedido pro Muse
    </BotaoCopiar>
  ) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={titulo} back={back} action={acao} />
      <RelerAoVoltar />
      {linhas.length === 0 ? (
        <EmptyState
          title="Nenhum anúncio no Muse"
          description="Abra o anúncio de um produto e ligue Publicar pelo Muse."
          action={
            <Link href="/produtos" className={acao ? btnSecondary : btnPrimary}>
              Escolher um produto
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-7">
          <ListaDoMuse titulo="Na fila" linhas={fila} />
          <ListaDoMuse titulo="Publicados" linhas={publicados} />
          {conectado && (
            <Grupo semPadding>
              <LinhaLink href="/configuracoes/muse" rotulo="Conexão com o Muse" />
            </Grupo>
          )}
        </div>
      )}
    </div>
  );
}
