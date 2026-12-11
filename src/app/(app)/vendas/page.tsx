import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Venda } from "@/types/domain";
import {
  deslocarMes,
  formatBRL,
  formatData,
  hojeISO,
  intervaloDoMes,
  mesAtual,
  nomeDoMes,
  somarDias,
} from "@/lib/format";
import {
  comecarNaPrimeira,
  paramsDoPeriodo,
  resolverPeriodo,
} from "@/lib/periodo";
import { capasDosProdutos } from "@/lib/capas-produto";
import { FormDatas, PeriodoMenu } from "@/components/seletor-periodo";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
import { SetaLink, linkPendente } from "@/components/seta-link";
import {
  EmptyState,
  ErrorMessage,
  FaixaNumeros,
  PageHeader,
  btnPrimary,
} from "@/components/ui";
import { IconBox, IconPlus } from "@/components/icons";
import { BuscaVendas } from "./busca-vendas";

export const metadata: Metadata = { title: "Vendas" };

const LIMITE_LISTA = 300;
const PAGINA_TOTAIS = 1000; // o PostgREST devolve no máximo 1000 linhas por consulta
const FUSO = "America/Sao_Paulo";

type ItemResumo = {
  produto_id: string | null;
  produto_nome: string;
  quantidade: number;
};
type VendaDaLista = Venda & { venda_itens: ItemResumo[] | null };
type Totais = Pick<
  Venda,
  "valor_total" | "custo_total" | "status" | "tipo_pagamento"
>;

const FILTROS = [
  { chave: "", label: "Todas" },
  { chave: "vista", label: "À vista" },
  { chave: "prazo", label: "A prazo" },
  { chave: "canceladas", label: "Canceladas" },
] as const;

