import { SetaLink, linkPendente } from "@/components/seta-link";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ParcelaComVenda, ProdutoComEstoque, Venda } from "@/types/domain";
import { formatBRL, formatDataCurta, hojeISO, intervaloDoMes, mesAtual, nomeDoMes, somarDias } from "@/lib/format";
import { situacaoEstoque } from "@/lib/estoque";
import { EmptyState, btnPrimary } from "@/components/ui";
import { Grupo } from "@/components/ajustes";
import { CartaoLucro, CartaoVendas, PainelVendas, PeriodoProvider, VendasPorDia, type DadosPeriodo, type DadosPorPeriodo, type DiaVenda, type Periodo, type PontoSerie, type VendaResumo } from "./painel-periodo";
import { AvisoNotificacoes } from "./aviso-notificacoes";
import { LinkPassoLucro } from "./passo-lucro";
import { IconAlert, IconBox, IconCheck, IconPlus, IconReceipt, IconSearch, IconWallet } from "@/components/icons";

export const metadata: Metadata = { title: "Início" };

const FUSO = "America/Sao_Paulo";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaCurto = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;
const diaDaSemana = (iso: string) => SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];

function horaNoFuso(d: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hour12: false }).format(d)) % 24;
}

// dias de A até B (inclusive), em yyyy-mm-dd
function diasEntre(a: string, b: string) {
  const lista: string[] = [];
  for (let d = a; d <= b; d = somarDias(d, 1)) lista.push(d);
  return lista;
}

function resumoItens(itens: { produto_nome: string; quantidade: number }[] | null) {
  if (!itens?.length) return "";
  const [primeiro, ...resto] = itens;
  const base = primeiro.quantidade > 1 ? `${primeiro.quantidade} × ${primeiro.produto_nome}` : primeiro.produto_nome;
  return resto.length ? `${base} +${resto.length}` : base;
}

function saudacao() {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hour12: false }).format(new Date()));
  if (hora < 5) return "Boa madrugada";
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function dataPorExtenso() {
  const t = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function horaDaVenda(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function LinhaAtencao({
  href, tom, icone, texto, valor,
}: { href: string; tom: string; icone: ReactNode; texto: string; valor?: string }) {
  return (
    <Link href={href} className={`flex items-center gap-3 border-t border-line px-4 py-3 text-[15px] text-ink transition first:border-t-0 hover:bg-fill/60 active:bg-fill ${linkPendente}`}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] ${tom}`}>{icone}</span>
      <span className="flex-1">{texto}</span>
      {valor ? <span className="font-semibold tabular-nums">{valor}</span> : <SetaLink className="text-ink-muted" />}
    </Link>
  );
}

type Passo = { href: string; texto: string; feito: boolean; marcaLucro?: boolean };

function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const feitos = passos.filter((p) => p.feito).length;
  return (
    <Grupo titulo={`Primeiros passos · ${feitos} de ${passos.length}`} semPadding>
      {passos.map((p) => (
        <LinkPassoLucro
          key={p.texto}
          href={p.href}
          marcar={!!p.marcaLucro}
          className={`flex min-h-11 items-center gap-3 border-t border-line px-4 py-3 text-[17px] first:border-t-0 hover:bg-fill/60 active:bg-fill ${linkPendente}`}
        >
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${p.feito ? "bg-tile-positive text-on-tile-positive" : "border border-line-strong"}`}
          >
            {p.feito && <IconCheck width={14} height={14} strokeWidth={2.6} />}
          </span>
          <span className={`flex-1 ${p.feito ? "text-ink-muted line-through" : "text-ink"}`}>{p.texto}</span>
          {p.feito && <span className="sr-only">(feito)</span>}
          <SetaLink />
        </LinkPassoLucro>
      ))}
    </Grupo>
  );
}

