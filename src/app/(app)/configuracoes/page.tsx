import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { btnSmallNeutro } from "@/components/ui";
import { canalPadrao, ordenarFormas } from "@/lib/ajustes-venda";
import { situacaoDaAssinatura } from "@/lib/assinatura";
import { lerPreferencias, GRUPOS } from "@/lib/notificacoes";
import { BuscaAjustes } from "./busca";
import { CartaoConta } from "./conta";

export const metadata: Metadata = { title: "Configurações" };

const BAIXAR = [
  { rotulo: "Produtos", href: "/api/exportar/produtos" },
  { rotulo: "Vendas", href: "/api/exportar/vendas" },
  { rotulo: "Clientes", href: "/api/exportar/clientes" },
  { rotulo: "Caixa", href: "/api/exportar/caixa" },
];

export default async function ConfiguracoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: canais }, { data: formas }, { data: linha }, { data: vitrine }] = await Promise.all([
    supabase.from("canais_venda").select("id, nome").order("nome"),
    supabase.from("formas_pagamento").select("id, nome").order("nome"),
    supabase.from("assinaturas").select("plano, ciclo, status, proximo_vencimento, cortesia_ate, cortesia_em").maybeSingle(),
    supabase.from("vitrines").select("slug, ativa").maybeSingle(),
  ]);

  const meta = user.user_metadata ?? {};
  const texto = (chave: string) => (meta[chave] as string | undefined) ?? "";
  const nome = texto("nome") || texto("full_name") || texto("name");
  const negocio = texto("nome_negocio") || "Sua loja";
  const logoPath = texto("empresa_logo_path");
  const { data: logo } = logoPath ? await supabase.storage.from("logo-empresa").createSignedUrl(logoPath, 3600) : { data: null };

  // o que vai no recibo: quantos dados ainda faltam
  const faltam = [
    texto("nome_negocio"),
    logoPath,
    texto("empresa_telefone"),
    texto("empresa_email"),
    texto("empresa_endereco"),
    texto("empresa_documento"),
    texto("empresa_pix"),
  ].filter((v) => !v).length;

  // no grátis a vitrine sai do ar, mesmo com ativa marcada
  const situacao = situacaoDaAssinatura(linha, user.created_at);
  const gratis = situacao.tipo === "gratis" || ("contaComo" in situacao && situacao.contaComo === "gratis");
  const vitrineNoAr = !!vitrine?.ativa && !gratis;

  const primeiraForma = ordenarFormas(formas ?? [], meta)[0]?.nome;
  const padrao = canalPadrao(meta);
  const canal = canais?.find((c) => c.id === padrao)?.nome;
  const avisos = GRUPOS.length - lerPreferencias(meta).desativados.length;

  return (
    // mesma largura das telas de cada ajuste, para nada esticar no monitor grande
    <div className="mx-auto max-w-4xl">
      <BuscaAjustes>
        {/* uma coluna só: mesma largura, lida de cima para baixo */}
        <div className="flex flex-col gap-6">
          <CartaoConta
            nome={nome}
            email={user.email ?? ""}
            negocio={negocio}
            logoUrl={logo?.signedUrl ?? null}
            recibo={faltam === 0 ? "Completo" : faltam === 1 ? "Falta 1" : `Faltam ${faltam}`}
            vitrineHref={vitrineNoAr ? `/loja/${vitrine.slug}` : "/vitrine"}
          />

          <Grupo titulo="Vendas" semPadding>
            <LinhaLink href="/configuracoes/pagamentos" rotulo="Pagamentos" detalhe={primeiraForma} />
            <LinhaLink href="/configuracoes/canais" rotulo="Canais de venda" detalhe={canal} />
            <LinhaLink href="/configuracoes/avisos" rotulo="Notificações" detalhe={avisos === 1 ? "1 ligado" : `${avisos} ligados`} />
          </Grupo>

          <Grupo titulo="Seus dados" semPadding>
            <LinhaLink href="/importar" rotulo="Importar" detalhe="Planilha ou PDF" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <p className="text-[17px] text-ink">Baixar planilhas</p>
              <div className="flex flex-wrap gap-2">
                {BAIXAR.map((b) => (
                  <a key={b.href} href={b.href} target="_blank" rel="noopener noreferrer" className={btnSmallNeutro}>
                    {b.rotulo}
                  </a>
                ))}
              </div>
            </div>
          </Grupo>
        </div>
      </BuscaAjustes>
    </div>
  );
}
