"use client";

import { useState } from "react";
import { BotaoMenu, ItemMenu, MenuPopover } from "@/components/menu-popover";
import { IconEllipsis } from "@/components/icons";
import { btnSecondary } from "@/components/ui";
import { ExcluirProduto } from "./excluir-produto";

// Editar, Duplicar e Excluir no "…" ao lado do Vender
export function MaisAcoes({ produtoId, nome }: { produtoId: string; nome: string }) {
  const [excluindo, setExcluindo] = useState(false);
  return (
    <>
      <MenuPopover
        rotulo={<IconEllipsis width={22} height={22} />}
        rotuloAcessivel="Mais ações do produto"
        titulo="Produto"
        alinhar="direita"
        classeBotao={`${btnSecondary} h-full w-12 !px-0`}
      >
        <ItemMenu href={`/produtos/${produtoId}/editar`} substituir={false}>
          Editar produto
        </ItemMenu>
        <ItemMenu href={`/produtos/novo?copiar=${produtoId}`} substituir={false}>
          Duplicar produto
        </ItemMenu>
        <BotaoMenu perigo onClick={() => setExcluindo(true)}>
          Excluir produto
        </BotaoMenu>
      </MenuPopover>
      <ExcluirProduto produtoId={produtoId} nome={nome} aberto={excluindo} aoFechar={() => setExcluindo(false)} />
    </>
  );
}
