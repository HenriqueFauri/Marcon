"use client";

import { useState } from "react";
import { LinhaLink } from "@/components/ajustes";
import { Modal } from "@/components/modal";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { PerfilForm } from "./perfil-form";

export function CartaoConta({ nome, email }: { nome: string; email: string }) {
  const [aberto, setAberto] = useState(false);

  return (
    <section className="hairline min-w-0 overflow-hidden rounded-3xl bg-surface lg:col-span-4">
      <button type="button" onClick={() => setAberto(true)} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-fill/60">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-[15px] font-bold text-on-brand">
          {(nome || email).slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[17px] font-semibold text-ink">{nome || "Seu perfil"}</b>
          <span className="block truncate text-[13px] text-ink-muted">{email}</span>
        </span>
        <span aria-hidden="true" className="text-lg text-ink-faint">›</span>
      </button>
      <div className="border-t border-line">
        <LinhaLink href="/redefinir-senha" rotulo="Trocar senha" />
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
    </section>
  );
}
