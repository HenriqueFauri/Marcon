"use client";

import { useState } from "react";
import { Segmentado } from "@/components/ajustes";
import { Card } from "@/components/ui";
import type { EtapaFunil, PeriodoFunil } from "./funil";
import { LinhaBarra } from "./pecas";

export function FunilDasContas({ periodos, className }: { periodos: Record<PeriodoFunil, EtapaFunil[]>; className?: string }) {
  const [periodo, setPeriodo] = useState<PeriodoFunil>("tudo");
  const etapas = periodos[periodo];

  return (
    <Card
      title="Funil"
      className={className}
      action={
        <div className="w-[210px]">
          <Segmentado
            rotulo="Contas cadastradas em"
            valor={periodo}
            opcoes={[
              { valor: "7", label: "7 dias" },
              { valor: "30", label: "30 dias" },
              { valor: "tudo", label: "Tudo" },
            ]}
            onMudar={setPeriodo}
          />
        </div>
      }
    >
      {etapas[0].qtd === 0 ? (
        <p className="text-[13px] text-ink-muted">Nenhum cadastro no período.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {etapas.map((e) => (
            <LinhaBarra
              key={e.rotulo}
              rotulo={e.rotulo}
              valor={`${e.qtd} · ${Math.round(e.fracao * 100)}%`}
              fracao={e.fracao}
              classe={e.destaque ? "bg-positive" : "bg-brand"}
            />
          ))}
        </ul>
      )}
      {/* a venda pode ter sido depois: o que o período recorta é o cadastro */}
      {periodo !== "tudo" && <p className="mt-3 text-[12px] text-ink-muted">Período pela data do cadastro.</p>}
    </Card>
  );
}
