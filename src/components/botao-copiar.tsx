"use client";

import type { ReactNode } from "react";
import { useToast } from "./toaster";
import { btnSmallNeutro } from "./ui";

// Copia um texto pronto e avisa. `children` é o rótulo do botão.
export function BotaoCopiar({
  texto,
  aviso,
  className = btnSmallNeutro,
  children = "Copiar",
  aoCopiar,
}: {
  texto: string;
  aviso: string;
  className?: string;
  children?: ReactNode;
  aoCopiar?: () => void; // só quando a cópia deu certo
}) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          toast.success(aviso);
          aoCopiar?.();
        } catch {
          toast.error("Não foi possível copiar.");
        }
      }}
      className={className}
    >
      {children}
    </button>
  );
}
