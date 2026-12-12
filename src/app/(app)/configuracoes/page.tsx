import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { Badge, btnPrimary, btnSecondary, btnSmallNeutro } from "@/components/ui";
import { rotuloDaSituacao, situacaoDaAssinatura } from "@/lib/assinatura";
import { formatBRL, formatData, formatarTelefone } from "@/lib/format";
import { SAQUE_MINIMO, linkDeIndicacao, resumoDoAfiliado } from "@/lib/indicacao";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { lerPreferencias, montarExemplo, GRUPOS } from "@/lib/notificacoes";
import { DIAS_DE_TESTE, PLANO_GRATIS } from "@/lib/planos";
import { lerUso } from "@/lib/uso";
import { BuscaAjustes } from "./busca";
import { Arco, AvisoExemplo, Barra, Barras, CartaoLink, Logo, Rosca, TituloCartao, classeCartao } from "./cartoes";
import { CartaoConta } from "./conta";
import { CopiarLink } from "./copiar-link";
import { comTotais, vendasDe90Dias } from "./dados";

export const metadata: Metadata = { title: "Configurações" };

export default async function ConfiguracoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: canais }, { data: formas }, vendas, { data: linha }, uso, { data: comissoes }, { data: saques }, { data: afiliado }, { data: vitrine }, base] =
    await Promise.all([
      supabase.from("canais_venda").select("id, nome").order("nome"),
      supabase.from("formas_pagamento").select("id, nome").order("nome"),
      vendasDe90Dias(supabase),
      supabase.from("assinaturas").select("plano, ciclo, status, proximo_vencimento, cortesia_ate, cortesia_em").maybeSingle(),
      lerUso(supabase),
      supabase.from("comissoes").select("valor, liberada_em, estornada_em"),
      supabase.from("saques").select("valor, status"),
      // só leitura: o link nasce na tela do Indique
      supabase.from("afiliados").select("codigo").maybeSingle(),
      supabase.from("vitrines").select("slug, ativa").maybeSingle(),
      enderecoDoApp(),
    ]);

  const meta = user.user_metadata ?? {};
  const texto = (chave: string) => (meta[chave] as string | undefined) ?? "";
  const nome = texto("nome") || texto("full_name") || texto("name");
  const negocio = texto("nome_negocio") || "Sua loja";
  const logoPath = texto("empresa_logo_path");
  const { data: logo } = logoPath ? await supabase.storage.from("logo-empresa").createSignedUrl(logoPath, 3600) : { data: null };

  // o que vai no recibo: quanto já está preenchido
  const recibo = [
    { nome: "Nome", feito: !!texto("nome_negocio") },
    { nome: "Logo", feito: !!logoPath },
    { nome: "Telefone", feito: !!texto("empresa_telefone") },
    { nome: "Email", feito: !!texto("empresa_email") },
    { nome: "Endereço", feito: !!texto("empresa_endereco") },
    { nome: "CPF ou CNPJ", feito: !!texto("empresa_documento") },
    { nome: "Chave PIX", feito: !!texto("empresa_pix") },
  ];
  const faltam = recibo.filter((r) => !r.feito);

  const situacao = situacaoDaAssinatura(linha, user.created_at);
  const selo = rotuloDaSituacao(situacao);
  // pendente sem período pago segue no teste ou no grátis; só plano pago valendo mostra "Plano Marcon"
  const planoQueVale = situacao.tipo === "teste" || situacao.tipo === "gratis" ? situacao.tipo : (situacao.contaComo ?? "pago");
  const validade =
    situacao.tipo === "cortesia"
      ? situacao.cortesiaAte && `Cortesia até ${formatData(situacao.cortesiaAte)}`
      : situacao.tipo === "atrasada" || !situacao.proximoVencimento
        ? null
        : `${situacao.tipo === "ativa" ? "Próxima cobrança" : "Vale até"} ${formatData(situacao.proximoVencimento)}`;
  // no grátis a vitrine sai do ar, mesmo com ativa marcada
  const vitrineNoAr = !!vitrine?.ativa && planoQueVale !== "gratis";
  const resumo = resumoDoAfiliado(comissoes ?? [], saques ?? []);
  const link = afiliado ? linkDeIndicacao(base, afiliado.codigo as string) : null;

  const preferencias = lerPreferencias(meta);
  const avisosLigados = GRUPOS.length - preferencias.desativados.length;
  const exemplo = montarExemplo(preferencias, "venda", 0);

  return (
    <div className="mx-auto max-w-5xl">
      <BuscaAjustes>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <section className={`${classeCartao(true)} lg:col-span-8`}>
            <div className="relative z-10 flex h-full flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
              <Logo nome={negocio} url={logo?.signedUrl ?? null} className="h-[88px] w-[88px] rounded-3xl text-[28px]" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[24px] font-bold tracking-tight text-ink">{negocio}</h2>
                <p className="truncate text-[13px] text-ink-muted">
                  {[formatarTelefone(texto("empresa_telefone")), texto("empresa_email")].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Link href="/configuracoes/loja" className={btnPrimary}>
                    Editar loja
                  </Link>
                  <Link href={vitrineNoAr ? `/loja/${vitrine.slug}` : "/vitrine"} className={btnSecondary}>
                    Ver vitrine
                  </Link>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center">
                <Arco feito={recibo.length - faltam.length} total={recibo.length} />
                <p className="text-[12px] text-ink-muted">{faltam.length ? "Falta no recibo" : "Recibo completo"}</p>
                {faltam.length > 0 && (
                  <div className="mt-2 flex max-w-[220px] flex-wrap justify-center gap-1.5">
                    {faltam.slice(0, 4).map((f) => (
                      <Link key={f.nome} href="/configuracoes/loja" className={btnSmallNeutro}>
                        + {f.nome}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <CartaoLink href="/assinatura" titulo="Plano" vivo className="lg:col-span-4" extra={<Badge tone={selo.tom}>{selo.texto}</Badge>}>
            <div className="relative z-10 flex flex-col gap-3">
              {planoQueVale === "teste" ? (
                <>
                  <p>
                    <span className="text-[44px] font-bold leading-none tracking-tight text-ink tabular-nums">{situacao.diasRestantes}</span>{" "}
                    <span className="text-[17px] font-semibold text-ink">{situacao.diasRestantes === 1 ? "dia de teste" : "dias de teste"}</span>
                  </p>
                  <div aria-hidden="true" className="flex gap-[3px]">
                    {Array.from({ length: DIAS_DE_TESTE }, (_, i) => (
                      <span key={i} className={`h-7 flex-1 rounded-full ${i < situacao.diasRestantes ? "bg-brand" : "bg-fill-strong"}`} />
                    ))}
                  </div>
                  {uso && uso.produtos > PLANO_GRATIS.limites.produtos && (
                    <p className="text-[13px] text-ink-muted">
                      No grátis o limite é {PLANO_GRATIS.limites.produtos} produtos. Você tem {uso.produtos}.
                    </p>
                  )}
                </>
              ) : planoQueVale === "gratis" ? (
                <>
                  <p className="text-[24px] font-bold tracking-tight text-ink">Plano grátis</p>
                  {uso &&
                    [
                      { rotulo: "Produtos", tem: uso.produtos, limite: uso.limites.produtos },
                      { rotulo: "Vendas no mês", tem: uso.vendasMes, limite: uso.limites.vendasMes },
                      { rotulo: "Anúncios com IA no mês", tem: uso.iaMes, limite: uso.limites.iaMes },
                    ].map((u) =>
                      u.limite === null ? null : (
                        <div key={u.rotulo}>
                          <p className="mb-1 flex justify-between gap-2 text-[13px]">
                            <span className="text-ink">{u.rotulo}</span>
                            <span className="text-ink-muted tabular-nums">
                              {u.tem} de {u.limite}
                            </span>
                          </p>
                          <Barra fracao={u.tem / u.limite} classe={u.tem >= u.limite * 0.8 ? "bg-warning" : "bg-brand"} />
                        </div>
                      ),
                    )}
                </>
              ) : (
                <>
                  <p className="text-[24px] font-bold tracking-tight text-ink">{situacao.tipo === "atrasada" ? "Pagamento atrasado" : "Plano Marcon"}</p>
                  {validade && <p className="text-[13px] text-ink-muted">{validade}</p>}
                </>
              )}
            </div>
          </CartaoLink>

          <CartaoLink href="/configuracoes/pagamentos" titulo="Pagamentos" className="lg:col-span-4">
            <Rosca itens={comTotais(formas ?? [], vendas, "forma_pagamento")} />
            <p className="text-[13px] text-ink-muted">Últimos 90 dias</p>
          </CartaoLink>

          <CartaoLink href="/configuracoes/canais" titulo="Canais de venda" className="lg:col-span-4">
            <Barras itens={comTotais(canais ?? [], vendas, "canal")} />
            <p className="text-[13px] text-ink-muted">Últimos 90 dias</p>
          </CartaoLink>

          <CartaoLink
            href="/configuracoes/avisos"
            titulo="Avisos"
            className="lg:col-span-4"
            extra={<Badge tone={avisosLigados ? "positive" : "neutral"}>{avisosLigados === 1 ? "1 ligado" : `${avisosLigados} ligados`}</Badge>}
          >
            <AvisoExemplo titulo={exemplo.titulo} corpo={exemplo.corpo} />
          </CartaoLink>

          <section className={`${classeCartao(true)} flex flex-col gap-3 lg:col-span-4`}>
            <div className="relative z-10 flex flex-col gap-3">
              <TituloCartao
                extra={
                  <Link href="/indique" className="text-[13px] font-semibold text-brand-text hover:underline">
                    Abrir
                  </Link>
                }
              >
                Indique e ganhe
              </TituloCartao>
              <p className="text-[34px] font-bold leading-none tracking-tight text-ink tabular-nums">{formatBRL(resumo.disponivel)}</p>
              <div>
                <Barra fracao={resumo.disponivel / SAQUE_MINIMO} />
                <p className="mt-1.5 text-[13px] text-ink-muted">
                  {resumo.disponivel >= SAQUE_MINIMO ? "Já dá pra sacar" : `Faltam ${formatBRL(SAQUE_MINIMO - resumo.disponivel)} pra sacar`}
                </p>
              </div>
              {link && <CopiarLink link={link} />}
            </div>
          </section>

          <CartaoConta nome={nome} email={user.email ?? ""} />

          <Grupo semPadding className="min-w-0 lg:col-span-4 [&>div]:h-full">
            <LinhaLink href="/importar" rotulo="Importar" detalhe="Planilha ou PDF" />
            <LinhaLink href="/api/exportar/produtos" externo rotulo="Baixar produtos" detalhe="CSV" />
            <LinhaLink href="/api/exportar/vendas" externo rotulo="Baixar vendas" detalhe="CSV" />
            <LinhaLink href="/api/exportar/clientes" externo rotulo="Baixar clientes" detalhe="CSV" />
            <LinhaLink href="/api/exportar/caixa" externo rotulo="Baixar caixa" detalhe="CSV" />
          </Grupo>
        </div>
      </BuscaAjustes>
    </div>
  );
}
