"use client";

import { RotuloAcao } from "@/components/rotulo-acao";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/modal";
import { Interruptor } from "@/components/ajustes";
import { useAction } from "@/components/use-action";
import { btnDanger, btnGhost } from "@/components/ui";
import { excluirProduto } from "../actions";

// Confirmação de exclusão; quem abre é o menu "…" do produto.
export function ExcluirProduto({ produtoId, nome, aberto, aoFechar }: { produtoId: string; nome: string; aberto: boolean; aoFechar: () => void }) {
  const router = useRouter();
  const [apagarHistorico, setApagarHistorico] = useState(false);
  const { isPending, run } = useAction();

  return (
      <Modal
        open={aberto}
        onClose={aoFechar}
        title={`Excluir “${nome}”?`}
        description="O produto será apagado. As compras e lançamentos de caixa que ele já gerou são seus. Escolha o que fazer com eles."
        size="sm"
      >
        <div className="mb-4">
          <Interruptor
            name="apagar_historico"
            padrao={apagarHistorico}
            onMudar={setApagarHistorico}
            titulo="Apagar também o histórico"
            ajuda="Estoque e caixa deste produto. Desligado (recomendado), o dinheiro que ele já movimentou continua nos relatórios."
          />
        </div>

        <div className="flex justify-end gap-2">
          <button onClick={aoFechar} className={btnGhost}>
            Cancelar
          </button>
          <button
            disabled={isPending}
            onClick={() =>
              run(() => excluirProduto(produtoId, apagarHistorico), {
                onSuccess: () => {
                  aoFechar();
                  router.push("/produtos");
                },
              })
            }
            className={btnDanger}
          >
            <RotuloAcao pendente={isPending} ocupado="Excluindo...">{"Excluir produto"}</RotuloAcao>
          </button>
        </div>
      </Modal>
  );
}
