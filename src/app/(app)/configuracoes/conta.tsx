"use client";

import { useState } from "react";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { Modal } from "@/components/modal";
import { SetaLink } from "@/components/seta-link";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Logo } from "./cartoes";
import { PerfilForm } from "./perfil-form";

// loja e conta num bloco só: quem é (loja e email) em cima e os ajustes dos dois embaixo
export function CartaoConta({
  nome,
  email,
  negocio,
  logoUrl,
  recibo,
  vitrineHref,
}: {
  nome: string;
  email: string;
  negocio: string;
  logoUrl: string | null;
  recibo: string;
  vitrineHref: string;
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
        <LinhaLink href="/configuracoes/loja" rotulo="Dados da loja" detalhe={recibo} />
        <button type="button" onClick={() => setAberto(true)} className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left text-[17px] text-ink transition hover:bg-fill/60 active:bg-fill">
          <span className="min-w-0 flex-1 truncate">Seu perfil</span>
          {nome && <span className="max-w-[45%] truncate text-ink-muted">{nome}</span>}
          <SetaLink />
        </button>
        <div className="border-t border-line">
          <LinhaLink href={vitrineHref} rotulo="Ver vitrine" />
          <LinhaLink href="/redefinir-senha" rotulo="Trocar senha" />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
        <span className="text-[17px] text-ink">Aparência</span>
        <div className="w-44">
          <ThemeToggle />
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
