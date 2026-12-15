import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminConfirmado } from "@/lib/admin";
import { dataISONoFuso, formatBRL, formatDataCurta, hojeISO, somarDias } from "@/lib/format";
import { ANUAL_POR_MES, PLANOS } from "@/lib/planos";
import { rotuloDeComoConheceu, type MarcasDoLink } from "@/lib/origem";
import { X0, X1, curvaMacia } from "@/lib/curva";
import { Card, ErrorMessage, PageHeader } from "@/components/ui";
import { Grupo } from "@/components/ajustes";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { IconAlert, IconDocumento, IconMegaphone, IconWallet } from "@/components/icons";
import { carregarContas, saquesPendentes, type LinhaConta } from "./carregar";
import { DIAS_PARADA } from "./paradas";
import { AbasAdmin, LinhaBarra, Pilula } from "./pecas";
import { MotivosDeCancelamento } from "./motivos-de-cancelamento";
import { OrigemDosCadastros, type GrupoDeOrigem } from "./origem-dos-cadastros";

export const metadata: Metadata = { title: "Administração" };

interface LinhaDeOrigem extends MarcasDoLink {
  owner_id: string;
  como_conheceu: string | null;
}

// o link marcado vale mais que o código de indicação: "instagram · bio"
function rotuloDoLink(o: LinhaDeOrigem | undefined) {
  const marcas = [o?.utm_source, o?.utm_medium, o?.utm_campaign].filter(Boolean).join(" · ");
  return marcas || (o?.ref ? "Link de indicação" : null);
}

function agrupar(contas: LinhaConta[], chave: (c: LinhaConta) => string | null): GrupoDeOrigem[] {
  const grupos = new Map<string, GrupoDeOrigem>();
  for (const c of contas) {
    const nome = chave(c);
    if (!nome) continue;
    const g = grupos.get(nome) ?? { nome, total: 0, venderam: 0, pagantes: 0 };
    g.total += 1;
    if (c.funil?.etapa === 2) g.venderam += 1;
    if (c.grupo === "pagantes") g.pagantes += 1;
    grupos.set(nome, g);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total);
}

