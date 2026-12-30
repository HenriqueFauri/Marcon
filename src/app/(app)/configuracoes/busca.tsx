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
  { rotulo: "Muse", href: "/configuracoes/muse", termos: "conectar marketplace publicar anúncio ia chave acesso" },
  { rotulo: "Notificações no celular", href: "/configuracoes/avisos", termos: "avisos push lembrete resumo" },
  { rotulo: "Plano e assinatura", href: "/assinatura", termos: "pagar mensal anual cancelar teste" },
  { rotulo: "Indique e ganhe", href: "/indique", termos: "link saque comissão" },
  { rotulo: "Trocar senha", href: "/redefinir-senha", termos: "conta segurança" },
  { rotulo: "Trazer produtos e vendas", href: "/importar", termos: "importar planilha pdf" },
  { rotulo: "Baixar produtos", href: "/api/exportar/produtos", termos: "exportar csv planilha excel" },
  { rotulo: "Baixar vendas", href: "/api/exportar/vendas", termos: "exportar csv planilha excel" },
  { rotulo: "Baixar clientes", href: "/api/exportar/clientes", termos: "exportar csv planilha excel" },
  { rotulo: "Baixar caixa", href: "/api/exportar/caixa", termos: "exportar csv planilha excel" },
  // ficam no cartão da conta: tocar limpa a busca e mostra os cartões
  { rotulo: "Seu perfil e sair", href: "", termos: "nome conta logout" },
];

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// com busca digitada, os cartões dão lugar aos ajustes encontrados
export function BuscaAjustes({ children }: { children: ReactNode }) {
  const [busca, setBusca] = useState("");
  const alvo = semAcento(busca.trim());
  const achados = INDICE.filter((i) => semAcento(`${i.rotulo} ${i.termos}`).includes(alvo));

  return (
    <>
      {/* busca embaixo do título, como em Produtos, na mesma largura das listas */}
      <PageHeader title="Configurações" />
      <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar ajuste" className="mb-6" />
      {!alvo ? (
        children
      ) : achados.length ? (
        <Grupo semPadding>
          {achados.map((i) => (
            i.href ? (
              <LinhaLink key={i.rotulo} href={i.href} externo={i.href.startsWith("/api/")} rotulo={i.rotulo} />
            ) : (
              <button key={i.rotulo} type="button" onClick={() => setBusca("")} className="w-full border-t border-line px-4 py-3 text-left text-[17px] text-ink transition first:border-t-0 hover:bg-fill/60">
                {i.rotulo}
              </button>
            )
          ))}
        </Grupo>
      ) : (
        <p className="px-4 text-[15px] text-ink-muted">Nada encontrado.</p>
      )}
    </>
  );
}
