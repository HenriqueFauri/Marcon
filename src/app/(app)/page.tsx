import { SetaLink, linkPendente } from "@/components/seta-link";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { ParcelaComVenda, ProdutoComEstoque, Venda } from "@/types/domain";
import { formatBRL, formatDataCurta, hojeISO, intervaloDoMes, mesAtual, nomeDoMes, somarDias } from "@/lib/format";
import { situacaoEstoque } from "@/lib/estoque";
import { capasDosProdutos } from "@/lib/capas-produto";
import { EmptyState, btnPrimary } from "@/components/ui";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { comparacaoComMesAnterior, sobrouDoMes } from "@/lib/fechamento";
import { CartaoLucro, CartaoVendas, PeriodoProvider, type DadosPeriodo, type DadosPorPeriodo, type Periodo, type PontoSerie } from "./painel-periodo";
import { CartaoAtencao, UltimasVendas, type ItemAtencao, type VendaRecente } from "./inicio-blocos";
import { AvisoNotificacoes } from "./aviso-notificacoes";
import { LinkPassoLucro } from "./passo-lucro";
import { IconCheck, IconPlus } from "@/components/icons";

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

function saudacao() {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hour12: false }).format(new Date()));
  if (hora < 5) return "Boa madrugada";
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function dataPorExtenso() {
  const t = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  // sem hífen no texto visível: "sexta-feira" vira "Sexta"
  const curto = t.replace("-feira", "");
  return curto.charAt(0).toUpperCase() + curto.slice(1);
}

