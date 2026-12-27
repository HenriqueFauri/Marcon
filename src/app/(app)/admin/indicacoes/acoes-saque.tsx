"use client";

import { useRouter } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { useAction } from "@/components/use-action";
import { useToast } from "@/components/toaster";
import { formatBRL } from "@/lib/format";
import { BotaoMenu, MenuPopover } from "@/components/menu-popover";
import { IconEllipsis } from "@/components/icons";
import { btnSmall, btnSmallNeutro } from "@/components/ui";
import { marcarSaquePago, recusarSaque } from "../actions";

export function AcoesSaque({ id, valor, chavePix }: { id: string; valor: number; chavePix: string }) {
  const router = useRouter();
  const toast = useToast();
  const { isPending, run } = useAction();

  async function copiarChave() {
    try {
      await navigator.clipboard.writeText(chavePix);
      toast.success("Chave PIX copiada.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }

  return (
    <div className="flex items-center gap-2 pl-14 sm:justify-end sm:pl-0">
      <button type="button" className={btnSmallNeutro} onClick={copiarChave}>
        Copiar PIX
      </button>
      <ConfirmButton
        title={`Fez o PIX de ${formatBRL(valor)}?`}
        description="Confirme só depois de pagar. O saque passa para pago e some desta lista."
        confirmLabel="Já paguei"
        ariaLabel="Marcar como pago"
        onConfirm={() => marcarSaquePago(id)}
        onDone={() => router.refresh()}
        className={`${btnSmall} bg-botao`}
      >
        Paguei
      </ConfirmButton>
      <MenuPopover
        rotulo={<IconEllipsis width={20} height={20} />}
        rotuloAcessivel="Mais ações do saque"
        titulo="Saque"
        alinhar="direita"
        className="ml-auto sm:ml-0"
        classeBotao="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition hover:bg-fill hover:text-ink active:bg-fill-strong"
      >
        <BotaoMenu perigo onClick={() => !isPending && run(() => recusarSaque(id), { onSuccess: () => router.refresh() })}>
          Recusar
        </BotaoMenu>
      </MenuPopover>
    </div>
  );
}
