"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useToast } from "@/components/toaster";
import { Grupo } from "@/components/ajustes";
import { btnSecondary, btnSmallNeutro } from "@/components/ui";
import { IconLink, IconWhatsapp } from "@/components/icons";

// Convite do Indique e ganhe na primeira venda, o momento em que o app acabou de mostrar valor.
// Aparece uma vez por aparelho: o cookie marca na primeira exibição e a página não mostra de novo.
// Mesmo nome em page.tsx (constante de arquivo "use client" não chega ao servidor como valor).
const COOKIE_CONVITE = "marcon-convite-indicacao";

export function ConviteIndicacao({ link, mensagem, rodape }: { link: string; mensagem: string; rodape: string }) {
  const toast = useToast();
  const [aberto, setAberto] = useState(true);

  useEffect(() => {
    document.cookie = `${COOKIE_CONVITE}=1; path=/; max-age=31536000; samesite=lax`;
  }, []);

  if (!aberto) return null;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Abra o Indique e ganhe e copie de lá.");
    }
  }

  return (
    <Grupo titulo="Indique e ganhe" rodape={rodape}>
      <p className="text-[15px] text-ink">
        Conhece alguém que vende no Marketplace ou no WhatsApp? Mande seu link e ganhe com cada assinatura.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btnSecondary} w-full sm:w-auto`}
        >
          <IconWhatsapp width={18} height={18} /> Mandar no WhatsApp
        </a>
        <button type="button" onClick={copiar} className={`${btnSecondary} w-full sm:w-auto`}>
          <IconLink width={16} height={16} /> Copiar link
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <Link href="/indique" className="text-[15px] font-semibold text-brand-text">
          Ver as regras
        </Link>
        <button type="button" onClick={() => setAberto(false)} className={btnSmallNeutro}>
          Agora não
        </button>
      </div>
    </Grupo>
  );
}
