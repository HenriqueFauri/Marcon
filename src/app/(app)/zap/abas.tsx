"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Segmentos } from "@/components/ui";

export const BASE_ZAP = "/zap";

// 2 abas: Itens e Fluxos, visíveis só em /zap e /zap/fluxos (celular e computador).
export function AbasZap() {
  const pathname = usePathname();
  return (
    <div className="mb-6">
      <Segmentos
        rotulo="Seções do WhatsApp"
        substituir={false}
        itens={[
          { href: BASE_ZAP, label: "Itens", ativo: pathname === BASE_ZAP },
          { href: "/zap/fluxos", label: "Fluxos", ativo: pathname.startsWith("/zap/fluxos") },
        ]}
      />
    </div>
  );
}

// /zap e Sequências ganham largura no computador; o editor de fluxo, mais ainda.
export function LarguraZap({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const larga = pathname === BASE_ZAP || pathname.startsWith("/zap/sequencias");
  const editor = pathname.startsWith("/zap/fluxos/");
  return <div className={`mx-auto max-w-2xl ${editor ? "lg:max-w-6xl" : larga ? "lg:max-w-5xl" : ""}`}>{children}</div>;
}
