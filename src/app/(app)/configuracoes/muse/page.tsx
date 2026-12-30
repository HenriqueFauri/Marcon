import type { Metadata } from "next";
import { dataISONoFuso, formatData } from "@/lib/format";
import { ErrorMessage, PageHeader } from "@/components/ui";
import { conexaoMuse, situacaoMuse } from "../../produtos/muse-actions";
import { RelerAoVoltar } from "../../produtos/muse/lista";
import { ConectarMuse } from "./conectar";

export const metadata: Metadata = { title: "Muse" };

export default async function ConectarMusePage() {
  const [conexao, situacao] = await Promise.all([conexaoMuse(), situacaoMuse()]);
  const naFila = situacao.ok ? situacao.versoes.filter((v) => v.status === "pendente") : null;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Muse" back={{ href: "/configuracoes", label: "Configurações" }} />
      <RelerAoVoltar />
      {conexao.ok ? (
        <ConectarMuse
          chave={
            conexao.chave && {
              prefixo: conexao.chave.prefixo,
              ultimoUso: conexao.chave.ultimoUsoEm && formatData(dataISONoFuso(new Date(conexao.chave.ultimoUsoEm))),
            }
          }
          fila={naFila && { total: naFila.length, prontos: naFila.filter((v) => v.problemas.length === 0).length }}
          mensagemParaConectar={conexao.mensagemParaConectar}
          mensagemParaPublicar={conexao.mensagemParaPublicar}
        />
      ) : (
        <ErrorMessage>{conexao.error}</ErrorMessage>
      )}
    </div>
  );
}