function horaDaVenda(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default async function VendasPage({
  searchParams,
}: PageProps<"/vendas">) {
  const sp = await searchParams;
  const texto = (v: string | string[] | undefined) =>
    typeof v === "string" ? v : undefined;
  let periodo = resolverPeriodo({
    mes: texto(sp.mes),
    meses: texto(sp.meses),
    todo: texto(sp.todo),
    de: texto(sp.de),
    ate: texto(sp.ate),
  });
  const noMes = periodo.modo === "mes";
  const busca = (texto(sp.q) ?? "").trim().slice(0, 60);
  const filtro = FILTROS.find((f) => f.chave === texto(sp.filtro))?.chave ?? "";

  const supabase = await createClient();
  if (periodo.modo === "todo") {
    const { data: primeira } = await supabase
      .from("vendas")
      .select("data")
      .order("data", { ascending: true })
      .limit(1);
    periodo = comecarNaPrimeira(periodo, primeira?.[0]?.data);
  }
  const { inicio, fimExclusivo } = periodo;

  // busca por cliente, produto ou valor: o servidor monta o filtro; os números do topo acompanham a busca
  let filtroBusca: string | null = null;
  if (busca) {
    const seguro = busca.replace(/[%,()*\\]/g, " ").trim();
    if (seguro) {
      const partes = [`cliente_nome.ilike.%${seguro}%`];
      const { data: porProduto } = await supabase
        .from("venda_itens")
        .select("venda_id")
        .ilike("produto_nome", `%${seguro}%`)
        .limit(PAGINA_TOTAIS);
      const ids = [
        ...new Set((porProduto ?? []).map((i) => i.venda_id as string)),
      ].slice(0, 150); // a lista vai na URL da consulta
      if (ids.length) partes.push(`id.in.(${ids.join(",")})`);
      if (/^[\d.,\sR$]+$/.test(seguro)) {
        const numero = Number(
          seguro
            .replace(/R\$|\s/g, "")
            .replace(/\./g, "")
            .replace(",", "."),
        );
        if (Number.isFinite(numero) && numero > 0)
          partes.push(`valor_total.eq.${numero}`);
      }
      filtroBusca = partes.join(",");
    }
  }

  const consulta = (
    colunas: string,
    de: string,
    ateExclusivo: string,
    comFiltros: boolean,
    contar = false,
  ) => {
    let c = supabase
      .from("vendas")
      .select(colunas, contar ? { count: "exact" } : undefined)
      .gte("data", de)
      .lt("data", ateExclusivo);
    if (comFiltros) {
      if (filtroBusca) c = c.or(filtroBusca);
      if (filtro === "vista") c = c.eq("tipo_pagamento", "a_vista");
      if (filtro === "prazo") c = c.eq("tipo_pagamento", "a_prazo");
      if (filtro === "canceladas") c = c.eq("status", "cancelada");
    }
    return c
      .order("data", { ascending: false })
      .order("created_at", { ascending: false });
  };

  const { data, error, count } = await consulta(
    "*, venda_itens(produto_id, produto_nome, quantidade)",
    inicio,
    fimExclusivo,
    true,
    true,
  ).range(0, LIMITE_LISTA - 1);

  const novaVenda = (
    <Link href="/vendas/novo" className={btnPrimary}>
      <IconPlus width={16} height={16} /> Nova venda
    </Link>
  );

  if (error) {
    return (
      <div>
        <PageHeader title="Vendas" action={novaVenda} />
        <ErrorMessage>
          Não foi possível carregar as vendas: {error.message}
        </ErrorMessage>
      </div>
    );
  }

  const vendas = (data ?? []) as unknown as VendaDaLista[];
  const totalDeVendas = count ?? vendas.length;

  // todas as linhas (só os campos dos totais) de um período, de página em página
  async function totaisDe(
    de: string,
    ateExclusivo: string,
    comFiltros: boolean,
  ) {
    const linhas: Totais[] = [];
    for (let desde = 0; ; desde += PAGINA_TOTAIS) {
      const { data: pagina, error: erroPagina } = await consulta(
        "valor_total, custo_total, status, tipo_pagamento",
        de,
        ateExclusivo,
        comFiltros,
      ).range(desde, desde + PAGINA_TOTAIS - 1);
      if (erroPagina) return { erro: erroPagina.message, linhas };
      const lote = (pagina ?? []) as unknown as Totais[];
      linhas.push(...lote);
      if (lote.length < PAGINA_TOTAIS) return { erro: null, linhas };
    }
  }

  // os números do topo cobrem o período inteiro, mesmo quando a lista mostra só as mais recentes
  let base: Totais[] = vendas;
  if (totalDeVendas > vendas.length) {
    const todas = await totaisDe(inicio, fimExclusivo, true);
    if (todas.erro) {
      return (
        <div>
          <PageHeader title="Vendas" action={novaVenda} />
          <ErrorMessage>
            Não foi possível carregar as vendas: {todas.erro}
          </ErrorMessage>
        </div>
      );
    }
    base = todas.linhas;
  }
  const somar = (linhas: Totais[]) => {
    // no filtro Canceladas os números são das próprias canceladas
    const ok =
      filtro === "canceladas"
        ? linhas
        : linhas.filter((v) => v.status !== "cancelada");
    const vendido = ok.reduce((s, v) => s + Number(v.valor_total), 0);
    const lucro = ok.reduce(
      (s, v) => s + (Number(v.valor_total) - Number(v.custo_total)),
      0,
    );
    return {
      qtd: ok.length,
      vendido,
      lucro,
      ticket: ok.length ? vendido / ok.length : 0,
      aPrazo: ok.filter((v) => v.tipo_pagamento === "a_prazo").length,
    };
  };
  const atual = somar(base);
  const margem = atual.vendido > 0 ? (atual.lucro / atual.vendido) * 100 : 0;

  // comparação com o mês anterior: só olhando um mês já fechado, sem busca nem filtro
  let anterior: { nome: string; vendido: number; ticket: number } | null = null;
  if (noMes && !busca && !filtro && periodo.mes < mesAtual()) {
    const mesAnterior = deslocarMes(periodo.mes, -1);
    const { inicio: de, fimExclusivo: ate } = intervaloDoMes(mesAnterior);
    const antes = await totaisDe(de, ate, false);
    const resumo = somar(antes.linhas);
    if (!antes.erro && resumo.qtd > 0)
      anterior = {
        nome: nomeDoMes(mesAnterior).split(" ")[0].toLowerCase(),
        vendido: resumo.vendido,
        ticket: resumo.ticket,
      };
  }
  let dicaVendido: string | undefined;
  if (anterior && anterior.vendido > 0) {
    const pct = Math.round(
      ((atual.vendido - anterior.vendido) / anterior.vendido) * 100,
    );
    dicaVendido =
      pct === 0
        ? `Igual a ${anterior.nome}`
        : `${Math.abs(pct)}% ${pct > 0 ? "acima" : "abaixo"} de ${anterior.nome}`;
  }

  // capa do primeiro produto de cada venda mostrada
  const fotos = await capasDosProdutos(
    supabase,
    vendas
      .map((v) => v.venda_itens?.[0]?.produto_id)
      .filter((id): id is string => !!id),
  );

  // vendas do período agrupadas por dia, na ordem em que já vieram (mais recentes primeiro)
  const porDia: [string, VendaDaLista[]][] = [];
  for (const v of vendas) {
    const ultimo = porDia[porDia.length - 1];
    if (ultimo && ultimo[0] === v.data) ultimo[1].push(v);
    else porDia.push([v.data, [v]]);
  }
  const hoje = hojeISO();
  const nomeDoDia = (dia: string) =>
    dia === hoje
      ? "Hoje"
      : dia === somarDias(hoje, -1)
        ? "Ontem"
        : formatData(dia);

  // endereço da lista mantendo o período; troca só a busca e o filtro
  const hrefVendas = (q: string, chave: string) => {
    const qs = new URLSearchParams(paramsDoPeriodo(periodo));
    if (q) qs.set("q", q);
    if (chave) qs.set("filtro", chave);
    const s = qs.toString();
    return s ? `/vendas?${s}` : "/vendas";
  };
  const paramsDaBarra = { q: busca || undefined, filtro: filtro || undefined };
  const filtroAtivo = FILTROS.find((f) => f.chave === filtro)!;

  return (
    <div>
      <PageHeader title="Vendas" action={novaVenda} />

      <div className="mb-4 flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <BuscaVendas />
        <div className="min-w-0 flex-1 sm:w-72 sm:flex-none">
          <PeriodoMenu
            periodo={periodo}
            basePath="/vendas"
            params={paramsDaBarra}
          />
        </div>
        <MenuPopover
          rotulo={filtro ? filtroAtivo.label : "Filtro"}
          destaque={!!filtro}
          titulo="Filtro"
          alinhar="direita"
          className="shrink-0"
        >
          {FILTROS.map((f) => (
            <ItemMenu
              key={f.chave || "todas"}
              href={hrefVendas(busca, f.chave)}
              ativo={f.chave === filtro}
            >
              {f.label}
            </ItemMenu>
          ))}
        </MenuPopover>
      </div>
      {periodo.modo === "intervalo" && (
        <div className="mb-4">
          <FormDatas
            basePath="/vendas"
            de={periodo.de}
            ate={periodo.ate}
            params={paramsDaBarra}
          />
        </div>
      )}
      {!noMes && (
        <p className="mb-3 text-[13px] text-ink-muted">
          {periodo.modo === "todo"
            ? `Desde a primeira venda, ${formatData(periodo.de)}, até hoje`
            : `De ${formatData(periodo.de)} até ${formatData(periodo.ate)}`}
        </p>
      )}

      <FaixaNumeros
        className="mb-7"
        itens={[
          {
            label: "Vendido",
            value: formatBRL(atual.vendido),
            hint: dicaVendido,
          },
          {
            label: "Lucro",
            value: formatBRL(atual.lucro),
            tone: atual.lucro >= 0 ? "positive" : "negative",
            hint: `${margem.toFixed(1).replace(".", ",").replace(",0", "")}% margem`,
          },
          {
            label: "Vendas",
            value: atual.qtd,
            hint: atual.aPrazo > 0 ? `${atual.aPrazo} a prazo` : undefined,
          },
          {
            label: "Ticket médio",
            value: formatBRL(atual.ticket),
            hint: anterior
              ? `${anterior.nome} ${formatBRL(anterior.ticket)}`
              : undefined,
          },
        ]}
      />

      {vendas.length === 0 ? (
        busca || filtro ? (
          <EmptyState
            title="Nenhuma venda encontrada"
            description="Tente outro nome, produto ou valor, ou tire o filtro."
            action={
              filtro ? (
                <Link href={hrefVendas(busca, "")} className={btnPrimary}>
                  Ver todas
                </Link>
              ) : undefined
            }
          />
        ) : (
          <EmptyState
            title={
              noMes ? "Nenhuma venda neste mês" : "Nenhuma venda neste período"
            }
            description="Quando você registrar uma venda, ela aparece aqui com o lucro calculado automaticamente."
            action={novaVenda}
          />
        )
      ) : (
        <div className="flex flex-col gap-6">
          {porDia.map(([dia, doDia]) => {
            const totalDoDia = doDia
              .filter((v) => v.status !== "cancelada")
              .reduce((s, v) => s + Number(v.valor_total), 0);
            return (
              <section key={dia}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 px-4 text-[13px] text-ink-muted">
                  <h2 className="uppercase">{nomeDoDia(dia)}</h2>
                  <p className="tabular-nums">
                    {doDia.length === 1 ? "1 venda" : `${doDia.length} vendas`},{" "}
                    {formatBRL(totalDoDia)}
                  </p>
                </div>
                <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface">
                  {doDia.map((v) => {
                    const cancelada = v.status === "cancelada";
                    const lucro = Number(v.valor_total) - Number(v.custo_total);
                    const itens = v.venda_itens ?? [];
                    const primeiro = itens[0];
                    const resumoItens = primeiro
                      ? itens.length > 1
                        ? `${primeiro.produto_nome} e mais ${itens.length - 1}`
                        : primeiro.produto_nome
                      : "Sem itens";
                    const foto =
                      (primeiro?.produto_id &&
                        fotos.get(primeiro.produto_id)) ||
                      null;
                    const aPrazo = !cancelada && v.tipo_pagamento === "a_prazo";
                    const pagamento = cancelada
                      ? "Cancelada"
                      : aPrazo
                        ? "A prazo"
                        : (v.forma_pagamento ?? "À vista");
                    const hora = horaDaVenda(v.created_at);
                    return (
                      <li key={v.id}>
                        <Link
                          href={`/vendas/${v.id}`}
                          className={`grid grid-cols-[48px_minmax(0,1fr)_auto_12px] items-center gap-3 px-4 py-3 transition active:bg-fill sm:grid-cols-[52px_minmax(0,1.6fr)_minmax(0,1fr)_120px_14px] sm:gap-4 sm:px-[18px] sm:hover:bg-fill/50 ${linkPendente} ${cancelada ? "opacity-50" : ""}`}
                        >
                          <span className="relative h-12 w-12 sm:h-[52px] sm:w-[52px]">
                            {foto ? (
                              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
                              <img
                                src={foto}
                                alt=""
                                className="h-full w-full rounded-[14px] object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-full w-full items-center justify-center rounded-[14px] bg-fill text-ink-muted"
                              >
                                <IconBox width={20} height={20} />
                              </span>
                            )}
                            {itens.length > 1 && (
                              <span className="absolute -bottom-1 -right-1 rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-semibold leading-none text-surface ring-2 ring-surface">
                                +{itens.length - 1}
                              </span>
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[17px] text-ink">
                              {v.cliente_nome ?? resumoItens}
                            </span>
                            {v.cliente_nome && (
                              <span className="block truncate text-[13px] text-ink-muted">
                                {resumoItens}
                              </span>
                            )}
                            <span
                              className={`block truncate text-[13px] sm:hidden ${aPrazo ? "text-warning" : "text-ink-muted"}`}
                            >
                              {[
                                v.cliente_nome ? null : "Avulsa",
                                pagamento,
                                hora,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="hidden min-w-0 sm:block">
                            <span
                              className={`block truncate text-[15px] ${aPrazo ? "text-warning" : "text-ink-2"}`}
                            >
                              {pagamento}
                            </span>
                            <span className="block truncate text-[13px] text-ink-muted">
                              {[v.cliente_nome ? null : "Avulsa", v.canal, hora]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="text-right">
                            <span
                              className={`block text-[17px] tabular-nums text-ink ${cancelada ? "line-through" : ""}`}
                            >
                              {formatBRL(v.valor_total)}
                            </span>
                            {!cancelada && (
                              <span
                                className={`block text-[13px] tabular-nums ${lucro >= 0 ? "text-positive" : "text-danger"}`}
                              >
                                {lucro >= 0 ? "+" : ""}
                                {formatBRL(lucro)}
                              </span>
                            )}
                          </span>
                          <SetaLink />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {totalDeVendas > vendas.length && (
        <p className="mt-3 text-center text-[13px] text-ink-muted">
          Mostrando as {vendas.length} mais recentes de {totalDeVendas}. Os
          números do topo somam todas.
        </p>
      )}
    </div>
  );
}
