import type { Metadata } from "next";
import { dataISONoFuso, formatData } from "@/lib/format";
import { ErrorMessage, PageHeader } from "@/components/ui";
import { conexaoMuse } from "../../produtos/muse-actions";
import { RelerAoVoltar } from "../../produtos/muse/lista";
import { ConectarMuse } from "./conectar";

export const metadata: Metadata = { title: "Muse" };

export default async function ConectarMusePage() {
  const conexao = await conexaoMuse();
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
          mensagemParaConectar={conexao.mensagemParaConectar}
        />
      ) : (
        <ErrorMessage>{conexao.error}</ErrorMessage>
      )}
    </div>
  );
}
