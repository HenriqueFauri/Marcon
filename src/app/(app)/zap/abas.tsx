"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { IconChevronLeft } from "@/components/icons";
import { Segmentos } from "@/components/ui";

export const BASE_ZAP = "/zap";

export const SECOES_ZAP = [
  { href: "/zap/mensagens", label: "Mensagens" },
  { href: "/zap/audios", label: "Áudios" },
  { href: "/zap/fotos", label: "Fotos e vídeos" },
  { href: "/zap/documentos", label: "Documentos" },
  { href: "/zap/sequencias", label: "Sequências" },
  { href: "/zap/fluxos", label: "Fluxos" },
];

// nas abas do computador cabem 7 seções: rótulos curtos onde o nome é longo
const CURTOS: Record<string, string> = { "/zap/fotos": "Fotos" };
const ABAS = [{ href: BASE_ZAP, label: "Geral" }, ...SECOES_ZAP.map((s) => ({ ...s, label: CURTOS[s.href] ?? s.label }))];

// Cabeçalho da área WhatsApp, como o da Vitrine. No computador: título e abas segmentadas. No celular,
// como no Ajustes do iPhone: a visão geral lista as seções e cada seção tem o próprio título com
// "‹ WhatsApp" para voltar.
export function CabecalhoZap() {
  const pathname = usePathname();
  // o editor de um fluxo é tela de detalhe: tem o próprio título e o "‹ Fluxos"
  if (pathname.startsWith("/zap/fluxos/")) return null;
  const secao = SECOES_ZAP.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
  return (
    <div className="mb-6">
      {secao && (
        <Link href={BASE_ZAP} className="-ml-1 mb-1 inline-flex items-center gap-0.5 text-[15px] font-medium text-brand-text sm:hidden">
          <IconChevronLeft width={18} height={18} />
          WhatsApp
        </Link>
      )}
      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">
        <span className="sm:hidden">{secao?.label ?? "WhatsApp"}</span>
        <span className="hidden sm:inline">WhatsApp</span>
      </h1>
      <div className="mt-5 hidden sm:block">
        <Segmentos
          rotulo="Seções do WhatsApp"
          substituir={false}
          itens={ABAS.map((a) => ({
            href: a.href,
            label: a.label,
            ativo: a.href === BASE_ZAP ? pathname === a.href : pathname.startsWith(a.href),
          }))}
        />
      </div>
    </div>
  );
}

// Sequências ganham largura no computador (lista e detalhe lado a lado); o editor de fluxo, mais ainda
export function LarguraZap({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const larga = pathname.startsWith("/zap/sequencias");
  const editor = pathname.startsWith("/zap/fluxos/");
  return <div className={`mx-auto max-w-2xl ${editor ? "lg:max-w-6xl" : larga ? "lg:max-w-5xl" : ""}`}>{children}</div>;
}