function horaDaVenda(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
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
  const desde = inicioSemana < inicio ? inicioSemana : inicio;

  const [
    {
      data: { user },
    },
    { data: produtosData },
    { data: vendasData },
    { data: parcelasData },
    { data: saldoData },
    { data: ultimaVendaData, count: totalVendas },
    { data: pagarData },
    { data: recentesData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("produtos_com_estoque").select("*").neq("status", "inativo"),
    supabase
      .from("vendas")
      .select("*, venda_itens(produto_id, produto_nome, quantidade)")
      .gte("data", desde)
      .neq("status", "cancelada")
      .order("data", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("parcelas_com_status")
      .select("*, vendas(cliente_nome, cliente_id)")
      .neq("status", "pago")
      .order("vencimento"),
    // saldo somado no banco: somar no app cortava em 1000 lançamentos
    supabase.rpc("saldo_caixa", { p_ate: hoje }),
    // conta as vendas e traz a última (o passo "Ver o lucro da venda" abre ela)
    supabase.from("vendas").select("id, created_at", { count: "exact" }).neq("status", "cancelada").order("created_at", { ascending: false }).limit(1),
    // contas a pagar em aberto até daqui a 7 dias (as atrasadas entram: também pedem atenção)
    supabase.from("contas_a_pagar").select("valor").eq("status", "aberta").lte("vencimento", somarDias(hoje, 7)),
    // últimas vendas do cartão, sem limite de data
    supabase
      .from("vendas")
      .select("id, data, created_at, cliente_nome, valor_total, venda_itens(produto_id, produto_nome, quantidade)")
      .neq("status", "cancelada")
      .order("data", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(4),
  ]);

  const produtos = (produtosData ?? []) as ProdutoComEstoque[];
  type VendaComItens = Venda & { venda_itens: { produto_id: string | null; produto_nome: string; quantidade: number }[] | null };
  const todasVendas = (vendasData ?? []) as VendaComItens[];
  const parcelas = (parcelasData ?? []) as ParcelaComVenda[];

  const meta = user?.user_metadata ?? {};

  const somaDoDia = (dia: string) => todasVendas.filter((v) => v.data === dia).reduce((s, v) => s + Number(v.valor_total), 0);

  // pontos do cartão de vendas: horas de hoje, os 7 dias ou os dias do mês até hoje
  const serieDe = (qual: Periodo): PontoSerie[] => {
    if (qual === "hoje") {
      const deHoje = todasVendas.filter((v) => v.data === hoje);
      const agora = horaNoFuso(new Date());
      const primeira = Math.min(8, Math.max(agora - 1, 0), ...deHoje.map((v) => horaNoFuso(new Date(v.created_at))));
      const ultima = agora;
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
    };
  };
  const dadosPorPeriodo: DadosPorPeriodo = { hoje: dadosDe("hoje"), semana: dadosDe("semana"), mes: dadosDe("mes") };
  const nomeMes = nomeDoMes(mes).split(" ")[0].toLowerCase();

  const caixaHoje = Number(saldoData ?? 0);

  const atrasadas = parcelas.filter((p) => p.status_efetivo === "atrasado");
  const valorAtrasado = atrasadas.reduce((s, p) => s + Number(p.valor), 0);
  const fimSemana = somarDias(hoje, 6);
  const vencemNaSemana = parcelas.filter((p) => p.status_efetivo !== "atrasado" && p.vencimento >= hoje && p.vencimento <= fimSemana);
  const valorVencemNaSemana = vencemNaSemana.reduce((s, p) => s + Number(p.valor), 0);
  const alertasEstoque = produtos.filter((p) => situacaoEstoque(p) !== "ok");
  const aPagar = pagarData ?? [];
  const valorAPagar = aPagar.reduce((s, c) => s + Number(c.valor), 0);

  const atencao: ItemAtencao[] = [
    { href: "/produtos?filtro=baixo", contagem: alertasEstoque.length, texto: alertasEstoque.length === 1 ? "produto acabando" : "produtos acabando", emDia: "Estoque abastecido" },
    { href: "/contas-a-receber?status=atrasadas", contagem: atrasadas.length, texto: atrasadas.length === 1 ? "parcela atrasada" : "parcelas atrasadas", emDia: "Nada atrasado", valor: valorAtrasado },
    { href: "/contas-a-receber", contagem: vencemNaSemana.length, texto: vencemNaSemana.length === 1 ? "vence esta semana" : "vencem esta semana", emDia: "Nada vence esta semana", valor: valorVencemNaSemana },
    { href: "/contas-a-pagar", contagem: aPagar.length, texto: aPagar.length === 1 ? "conta a pagar em 7 dias" : "contas a pagar em 7 dias", emDia: "Nada a pagar em 7 dias", valor: valorAPagar },
  ];

  // últimas vendas com a foto do primeiro produto (uma assinatura para as quatro)
  const recentes = (recentesData ?? []) as Pick<VendaComItens, "id" | "data" | "created_at" | "cliente_nome" | "valor_total" | "venda_itens">[];
  const fotos = await capasDosProdutos(
    supabase,
    recentes.map((v) => v.venda_itens?.[0]?.produto_id).filter((id): id is string => !!id),
  );
  const ontem = somarDias(hoje, -1);
  const ultimas: VendaRecente[] = recentes.map((v) => {
    const itens = v.venda_itens ?? [];
    const primeiro = itens[0];
    const quando = v.data === hoje ? `hoje, ${horaDaVenda(v.created_at)}` : v.data === ontem ? "ontem" : formatDataCurta(v.data);
    return {
      id: v.id,
      titulo: primeiro ? (itens.length > 1 ? `${primeiro.produto_nome} e mais ${itens.length - 1}` : primeiro.produto_nome) : "Venda",
      detalhe: `${v.cliente_nome ?? "Venda avulsa"}, ${quando}`,
      total: Number(v.valor_total),
      foto: (primeiro?.produto_id && fotos.get(primeiro.produto_id)) || null,
    };
  });

  // resumo do mês que abre os Relatórios; se a conta falhar, o Início segue sem ele
  let resumoDoMes: { sobrou: number; comparacao?: string } | null = null;
  try {
    const { sobrou, temMovimento } = await sobrouDoMes(supabase, mes);
    if (temMovimento) resumoDoMes = { sobrou, comparacao: await comparacaoComMesAnterior(supabase, mes, sobrou) };
  } catch (e) {
    console.error("Início: resumo do mês", e);
  }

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
    <div className="entra-cartao [animation-delay:0.1s]">
    <EmptyState
      title="Registre sua primeira venda"
      description="Estoque, lucro e caixa se atualizam sozinhos."
      action={
        <Link href="/vendas/novo" className={btnPrimary}>
          <IconPlus width={14} height={14} strokeWidth={2.6} /> Registrar venda
        </Link>
      }
    />
    </div>
  );
  const primeirosPassos = passos.some((p) => !p.feito);

  return (
    <div className="flex flex-col gap-7">
      <div className="entra-cartao flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="text-[15px] font-semibold uppercase tracking-wide text-ink-muted">{dataPorExtenso()}</p>
          <h1 className="text-[34px] font-bold leading-[1.15] tracking-tight text-ink">
            {primeiroNome ? `${saudacao()}, ${primeiroNome}` : "Início"}
          </h1>
        </div>
        <div className="hidden lg:block">
          {/* um botão principal por tela: sem venda, quem chama é o próximo passo lá embaixo */}
          {!proximo && (
            <Link href="/vendas/novo" className={btnPrimary}>
              <IconPlus width={14} height={14} strokeWidth={2.6} /> Nova venda
            </Link>
          )}
        </div>
      </div>

      {/* o pedido de avisos só vem depois da primeira venda, quando o app já mostrou valor */}
      {temVenda && (
        <div className="entra-cartao [animation-delay:0.03s] empty:hidden">
          <AvisoNotificacoes />
        </div>
      )}

      {primeirosPassos && (
        <div className="entra-cartao [animation-delay:0.06s]">
          <PrimeirosPassos passos={passos} />
        </div>
      )}

      {proximo === "produto" ? (
        <div className="entra-cartao [animation-delay:0.1s]">
        <EmptyState
          title="Cadastre seu primeiro produto"
          description="Com custo e preço, cada venda já mostra quanto você lucrou."
          action={
            <Link href="/produtos/novo" className={btnPrimary}>
              <IconPlus width={14} height={14} strokeWidth={2.6} /> Cadastrar produto
            </Link>
          }
        />
        </div>
      ) : proximo === "venda" && !temOutrosDados ? (
        passoVenda
      ) : (
        <>
        {proximo === "venda" && passoVenda}
        {resumoDoMes && (
          <div className="entra-cartao [animation-delay:0.08s]">
            <Grupo semPadding>
              <LinhaLink
                href="/relatorios"
                rotulo={
                  <>
                    <span className="block truncate">
                      {resumoDoMes.sobrou >= 0 ? "Sobrou" : "Faltou"} em {nomeMes}
                    </span>
                    {resumoDoMes.comparacao && <span className="block whitespace-normal text-[13px] text-ink-muted">{resumoDoMes.comparacao}</span>}
                  </>
                }
                detalhe={formatBRL(Math.abs(resumoDoMes.sobrou))}
              />
            </Grupo>
          </div>
        )}
        <PeriodoProvider inicial={periodo} dados={dadosPorPeriodo}>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <CartaoVendas nomeMes={nomeMes} />
            <CartaoLucro />
            <CartaoAtencao itens={atencao} atraso={0.9} />
            <UltimasVendas vendas={ultimas} atraso={1.15} />
          </div>

        </PeriodoProvider>
        </>
      )}
    </div>
  );
}
