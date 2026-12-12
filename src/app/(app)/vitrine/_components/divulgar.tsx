"use client";

import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toaster";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { IconWhatsapp } from "@/components/icons";

export function CopiarLink({ link, className }: { link: string; className: string }) {
  const toast = useToast();
  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não consegui copiar o link.");
    }
  }
  return (
    <button type="button" onClick={copiar} className={className}>
      Copiar link
    </button>
  );
}

// Divulgar a loja num lugar só: WhatsApp (status, grupos, clientes), copiar o link e o QR para imprimir.
export function Divulgar({ link, nomeLoja, className, children }: { link: string; nomeLoja: string; className: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [imagem, setImagem] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto || imagem) return;
    QRCode.toDataURL(link, { width: 1024, margin: 2, errorCorrectionLevel: "M" })
      .then(setImagem)
      .catch(() => setImagem(null));
  }, [aberto, imagem, link]);

  const texto = `Confira os produtos da ${nomeLoja} e faça seu pedido por aqui: ${link}`;
  const arquivo = `qr-${nomeLoja.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "loja"}.png`;

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className={className}>
        {children}
      </button>
      <Modal folha size="sm" open={aberto} onClose={() => setAberto(false)} title="Divulgar loja">
        <div className="flex flex-col items-center gap-3">
          {imagem ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imagem} alt={`QR code do link da loja ${nomeLoja}`} className="aspect-square w-44 rounded-2xl bg-white" />
          ) : (
            <div className="aspect-square w-44 animate-pulse rounded-2xl bg-fill" />
          )}
          <p className="max-w-full truncate text-[14px] text-ink-muted">{link.replace(/^https?:\/\//, "")}</p>
          <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} w-full py-3`}>
            <IconWhatsapp />
            Mandar no WhatsApp
          </a>
          <div className="grid w-full grid-cols-2 gap-2">
            <CopiarLink link={link} className={`${btnSecondary} py-2.5`} />
            {imagem ? (
              <a href={imagem} download={arquivo} className={`${btnSecondary} py-2.5`}>
                Baixar QR
              </a>
            ) : (
              <span className={`${btnSecondary} py-2.5 opacity-50`}>Baixar QR</span>
            )}
          </div>
          <a href={link} target="_blank" rel="noopener noreferrer" className="text-[15px] font-medium text-brand-text">
            Ver loja
          </a>
        </div>
      </Modal>
    </>
  );
}
