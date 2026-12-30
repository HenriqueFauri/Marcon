"use client";

import type { ReactNode } from "react";
import { useToast } from "./toaster";
import { btnSmallNeutro } from "./ui";

// Copia um texto pronto e avisa. `children` é o rótulo do botão.
export function BotaoCopiar({ texto, aviso, className = btnSmallNeutro, children = "Copiar" }: { texto: string; aviso: string; className?: string; children?: ReactNode }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          toast.success(aviso);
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
