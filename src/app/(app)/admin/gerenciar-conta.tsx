"use client";

import { useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/modal";
import { Grupo, LinhaInfo } from "@/components/ajustes";
import { TresNumeros } from "@/components/ui";
import { IconEllipsis } from "@/components/icons";
import { AcoesConta } from "./acoes-conta";
import { CortesiaDaConta } from "./cortesia-da-conta";
import { brlSemCentavos } from "./formato";

// O que o admin muda numa conta, já montado no servidor (datas formatadas).
export interface ContaGerenciavel {
  id: string;
  email: string;
  titulo: string;
  pagante: boolean;
  cortesia: { ativa: boolean; valeAte: string | null; motivo: string | null; dadaEm: string | null };
  podeBloquear: boolean;
  bloqueada: boolean;
  numeros: { vendidoNoMes: number; lucroNoMes: number; vendasNoMes: number; diasDeConta: number };
}

// Cortesia. Usado na página da conta e na folha de ações da lista.
export function GerenciarConta({ conta }: { conta: ContaGerenciavel }) {
  const { cortesia } = conta;
  return (
    <Grupo
      titulo="Cortesia"
      semPadding
      // a lista de motivos abre por cima do cartão
      className="[&>div]:overflow-visible"
      rodape={conta.pagante ? undefined : "O prazo conta o dia de hoje. O cliente é avisado na hora e 3 dias antes de acabar."}
    >
      {conta.pagante ? (
        <p className="px-4 py-3 text-[15px] text-ink-muted">Paga pelo Asaas. Para dar cortesia, cancele a assinatura antes.</p>
      ) : (
        <>
          {cortesia.ativa && (
            <>
              <LinhaInfo rotulo="Vale até" valor={cortesia.valeAte ?? "Sem prazo (antiga)"} />
              <LinhaInfo rotulo="Motivo atual" valor={cortesia.motivo ?? "Sem motivo"} />
              {cortesia.dadaEm && <LinhaInfo rotulo="Dada em" valor={cortesia.dadaEm} />}
            </>
          )}
          <CortesiaDaConta id={conta.id} email={conta.email} ativa={cortesia.ativa} />
        </>
      )}
    </Grupo>
  );
}

// Botão "⋯" de cada linha da lista de contas: abre a folha com os números e as ações, sem sair da lista.
export function AcoesRapidas({ conta }: { conta: ContaGerenciavel }) {
  const [aberto, setAberto] = useState(false);
  const n = conta.numeros;
  return (
    <>
      <button
        type="button"
        aria-label={`Ações de ${conta.titulo}`}
        onClick={() => setAberto(true)}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-fill hover:text-ink active:bg-fill-strong"
      >
        <IconEllipsis width={20} height={20} />
      </button>
      <Modal open={aberto} onClose={() => setAberto(false)} title={conta.titulo} description={conta.email} folha>
        <div className="flex flex-col gap-5">
          <TresNumeros
            itens={[
              { label: "No mês", value: brlSemCentavos(n.vendidoNoMes), hint: n.vendasNoMes === 1 ? "1 venda" : `${n.vendasNoMes} vendas` },
              { label: "Lucro", value: brlSemCentavos(n.lucroNoMes), hint: "no mês" },
              { label: "Na base", value: n.diasDeConta, hint: n.diasDeConta === 1 ? "dia" : "dias" },
            ]}
          />
          <GerenciarConta conta={conta} />
          <div className="flex flex-wrap items-center justify-between gap-3 px-4">
            <Link href={`/admin/contas/${conta.id}`} className="py-1 text-[15px] font-medium text-brand-text hover:underline">
              Ver vendas e produtos
            </Link>
            {conta.podeBloquear && <AcoesConta id={conta.id} email={conta.email} bloqueada={conta.bloqueada} />}
          </div>
        </div>
      </Modal>
    </>
  );
}
