"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { btnSecondary } from "@/components/ui";
import { ANDAMENTOS, rotuloDoAndamento, type AndamentoDoPedido } from "@/lib/vitrine";
import { mudarAndamentoDoPedido } from "../../actions";

// Três passos que o cliente acompanha no link "Seu pedido". Tocar num passo leva até ele;
// o botão ao lado do WhatsApp avança um.
export function AndamentoDoPedidoControle({
  id,
  andamento,
  entrega,
  aviso,
}: {
  id: string;
  andamento: AndamentoDoPedido;
  entrega: "entrega" | "retirada";
  aviso: { nome: string | null; codigo: string; link: string | null };
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [valor, setValor] = useState(andamento);
  const indice = ANDAMENTOS.indexOf(valor);
  const proximo = ANDAMENTOS[indice + 1];

  function mudar(novo: AndamentoDoPedido) {
    const antes = valor;
    setValor(novo);
    run(() => mudarAndamentoDoPedido(id, novo), {
      onSuccess: () => router.refresh(),
      onError: () => setValor(antes),
    });
  }

  const primeiroNome = aviso.nome?.trim().split(/\s+/)[0];
  const texto = [
    `Oi${primeiroNome ? `, ${primeiroNome}` : ""}! Seu pedido #${aviso.codigo} está assim: ${rotuloDoAndamento(valor, entrega)}.`,
    aviso.link && `Acompanhe aqui: ${aviso.link}`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Andamento do pedido" className="grid grid-cols-3 gap-1.5">
        {ANDAMENTOS.map((a, i) => (
          <button key={a} type="button" disabled={isPending} aria-pressed={a === valor} onClick={() => mudar(a)} className="flex flex-col gap-1.5 py-1 text-left">
            <span className={`h-1.5 rounded-full ${i <= indice ? "bg-brand" : "bg-fill"}`} />
            <span className={`text-[12px] leading-tight ${a === valor ? "font-semibold text-ink" : "text-ink-muted"}`}>{rotuloDoAndamento(a, entrega)}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {/* a loja não guarda o telefone do cliente: o WhatsApp abre para escolher a conversa */}
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} flex-1 py-2.5`}>
          Avisar no WhatsApp
        </a>
        {proximo && (
          <button type="button" disabled={isPending} onClick={() => mudar(proximo)} className={`${btnSecondary} flex-1 py-2.5`}>
            Marcar: {rotuloDoAndamento(proximo, entrega).toLowerCase()}
          </button>
        )}
      </div>
    </div>
  );
}
