"use client";

import { useState } from "react";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { Modal } from "@/components/modal";
import { SetaLink } from "@/components/seta-link";
import { SignOutButton } from "@/components/sign-out-button";
import { IconShield, IconStore, IconUsers } from "@/components/icons";
import { Logo } from "./cartoes";
import { PerfilForm } from "./perfil-form";

// loja e conta num bloco só: quem é (loja e email) em cima e os ajustes dos dois embaixo
export function CartaoConta({
  nome,
  email,
  negocio,
  logoUrl,
  recibo,
}: {
  nome: string;
  email: string;
  negocio: string;
  logoUrl: string | null;
  recibo: string;
}) {
  const [aberto, setAberto] = useState(false);

  return (
    <Grupo semPadding>
      <div className="flex items-center gap-3 p-4">
        <Logo nome={negocio} url={logoUrl} className="h-14 w-14 rounded-2xl text-[19px]" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[17px] font-semibold text-ink">{negocio}</b>
          <span className="block truncate text-[13px] text-ink-muted">{email}</span>
        </span>
      </div>
      <div className="border-t border-line">
        <LinhaLink href="/configuracoes/loja" icone={<IconStore width={17} height={17} />} tom="bg-brand text-on-brand" rotulo="Dados da loja" detalhe={recibo} />
        <button type="button" onClick={() => setAberto(true)} className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left text-[17px] text-ink transition hover:bg-fill/60 active:bg-fill">
          <span aria-hidden="true" className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-fill-strong text-ink">
            <IconUsers width={17} height={17} />
          </span>
          <span className="min-w-0 flex-1 truncate">Seu perfil</span>
          {nome && <span className="max-w-[45%] truncate text-ink-muted">{nome}</span>}
          <SetaLink />
        </button>
        <div className="border-t border-line">
          <LinhaLink href="/redefinir-senha" icone={<IconShield width={17} height={17} />} tom="bg-fill-strong text-ink" rotulo="Trocar senha" />
        </div>
      </div>
      <div className="border-t border-line">
        <SignOutButton className="flex w-full items-center justify-center gap-2 px-4 py-3 text-[15px] font-medium text-danger transition hover:bg-fill/60 disabled:opacity-50" />
      </div>

      <Modal open={aberto} onClose={() => setAberto(false)} title="Seu perfil" folha>
        <PerfilForm nome={nome} email={email} />
      </Modal>
    </Grupo>
  );
}
