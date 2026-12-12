"use client";

import { useState, type ReactNode } from "react";
import { CampoBusca } from "@/components/search-input";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { PageHeader } from "@/components/ui";

const INDICE = [
  { rotulo: "Nome, logo e endereço", href: "/configuracoes/loja", termos: "loja empresa telefone email cpf cnpj recibo" },
  { rotulo: "Chave PIX", href: "/configuracoes/loja", termos: "cobrança saque" },
  { rotulo: "Formas de pagamento", href: "/configuracoes/pagamentos", termos: "pix cartão dinheiro ordem" },
  { rotulo: "Canais de venda", href: "/configuracoes/canais", termos: "marketplace whatsapp olx instagram padrão" },
  { rotulo: "Avisos no celular", href: "/configuracoes/avisos", termos: "notificações push lembrete resumo" },
  { rotulo: "Plano e assinatura", href: "/assinatura", termos: "pagar mensal anual cancelar teste" },
  { rotulo: "Indique e ganhe", href: "/indique", termos: "link saque comissão" },
  { rotulo: "Trocar senha", href: "/redefinir-senha", termos: "conta segurança" },
  { rotulo: "Trazer produtos e vendas", href: "/importar", termos: "importar planilha pdf exportar baixar" },
];

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// com busca digitada, os cartões dão lugar aos ajustes encontrados
export function BuscaAjustes({ children }: { children: ReactNode }) {
  const [busca, setBusca] = useState("");
  const alvo = semAcento(busca.trim());
  const achados = INDICE.filter((i) => semAcento(`${i.rotulo} ${i.termos}`).includes(alvo));

  return (
    <>
      <PageHeader
        title="Configurações"
        action={
          <div className="w-[calc(100vw-2rem)] sm:w-64">
            <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar ajuste" />
          </div>
        }
      />
      {!alvo ? (
        children
      ) : achados.length ? (
        <Grupo semPadding>
          {achados.map((i) => (
            <LinhaLink key={i.rotulo} href={i.href} rotulo={i.rotulo} />
          ))}
        </Grupo>
      ) : (
        <p className="px-4 text-[15px] text-ink-muted">Nada encontrado.</p>
      )}
    </>
  );
}