// calendário para as contas a pagar (o recibo já é das parcelas a receber)
function IconCalendarioPagar({ size = 17 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

const LINHA = "flex items-center gap-3 px-4 py-3 text-[17px] text-ink";

function LinhaResumo({
  href, icone, tom, rotulo, valor, badge,
}: { href: string; icone: ReactNode; tom: string; rotulo: string; valor?: string; badge?: number }) {
  return (
    <Link href={href} className={`${LINHA} border-t border-line first:border-t-0 transition hover:bg-fill/60 active:bg-fill ${linkPendente}`}>
      <span className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg ${tom}`}>{icone}</span>
      <span className="flex-1">{rotulo}</span>
      {badge ? (
        <span className="rounded-full bg-tile-danger px-2 text-[13px] font-semibold text-on-tile-danger">{badge}</span>
      ) : (
        valor && <span className="text-ink-muted tabular-nums">{valor}</span>
      )}
      <SetaLink />
    </Link>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  // o período vem da URL (?periodo=), senão da última escolha (cookie); na primeira vez, o mês
  const periodoParam = Array.isArray(sp.periodo) ? sp.periodo[0] : sp.periodo;
  const cookieStore = await cookies();
  const lembrado = cookieStore.get("marcon-periodo")?.value;
  const escolhido = periodoParam ?? lembrado;
  const periodo: Periodo = escolhido === "hoje" || escolhido === "semana" ? escolhido : "mes";
  const supabase = await createClient();
  const mes = mesAtual();
  const hoje = hojeISO();
  const { inicio } = intervaloDoMes(mes);
  const inicioSemana = somarDias(hoje, -6);
  // 14 dias para o gráfico de vendas por dia
  const inicio14 = somarDias(hoje, -13);
  const desde = inicio14 < inicio ? inicio14 : inicio;

  const [
    {
      data: { user },
    },
    { data: produtosData },
    { data: vendasData },
    { data: parcelasData },
    { data: caixaData },
    { data: saldoData },
    { data: ultimaVendaData, count: totalVendas },
    { data: pagarData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("produtos_com_estoque").select("*").neq("status", "inativo"),
    supabase
      .from("vendas")
      .select("*, venda_itens(produto_nome, quantidade)")
      .gte("data", desde)
      .neq("status", "cancelada")
      .order("data", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("parcelas_com_status")
      .select("*, vendas(cliente_nome, cliente_id)")
      .neq("status", "pago")
      .order("vencimento"),
    supabase.from("lancamentos_caixa").select("tipo, valor, data").gte("data", hoje).eq("afeta_caixa", true),
    // saldo somado no banco: somar no app cortava em 1000 lançamentos
    supabase.rpc("saldo_caixa", { p_ate: hoje }),
    // conta as vendas e traz a última (o passo "Ver o lucro da venda" abre ela)
    supabase.from("vendas").select("id, created_at", { count: "exact" }).neq("status", "cancelada").order("created_at", { ascending: false }).limit(1),
    // contas a pagar em aberto até daqui a 7 dias (as atrasadas entram: também pedem atenção)
    supabase.from("contas_a_pagar").select("valor").eq("status", "aberta").lte("vencimento", somarDias(hoje, 7)),
  ]);

  const produtos = (produtosData ?? []) as ProdutoComEstoque[];
  type VendaComItens = Venda & { venda_itens: { produto_nome: string; quantidade: number }[] | null };
  const todasVendas = (vendasData ?? []) as VendaComItens[];
  const parcelas = (parcelasData ?? []) as ParcelaComVenda[];

  const resumoDe = (v: VendaComItens): VendaResumo => ({
    id: v.id,
    cliente: v.cliente_nome,
    pagamento: v.tipo_pagamento === "a_prazo" ? "A prazo" : v.forma_pagamento ?? "À vista",
    aPrazo: v.tipo_pagamento === "a_prazo",
    hora: horaDaVenda(v.created_at),
    dataCurta: formatDataCurta(v.data),
    total: Number(v.valor_total),
    lucro: Number(v.valor_total) - Number(v.custo_total),
    itens: resumoItens(v.venda_itens),
  });

  const meta = user?.user_metadata ?? {};

  const somaDoDia = (dia: string) => todasVendas.filter((v) => v.data === dia).reduce((s, v) => s + Number(v.valor_total), 0);

  // pontos do cartão de vendas: horas de hoje, os 7 dias ou os dias do mês até hoje
  const serieDe = (qual: Periodo): PontoSerie[] => {
    if (qual === "hoje") {
      const deHoje = todasVendas.filter((v) => v.data === hoje);
      const agora = horaNoFuso(new Date());
      const primeira = Math.min(8, agora, ...deHoje.map((v) => horaNoFuso(new Date(v.created_at))));
      const ultima = Math.max(agora, primeira + 1);
      return Array.from({ length: ultima - primeira + 1 }, (_, i) => {
        const h = primeira + i;
        const valor = deHoje.filter((v) => horaNoFuso(new Date(v.created_at)) === h).reduce((s, v) => s + Number(v.valor_total), 0);
        return { rotulo: `${h}h`, valor };
      });
    }
    const dias = diasEntre(qual === "semana" ? inicioSemana : inicio, hoje);
    const pontos = dias.map((d) => ({ rotulo: qual === "semana" ? diaDaSemana(d) : diaCurto(d), valor: somaDoDia(d) }));
    // no dia 1 o mês tem um ponto só: a curva começa do zero (a véspera é de outro mês e não conta)
    return pontos.length > 1 ? pontos : [{ rotulo: "início", valor: 0 }, ...pontos];
  };

  const dadosDe = (qual: Periodo): DadosPeriodo => {
    const limite = qual === "hoje" ? hoje : qual === "semana" ? inicioSemana : inicio;
    const lista = todasVendas.filter((v) => (qual === "hoje" ? v.data === hoje : v.data >= limite));
    const faturamento = lista.reduce((s, v) => s + Number(v.valor_total), 0);
    return {
      faturamento,
      lucro: lista.reduce((s, v) => s + Number(v.valor_total) - Number(v.custo_total), 0),
      serie: serieDe(qual),
      qtd: lista.length,
      ticketMedio: lista.length ? faturamento / lista.length : null,
      vendas: lista.slice(0, 10).map(resumoDe),
    };
  };
  const dadosPorPeriodo: DadosPorPeriodo = { hoje: dadosDe("hoje"), semana: dadosDe("semana"), mes: dadosDe("mes") };
  const ultimos14: DiaVenda[] = diasEntre(inicio14, hoje).map((d) => ({ data: d, dia: String(Number(d.slice(8, 10))), valor: somaDoDia(d) }));
  const nomeMes = nomeDoMes(mes).split(" ")[0].toLowerCase();

  // saldo em caixa = saldo acumulado até hoje (não só o movimento do dia)
  const movimentoHoje = (caixaData ?? [])
    .filter((l) => l.data === hoje)
    .reduce((s, l) => s + (l.tipo === "entrada" ? Number(l.valor) : -Number(l.valor)), 0);
  const caixaHoje = Number(saldoData ?? 0);
  const textoMovimentoHoje = `${movimentoHoje >= 0 ? "+" : "−"} ${formatBRL(Math.abs(movimentoHoje))} hoje`;

  const totalAReceber = parcelas.reduce((s, p) => s + Number(p.valor), 0);
  const atrasadas = parcelas.filter((p) => p.status_efetivo === "atrasado");
  const valorAtrasado = atrasadas.reduce((s, p) => s + Number(p.valor), 0);
  const fimSemana = somarDias(hoje, 6);
  const vencemNaSemana = parcelas.filter((p) => p.status_efetivo !== "atrasado" && p.vencimento >= hoje && p.vencimento <= fimSemana);
  const valorVencemNaSemana = vencemNaSemana.reduce((s, p) => s + Number(p.valor), 0);
  const alertasEstoque = produtos.filter((p) => situacaoEstoque(p) !== "ok");
  const aPagar = pagarData ?? [];
  const valorAPagar = aPagar.reduce((s, c) => s + Number(c.valor), 0);
  const textoAPagar = aPagar.length
    ? `${aPagar.length} ${aPagar.length === 1 ? "conta" : "contas"} a pagar em 7 dias`
    : "Nada a pagar em 7 dias";

  const primeiroNome = (
    (meta.nome as string | undefined) ?? (meta.full_name as string | undefined) ?? ""
  ).split(" ")[0];

  // checklist da conta nova; some sozinho quando os três passos estão feitos. O 3º mostra valor
  // logo depois da primeira venda: abrir a venda e ver o lucro (fica feito ao abrir pelo checklist).
  const ultimaVenda = ultimaVendaData?.[0] as { id: string; created_at: string } | undefined;
  const ultimaVendaId = ultimaVenda?.id;
  const temVenda = (totalVendas ?? 0) > 0;
  // conta antiga não volta a ver o checklist: mais de uma venda, ou a única com mais de 7 dias, vale como visto
  const vendaAntiga = !!ultimaVenda && ultimaVenda.created_at.slice(0, 10) < somarDias(hoje, -7);
  const viuLucro = cookieStore.get("marcon-viu-lucro")?.value === "1" || (totalVendas ?? 0) > 1 || vendaAntiga;
  const passos: Passo[] = [
    { href: "/produtos/novo", texto: "Cadastrar um produto", feito: produtos.length > 0 },
    { href: "/vendas/novo", texto: "Registrar uma venda", feito: temVenda },
    ultimaVendaId
      ? { href: `/vendas/${ultimaVendaId}`, texto: "Ver o lucro da venda", feito: viuLucro, marcaLucro: true }
      : { href: "/vendas/novo", texto: "Ver o lucro da venda", feito: false },
  ];
  // sem venda ainda, o Início mostra um próximo passo só, em vez do painel zerado
  const proximo = !temVenda ? (produtos.length === 0 ? "produto" : "venda") : null;
  // sem venda mas com caixa, contas ou estoque acabando, o painel continua (o passo vem acima dele)
  const temOutrosDados = aPagar.length > 0 || parcelas.length > 0 || caixaHoje !== 0 || alertasEstoque.length > 0;
  const passoVenda = (
    <EmptyState
      title="Registre sua primeira venda"
      description="Estoque, lucro e caixa se atualizam sozinhos."
      action={
        <Link href="/vendas/novo" className={btnPrimary}>
          <IconPlus width={14} height={14} strokeWidth={2.6} /> Registrar venda
        </Link>
      }
    />
  );
  const primeirosPassos = passos.some((p) => !p.feito);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="text-[15px] font-semibold uppercase tracking-wide text-ink-muted">{dataPorExtenso()}</p>
          <h1 className="text-[34px] font-bold leading-[1.15] tracking-tight text-ink">
            {primeiroNome ? `${saudacao()}, ${primeiroNome}` : "Início"}
          </h1>
        </div>
        <div className="hidden items-center gap-3 lg:flex">
          <form action="/produtos" className="flex w-44 items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-ink-muted">
            <IconSearch width={14} height={14} strokeWidth={2.2} />
            <input
              name="q"
              type="search"
              placeholder="Buscar produto"
              aria-label="Buscar produto"
              className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-muted"
            />
          </form>
          {/* um botão principal por tela: sem venda, quem chama é o próximo passo lá embaixo */}
          {!proximo && (
            <Link href="/vendas/novo" className={btnPrimary}>
              <IconPlus width={14} height={14} strokeWidth={2.6} /> Nova venda
            </Link>
          )}
        </div>
      </div>

      {/* o pedido de avisos só vem depois da primeira venda, quando o app já mostrou valor */}
      {temVenda && <AvisoNotificacoes />}

      {primeirosPassos && <PrimeirosPassos passos={passos} />}

      {proximo === "produto" ? (
        <EmptyState
          title="Cadastre seu primeiro produto"
          description="Com custo e preço, cada venda já mostra quanto você lucrou."
          action={
            <Link href="/produtos/novo" className={btnPrimary}>
              <IconPlus width={14} height={14} strokeWidth={2.6} /> Cadastrar produto
            </Link>
          }
        />
      ) : proximo === "venda" && !temOutrosDados ? (
        passoVenda
      ) : (
        <>
        {proximo === "venda" && passoVenda}
        <PeriodoProvider inicial={periodo} dados={dadosPorPeriodo}>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <CartaoVendas nomeMes={nomeMes} />
            <VendasPorDia dias={ultimos14} />
            <CartaoLucro />
          </div>

          <div className="grid grid-cols-1 gap-7 lg:grid-cols-3">

            <Grupo titulo="Resumo" className="lg:hidden" semPadding>
              <LinhaResumo
                href="/contas-a-receber"
                icone={<IconReceipt width={17} height={17} />}
                tom="bg-tile-warning text-on-tile-warning"
                rotulo="A receber"
                valor={formatBRL(totalAReceber)}
              />
              <LinhaResumo
                href="/contas-a-receber?status=atrasadas"
                icone={<IconAlert width={17} height={17} />}
                tom="bg-tile-danger text-on-tile-danger"
                rotulo="Atrasado"
                badge={atrasadas.length}
                valor={atrasadas.length ? undefined : "Nada"}
              />
              <LinhaResumo
                href="/produtos?filtro=baixo"
                icone={<IconBox width={17} height={17} />}
                tom="bg-brand text-on-brand"
                rotulo="Repor estoque"
                valor={alertasEstoque.length ? `${alertasEstoque.length} ${alertasEstoque.length === 1 ? "item" : "itens"}` : "Tudo ok"}
              />
              <LinhaResumo
                href="/contas-a-pagar"
                icone={<IconCalendarioPagar />}
                tom="bg-tile-warning text-on-tile-warning"
                rotulo="A pagar em 7 dias"
                valor={aPagar.length ? formatBRL(valorAPagar) : "Nada"}
              />
              <LinhaResumo
                href="/fluxo-de-caixa"
                icone={<IconWallet width={17} height={17} />}
                tom="bg-tile-positive text-on-tile-positive"
                rotulo="Saldo em caixa"
                valor={formatBRL(caixaHoje)}
              />
            </Grupo>

            <Grupo
              titulo="Precisa de atenção"
              className="hidden lg:block"
              semPadding
              rodape={
                <>
                  Saldo em caixa: <strong className="font-semibold text-ink">{formatBRL(caixaHoje)}</strong> ({textoMovimentoHoje})
                </>
              }
            >
              <LinhaAtencao
                href="/contas-a-receber?status=atrasadas"
                tom="bg-tile-danger text-on-tile-danger"
                icone={<IconAlert width={15} height={15} />}
                texto={atrasadas.length ? `${atrasadas.length} ${atrasadas.length === 1 ? "parcela atrasada" : "parcelas atrasadas"}` : "Nada atrasado"}
                valor={atrasadas.length ? formatBRL(valorAtrasado) : undefined}
              />
              <LinhaAtencao
                href="/produtos?filtro=baixo"
                tom="bg-brand text-on-brand"
                icone={<IconBox width={15} height={15} />}
                texto={alertasEstoque.length ? `${alertasEstoque.length} ${alertasEstoque.length === 1 ? "produto acabando" : "produtos acabando"}` : "Estoque abastecido"}
              />
              <LinhaAtencao
                href="/contas-a-receber"
                tom="bg-tile-warning text-on-tile-warning"
                icone={<IconReceipt width={15} height={15} />}
                texto={vencemNaSemana.length ? `${vencemNaSemana.length} ${vencemNaSemana.length === 1 ? "vence" : "vencem"} esta semana` : "Nada vence esta semana"}
                valor={vencemNaSemana.length ? formatBRL(valorVencemNaSemana) : undefined}
              />
              <LinhaAtencao
                href="/contas-a-pagar"
                tom="bg-tile-warning text-on-tile-warning"
                icone={<IconCalendarioPagar size={15} />}
                texto={textoAPagar}
                valor={aPagar.length ? formatBRL(valorAPagar) : undefined}
              />
            </Grupo>
            <div className="min-w-0 lg:col-span-2">
              <PainelVendas />
            </div>
          </div>
        </PeriodoProvider>
        </>
      )}
    </div>
  );
}
