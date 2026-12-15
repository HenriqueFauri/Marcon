"use client";

import { useState } from "react";
import { Segmentado } from "@/components/ajustes";
import { Card } from "@/components/ui";
import { LinhaBarra } from "./pecas";

export interface GrupoDeOrigem {
  nome: string;
  total: number;
  venderam: number;
  pagantes: number;
}

// cadastros por origem (migration 0072): pelo link marcado ou pela resposta nas boas-vindas
export function OrigemDosCadastros({ link, resposta, semFunil, className }: { link: GrupoDeOrigem[]; resposta: GrupoDeOrigem[]; semFunil: boolean; className?: string }) {
  const [aba, setAba] = useState<"link" | "resposta">(link.length > 0 ? "link" : "resposta");
  const linhas = aba === "link" ? link : resposta;
  const maior = Math.max(1, ...linhas.map((l) => l.total));

  return (
    <Card
      title="De onde vêm"
      className={className}
      action={
        <div className="w-[170px]">
          <Segmentado
            rotulo="Origem por"
            valor={aba}
            opcoes={[
              { valor: "link", label: "Link" },
              { valor: "resposta", label: "Resposta" },
            ]}
            onMudar={setAba}
          />
        </div>
      }
    >
      {linhas.length === 0 ? (
        <p className="text-[13px] text-ink-muted">Nada ainda.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {linhas.map((l, i) => (
            <LinhaBarra
              key={l.nome}
              rotulo={l.nome}
              valor={l.total === 1 ? "1 conta" : `${l.total} contas`}
              fracao={l.total / maior}
              classe={i === 0 ? "bg-brand" : "bg-line-strong"}
              rodape={[semFunil ? null : `${l.venderam} com venda`, l.pagantes === 1 ? "1 pagante" : `${l.pagantes} pagantes`].filter(Boolean).join(", ")}
            />
          ))}
        </ul>
      )}
      {/* quem entra pelo Google vai direto ao Início e não vê a pergunta */}
      {aba === "resposta" && <p className="mt-3 text-[12px] text-ink-muted">Cadastro pelo Google não vê a pergunta.</p>}
    </Card>
  );
}
