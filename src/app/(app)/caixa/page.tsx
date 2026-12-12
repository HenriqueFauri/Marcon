import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatData, hojeISO, intervaloDoMes, mesAtual } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { paginar, totaisDeVendas, vendasConcluidas } from "@/lib/relatorios";
import type { LancamentoCaixa, ParcelaComVenda } from "@/types/domain";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { Badge, ErrorMessage, StatCard } from "@/components/ui";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";
import { CaixaTopo } from "./topo";

export const metadata: Metadata = { title: "Caixa" };

const LINHAS = 3;

const parcelasTexto = (n: number) => `${n} ${n === 1 ? "parcela" : "parcelas"}`;
const contasTexto = (n: number) => `${n} ${n === 1 ? "conta" : "contas"}`;

interface ContaAberta {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string;
  fornecedores: { nome: string } | null;
}

// linha de lista da Hoje: nome, detalhe cinza, valor à direita e a seta
function Linha({ href, nome, detalhe, valor, selo }: { href: string; nome: string; detalhe: string; valor: ReactNode; selo?: ReactNode }) {
  return (
    <li>
      <Link href={href} className={`flex items-center gap-3 px-4 py-3 transition hover:bg-fill/60 active:bg-fill ${linkPendente}`}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[17px] text-ink">{nome}</span>
            {selo}
          </span>
          <span className="block truncate text-[13px] text-ink-muted">{detalhe}</span>
        </span>
        <span className="shrink-0 text-[17px] tabular-nums text-ink">{valor}</span>
        <SetaLink />
      </Link>
    </li>
  );
}