function Fazer({ href, icone, tom, texto, valor }: { href: string; icone: ReactNode; tom: string; texto: string; valor?: string }) {
  return (
    <Link href={href} className={`flex items-center gap-3 border-t border-line px-4 py-3 transition first:border-t-0 hover:bg-fill/60 active:bg-fill ${linkPendente}`}>
      <span aria-hidden="true" className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg ${tom}`}>
        {icone}
      </span>
      <span className="min-w-0 flex-1 text-[17px] leading-snug text-ink">{texto}</span>
      {valor && <span className="shrink-0 text-[15px] tabular-nums text-ink-muted">{valor}</span>}
      <SetaLink />
    </Link>
  );
}

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // para quem não é admin (nos dois fatores) a tela nem existe
  if (!(await adminConfirmado(user))) notFound();

  const admin = createAdminClient();
  if (!admin) {
    return (
      <div>
        <PageHeader title="Administração" />
        <ErrorMessage>Defina SUPABASE_SERVICE_ROLE_KEY no servidor para ver as contas.</ErrorMessage>
      </div>
    );
  }

  const [{ linhas, erroResumo, erroFunil }, saques, { data: cancelamentos, error: erroCancelamentos }, { data: origens, error: erroOrigens }] = await Promise.all([
    carregarContas(admin),
    saquesPendentes(admin),
    admin.from("cancelamento_motivos").select("id, owner_id, motivo, comentario, ciclo, criado_em").order("criado_em", { ascending: false }).limit(20),
    admin.from("cadastro_origem").select("owner_id, utm_source, utm_medium, utm_campaign, ref, como_conheceu").order("criado_em", { ascending: false }),
  ]);

  const hoje = hojeISO();
  const criadaEm = linhas.map((l) => dataISONoFuso(new Date(l.u.created_at)));
  // contas acumuladas, um ponto a cada 5 dias nos últimos 30
  const marcos = [30, 25, 20, 15, 10, 5, 0].map((d) => somarDias(hoje, -d));
  const curva = curvaMacia(marcos.map((m) => criadaEm.filter((c) => c <= m).length));
  const novas = criadaEm.filter((c) => c > somarDias(hoje, -7)).length;

  const de = (g: LinhaConta["grupo"]) => linhas.filter((l) => l.grupo === g);
  const pagantes = de("pagantes");
  // anual entra pelo equivalente mensal (R$ 149 / 12), para o número continuar sendo "por mês"
  const receitaMensal = pagantes.reduce((s, l) => s + (l.situacao.ciclo === "anual" ? ANUAL_POR_MES : PLANOS.marcon.valor), 0);
  const partes = [
    { rotulo: "Pagantes", filtro: "pagantes", qtd: pagantes.length, classe: "parte-1" },
    { rotulo: "Cortesia", filtro: "cortesia", qtd: de("cortesia").length, classe: "parte-3" },
    { rotulo: "Teste", filtro: "teste", qtd: de("teste").length, classe: "parte-2" },
    { rotulo: "Grátis", filtro: "gratis", qtd: de("gratis").length, classe: "parte-4" },
  ];

  const vendidoNoMes = linhas.reduce((s, l) => s + Number(l.resumo?.valor_mes ?? 0), 0);
  const maisVenderam = linhas
    .map((l) => ({ id: l.u.id, titulo: l.titulo, valor: Number(l.resumo?.valor_mes ?? 0) }))
    .filter((l) => l.valor > 0)
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 4);

  // funil: produto e venda contam quem chegou pelo menos até ali; a conta admin fica fora da base
  const base = linhas.filter((l) => !l.eAdmin);
  const funil = [
    { rotulo: "Cadastro", qtd: base.length, classe: "bg-brand" },
    { rotulo: "1º produto", qtd: base.filter((l) => (l.funil?.etapa ?? 0) >= 1).length, classe: "bg-brand" },
    { rotulo: "1ª venda", qtd: base.filter((l) => l.funil?.etapa === 2).length, classe: "bg-positive" },
    { rotulo: "3 dias ativos ou mais", qtd: base.filter((l) => l.dias >= 3).length, classe: "bg-brand" },
  ];

  const origemPorConta = new Map(((origens ?? []) as LinhaDeOrigem[]).map((o) => [o.owner_id, o]));
  const porLink = agrupar(base, (c) => rotuloDoLink(origemPorConta.get(c.u.id)));
  const porResposta = agrupar(base, (c) => {
    const como = origemPorConta.get(c.u.id)?.como_conheceu;
    return como ? rotuloDeComoConheceu(como) : null;
  });

  // o que pede ação, do mais urgente ao que pode esperar
  const atrasadas = linhas.filter((l) => l.situacao.tipo === "atrasada");
  const testesAcabando = linhas
    .filter((l) => !l.eAdmin && !l.bloqueada && l.situacao.tipo === "teste" && l.situacao.diasRestantes <= 4)
    .sort((a, b) => (a.situacao.tipo === "teste" && b.situacao.tipo === "teste" ? a.situacao.diasRestantes - b.situacao.diasRestantes : 0))
    .slice(0, 3);
  const paradas = linhas.filter((l) => l.diasParada !== null).length;
  const temOQueFazer = saques.qtd > 0 || atrasadas.length > 0 || testesAcabando.length > 0 || paradas > 0;

  return (
    <div>
      <PageHeader title="Administração" />
      <AbasAdmin atual="visao" saques={saques.qtd} />

      {(erroResumo || erroFunil || saques.erro) && (
        <div className="mb-4 flex flex-col gap-2">
          {erroResumo && <ErrorMessage>Não consegui ler os números das contas. Rode a migration 0048_admin_seguro.sql.</ErrorMessage>}
          {erroFunil && <ErrorMessage>Não consegui ler o funil das contas. Rode a migration 0069_admin_funil_por_conta.sql.</ErrorMessage>}
          {saques.erro && <ErrorMessage>Não consegui ler os saques. Rode a migration 0023_indicacoes.sql.</ErrorMessage>}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 max-lg:contents lg:col-span-7 lg:self-stretch">
          <section className="cartao-vivo entra-cartao flex min-h-[340px] min-w-0 flex-1 flex-col rounded-3xl p-[18px]">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <h2 className="text-[13px] text-vivo-muted">Contas</h2>
              <span className="vivo-abas rounded-full px-3 py-1 text-[12px] font-medium text-vivo-muted">30 dias</span>
            </div>
            <div className="relative -mx-[18px] mt-4 h-[170px] lg:h-[240px]">
              <div className="vivo-grade" aria-hidden="true" />
              {curva && (
                <svg viewBox="0 0 300 140" preserveAspectRatio="none" className="vivo-curva absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="contas-sob" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" className="vivo-sob-1" />
                      <stop offset="1" className="vivo-sob-2" />
                    </linearGradient>
                  </defs>
                  <path d={`${curva.d} L${X1} 140 L${X0} 140z`} fill="url(#contas-sob)" />
                  <path d={curva.d} className="vivo-fio" />
                </svg>
              )}
              {curva && (
                <span
                  className="vivo-ponto vivo-ponto-fim"
                  style={{ left: `${(curva.ultimo.x / 3).toFixed(2)}%`, top: `${(curva.ultimo.y / 1.4).toFixed(2)}%` }}
                  aria-hidden="true"
                />
              )}
              <span className="absolute bottom-0 left-[14px] text-[11px] text-vivo-muted">{formatDataCurta(marcos[0])}</span>
              <span className="absolute bottom-0 right-[14px] text-[11px] font-semibold text-brand-text">hoje</span>
            </div>
            <div className="relative z-10 mt-auto pb-6 pt-3 text-center">
              <p className="text-[15px] text-vivo-ink">Contas cadastradas</p>
              <p className="text-[52px] font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink">{linhas.length}</p>
              <p className="mt-1 text-[13px] text-vivo-muted">{novas} nos últimos 7 dias</p>
            </div>
          </section>
        </div>

        {/* no celular o que pede ação vem primeiro */}
        <div className="flex min-w-0 flex-col gap-4 max-lg:contents lg:col-span-5">
          {temOQueFazer && (
            <Grupo titulo="Para fazer" semPadding className="max-lg:-order-1">
              {saques.qtd > 0 && (
                <Fazer
                  href="/admin/indicacoes"
                  icone={<IconWallet width={16} height={16} />}
                  tom="bg-brand-tint text-brand-text"
                  texto={saques.qtd === 1 ? "1 saque para pagar" : `${saques.qtd} saques para pagar`}
                  valor={formatBRL(saques.valor)}
                />
              )}
              {atrasadas.map((l) => (
                <Fazer
                  key={l.u.id}
                  href={`/admin/contas/${l.u.id}`}
                  icone={<IconAlert width={16} height={16} />}
                  tom="bg-warning-tint text-warning"
                  texto={`${l.titulo} atrasou o pagamento`}
                />
              ))}
              {testesAcabando.map((l) => (
                <Fazer
                  key={l.u.id}
                  href={`/admin/contas/${l.u.id}`}
                  icone={<IconDocumento width={16} height={16} />}
                  tom="bg-info-tint text-info"
                  texto={`Teste de ${l.titulo} acaba`}
                  valor={l.situacao.diasRestantes === 1 ? "hoje" : `em ${l.situacao.diasRestantes} dias`}
                />
              ))}
              {paradas > 0 && (
                <Fazer
                  href="/admin/contas?filtro=paradas"
                  icone={<IconMegaphone width={16} height={16} />}
                  tom="bg-fill text-ink-2"
                  texto={`${paradas === 1 ? "1 conta parada" : `${paradas} contas paradas`} há ${DIAS_PARADA} dias ou mais`}
                />
              )}
            </Grupo>
          )}

          <Card title="Assinaturas">
            <p className="flex items-baseline gap-2">
              <span className="text-[34px] font-bold tracking-tight tabular-nums text-positive">{formatBRL(receitaMensal)}</span>
              <span className="text-[13px] text-ink-muted">por mês</span>
            </p>
            <div className="mt-3 flex h-2.5 gap-[3px]" aria-hidden="true">
              {partes
                .filter((p) => p.qtd > 0)
                .map((p) => (
                  <i key={p.filtro} className={`vivo-barra-h block rounded-full ${p.classe}`} style={{ flex: p.qtd }} />
                ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
              {partes.map((p) => (
                <li key={p.filtro}>
                  <Link href={`/admin/contas?filtro=${p.filtro}`} className="flex items-center gap-2 py-0.5">
                    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${p.classe}`} />
                    <span className="flex-1 text-ink">{p.rotulo}</span>
                    <span className="tabular-nums text-ink-muted">{p.qtd}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {!erroFunil && (
          <Card title="Funil" className="lg:col-span-6 lg:self-stretch">
            <ul className="flex flex-col gap-3">
              {funil.map((f) => {
                const fracao = base.length ? f.qtd / base.length : 0;
                return <LinhaBarra key={f.rotulo} rotulo={f.rotulo} valor={`${f.qtd} · ${Math.round(fracao * 100)}%`} fracao={fracao} classe={f.classe} />;
              })}
            </ul>
          </Card>
        )}

        {erroOrigens ? (
          <div className="lg:col-span-6">
            <ErrorMessage>Não consegui ler a origem dos cadastros. Rode a migration 0072_origem_do_cadastro.sql.</ErrorMessage>
          </div>
        ) : (
          (porLink.length > 0 || porResposta.length > 0) && (
            <OrigemDosCadastros link={porLink} resposta={porResposta} semFunil={!!erroFunil} className="lg:col-span-6 lg:self-stretch" />
          )
        )}

        <Card title="Vendido pelas contas" action={<Pilula>Este mês</Pilula>} className="lg:col-span-6">
          <p className="text-[34px] font-bold tracking-tight tabular-nums text-ink">{formatBRL(vendidoNoMes)}</p>
          {maisVenderam.length > 0 && (
            <ul className="mt-3 flex flex-col gap-3">
              {maisVenderam.map((l, i) => (
                <LinhaBarra key={l.id} rotulo={l.titulo} valor={formatBRL(l.valor)} fracao={l.valor / maisVenderam[0].valor} classe={i === 0 ? "bg-brand" : "bg-line-strong"} />
              ))}
            </ul>
          )}
        </Card>

        <MotivosDeCancelamento
          className="min-w-0 lg:col-span-6"
          falhou={!!erroCancelamentos}
          respostas={(cancelamentos ?? []).map((c) => ({ ...c, conta: linhas.find((l) => l.u.id === c.owner_id)?.titulo ?? "Conta removida" }))}
        />
      </div>
    </div>
  );
}
