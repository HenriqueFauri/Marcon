"use client";

import { useState } from "react";
import { useToast } from "./toaster";
import { btnPrimary } from "./ui";

// Este endereço abre o app do Muse no celular (só ele: a página inicial fica no navegador).
export const MUSE = "https://muse.ai/chat";

// Dentro do toque, sem esperar: com a outra aba já aberta o navegador recusa a cópia moderna.
function copiarNaHora(texto: string) {
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.readOnly = true;
  campo.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
  document.body.append(campo);
  campo.select();
  campo.setSelectionRange(0, texto.length);
  let deu = false;
  try {
    deu = document.execCommand("copy");
  } catch {}
  campo.remove();
  return deu;
}

// Copia o texto e abre o Muse no mesmo toque: lá é só colar.
export function CopiarEAbrirMuse({ texto, aviso, aoCopiar, aoFalhar }: { texto: string; aviso: string; aoCopiar?: () => void; aoFalhar?: () => void }) {
  const toast = useToast();
  const [falhou, setFalhou] = useState(false);

  async function copiar() {
    try {
      if (!copiarNaHora(texto)) await navigator.clipboard.writeText(texto);
      setFalhou(false);
      toast.success(aviso);
      // depois de o link abrir: trocar a tela antes cancelaria a ida ao Muse
      if (aoCopiar) setTimeout(aoCopiar, 600);
    } catch {
      setFalhou(true);
      aoFalhar?.();
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <a href={MUSE} target="_blank" rel="noopener noreferrer" onClick={copiar} className={btnPrimary}>
        Copiar e abrir o Muse
      </a>
      {falhou && (
        <div role="alert" className="max-w-sm text-[13px] text-ink-muted">
          Não deu pra copiar. Selecione e copie:
          <p className="mt-1 select-all whitespace-pre-line break-words text-[15px] text-ink">{texto}</p>
        </div>
      )}
    </div>
  );
}
