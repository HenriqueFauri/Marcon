import type { ReactNode } from "react";
import Link from "next/link";
import type { VersaoNoMuse } from "@/lib/muse";
import { EmptyState, btnGhost, btnPrimary } from "@/components/ui";
import { BotaoCopiar } from "@/components/botao-copiar";
import { CopiarEAbrirMuse, MUSE } from "@/components/abrir-muse";
import { LogoMuse } from "@/components/logo-muse";
import { EscolherAnuncios } from "./escolher";

// O que fazer agora com a fila: mesmo cartão da tela de conectar, um botão por vez.
export function CartaoDaFila({ conectado, fila, mensagem }: { conectado: boolean; fila: VersaoNoMuse[]; mensagem: string }) {
  const prontos = fila.filter((v) => v.problemas.length === 0);
  const novos = prontos.filter((v) => !v.entregueEm).length;
  const cartao = (title: string, description: string, action?: ReactNode) => (
    <EmptyState ilustracao={<LogoMuse tamanho="cartao" />} title={title} description={description} action={action} />
  );

  if (!conectado) {
    return cartao(
      "Conecte o Muse",
      "Ele publica seus anúncios no Marketplace.",
      <Link href="/configuracoes/muse" className={btnPrimary}>
        Conectar
      </Link>,
    );
  }
  if (fila.length === 0) {
    return cartao(
      "Nenhum anúncio na fila",
      "Escolha quais o Muse publica no Marketplace.",
      <EscolherAnuncios className={btnPrimary}>Escolher anúncios</EscolherAnuncios>,
    );
  }
  if (novos > 0) {
    return cartao(
      novos === 1 ? "Publicar 1 anúncio" : `Publicar ${novos} anúncios`,
      "Cole o pedido no Muse e confirme por lá.",
      <CopiarEAbrirMuse texto={mensagem} aviso="Pedido copiado. Cole no Muse." />,
    );
  }
  // pedir de novo o que ele já pegou pode repetir o anúncio: aqui o principal é só abrir a conversa
  if (prontos.length > 0) {
    return cartao(
      "Falta confirmar no Muse",
      "Já publicou? Tire da fila pra não repetir.",
      <>
        <a href={MUSE} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
          Abrir o Muse
        </a>
        <BotaoCopiar texto={mensagem} aviso="Pedido copiado. Cole no Muse." className={btnGhost}>
          Copiar pedido de novo
        </BotaoCopiar>
      </>,
    );
  }
  return cartao(fila.length === 1 ? "Falta completar o anúncio" : `Falta completar ${fila.length} anúncios`, "Toque no anúncio pra arrumar.");
}