export default async function CaixaHojePage() {
  const supabase = await createClient();
  const hoje = hojeISO();
  const mes = mesAtual();
  const { inicio, fimExclusivo } = intervaloDoMes(mes);

  let dados;
  try {
    const [saldo, resumo, vendas, parcelas, contas, recentes, hojeLanc] = await Promise.all([
      // saldo e entradas somados no banco (o PostgREST corta em 1000 linhas)
      supabase.rpc("saldo_caixa", { p_ate: hoje }),
      supabase.rpc("resumo_caixa", { p_inicio: inicio, p_fim_exclusivo: fimExclusivo }),
      vendasConcluidas(supabase, inicio, fimExclusivo),
      paginar<ParcelaComVenda>((de, ate) =>
        supabase
          .from("parcelas_com_status")
          .select("*, vendas(cliente_nome, cliente_id)")
          .neq("status", "pago")
          .order("vencimento")
          .order("id")
          .range(de, ate),
      ),
      supabase
        .from("contas_a_pagar")
        .select("id, descricao, valor, vencimento, fornecedores(nome)")
        .eq("status", "aberta")
        .order("vencimento")
        .limit(1000),
      supabase.from("lancamentos_caixa").select("*").lte("data", hoje).order("data", { ascending: false }).order("created_at", { ascending: false }).limit(30),
      supabase.from("lancamentos_caixa").select("tipo, valor").eq("data", hoje).eq("afeta_caixa", true),
    ]);
    const erro = saldo.error ?? resumo.error ?? contas.error ?? recentes.error ?? hojeLanc.error;
    if (erro) throw erro;
    dados = { saldo, resumo, vendas, parcelas, contas, recentes, hojeLanc };
  } catch (e) {
    return (
      <div>
        <CaixaTopo aba="hoje" />
        <ErrorMessage>Não foi possível carregar o caixa: {mensagemDeErro(e)}</ErrorMessage>
      </div>
    );
  }

  const saldo = Number(dados.saldo.data ?? 0);
  const entrouNoMes = Number((dados.resumo.data as { entradas: number }).entradas ?? 0);
  const lucro = totaisDeVendas(dados.vendas).lucro;
  const movimentoHoje = (dados.hojeLanc.data ?? []).reduce((s, l) => s + (l.tipo === "entrada" ? Number(l.valor) : -Number(l.valor)), 0);

  const parcelas = dados.parcelas;
  const atrasadas = parcelas.filter((p) => p.status_efetivo === "atrasado");
  const totalAReceber = parcelas.reduce((s, p) => s + Number(p.valor), 0);

  const contas = (dados.contas.data ?? []) as unknown as ContaAberta[];
  const totalAPagar = contas.reduce((s, c) => s + Number(c.valor), 0);

  const recentes = (dados.recentes.data ?? []) as LancamentoCaixa[];
  const categorias = Array.from(new Set(recentes.map((l) => l.categoria)));

  return (
    <div>
      <CaixaTopo aba="hoje" action={<LancamentoForm hoje={hoje} categorias={categorias} />} />

      <div className="flex flex-col gap-7">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Saldo em caixa"
            value={formatBRL(saldo)}
            tone={saldo >= 0 ? "neutral" : "negative"}
            hint={movimentoHoje ? `${movimentoHoje > 0 ? "+" : "−"} ${formatBRL(Math.abs(movimentoHoje))} hoje` : "Nada entrou nem saiu hoje"}
            href="/fluxo-de-caixa"
          />
          <StatCard label="Entrou no mês" value={formatBRL(entrouNoMes)} tone="positive" hint="Tudo que caiu no caixa" href="/fluxo-de-caixa" />
          <StatCard
            label="Lucro no mês"
            value={formatBRL(lucro)}
            tone={lucro >= 0 ? "positive" : "negative"}
            hint="Vendido menos custo e gastos das vendas"
            href="/relatorios/fechamento"
          />
          <StatCard
            label="A receber"
            value={formatBRL(totalAReceber)}
            tone={atrasadas.length ? "warning" : "neutral"}
            hint={atrasadas.length ? `${atrasadas.length} atrasada${atrasadas.length === 1 ? "" : "s"}` : parcelas.length ? parcelasTexto(parcelas.length) : "Nada a receber"}
            href="/contas-a-receber"
          />
        </div>

        <div className="grid grid-cols-1 gap-7 lg:grid-cols-2 lg:items-start">
          <Grupo titulo="A receber" semPadding>
            {parcelas.length === 0 ? (
              <p className="px-4 py-4 text-[15px] text-ink-muted">Nenhuma parcela em aberto. Vendas a prazo aparecem aqui.</p>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {parcelas.slice(0, LINHAS).map((p) => {
                    const atrasada = p.status_efetivo === "atrasado";
                    return (
                      <Linha
                        key={p.id}
                        href="/contas-a-receber"
                        nome={p.vendas?.cliente_nome ?? "Cliente avulso"}
                        detalhe={`Parcela ${p.numero_parcela} · ${atrasada ? "venceu" : "vence"} ${formatData(p.vencimento)}`}
                        valor={formatBRL(p.valor)}
                        selo={atrasada ? <Badge tone="negative">Atrasada</Badge> : undefined}
                      />
                    );
                  })}
                </ul>
                <LinhaLink href="/contas-a-receber" rotulo="Ver todas" detalhe={parcelasTexto(parcelas.length)} />
              </>
            )}
          </Grupo>

          <Grupo titulo="A pagar" semPadding>
            {contas.length === 0 ? (
              <>
                <p className="px-4 py-4 text-[15px] text-ink-muted">Nenhuma conta em aberto.</p>
                <LinhaLink href="/contas-a-pagar" rotulo="Cadastrar uma conta" />
              </>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {contas.slice(0, LINHAS).map((c) => {
                    const atrasada = c.vencimento < hoje;
                    return (
                      <Linha
                        key={c.id}
                        href="/contas-a-pagar"
                        nome={c.descricao}
                        detalhe={[`${atrasada ? "venceu" : "vence"} ${formatData(c.vencimento)}`, c.fornecedores?.nome].filter(Boolean).join(" · ")}
                        valor={formatBRL(c.valor)}
                        selo={atrasada ? <Badge tone="negative">Atrasada</Badge> : undefined}
                      />
                    );
                  })}
                </ul>
                <LinhaLink href="/contas-a-pagar" rotulo="Ver todas" detalhe={`${contasTexto(contas.length)} · ${formatBRL(totalAPagar)}`} />
              </>
            )}
          </Grupo>
        </div>

        <Grupo titulo="Últimos lançamentos" semPadding>
          {recentes.length === 0 ? (
            <p className="px-4 py-4 text-[15px] text-ink-muted">Nenhum lançamento ainda. Vendas à vista, parcelas recebidas e compras de estoque entram aqui sozinhas.</p>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {recentes.slice(0, 5).map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px] text-ink">{l.descricao}</span>
                      <span className="block truncate text-[13px] text-ink-muted">
                        {l.data === hoje ? "Hoje" : formatData(l.data)} · {l.categoria}
                      </span>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap text-[17px] tabular-nums ${l.tipo === "entrada" ? "text-positive" : "text-ink"}`}>
                      {l.tipo === "entrada" ? "+ " : "− "}
                      {formatBRL(l.valor)}
                    </span>
                  </li>
                ))}
              </ul>
              <LinhaLink href="/fluxo-de-caixa" rotulo="Ver extrato" />
            </>
          )}
        </Grupo>
      </div>
    </div>
  );
}
