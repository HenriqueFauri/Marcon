"use client";

import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { ConfirmButton } from "@/components/confirm-button";
import { mudarStatusDoPedido } from "../../actions";

// ação destrutiva no fim da tela, como texto vermelho discreto, sempre com confirmação
export function AcaoDeStatus({ id, status }: { id: string; status: "novo" | "descartado" }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  // depois de descartar ou reabrir, volta para a lista de novos
  const voltar = () => router.push("/vitrine/pedidos?status=novo");

  if (status === "novo") {
    return (
      <div className="flex justify-center">
        <ConfirmButton
          title="Descartar este pedido?"
          description="Ele sai dos novos. Dá para voltar depois em Descartados."
          confirmLabel="Descartar"
          onConfirm={() => mudarStatusDoPedido(id, "descartado")}
          onDone={voltar}
          ariaLabel="Descartar pedido"
          className="px-4 py-2 text-[15px] font-medium text-danger"
        >
          Descartar pedido
        </ConfirmButton>
      </div>
    );
  }
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => run(() => mudarStatusDoPedido(id, "novo"), { onSuccess: voltar })}
      className="self-center px-4 py-2 text-[15px] font-medium text-brand-text disabled:opacity-50"
    >
      Voltar para os novos
    </button>
  );
}
