"use client";

import { useId, useState, type PointerEvent, type ReactNode } from "react";
import { formatBRL } from "@/lib/format";
import { DIAS_DA_SEMANA, eixo, lucroEscrito, pctEscrito, reais, type Calor, type Parte, type Ritmo } from "@/lib/relatorios-visual";
import { ligarPontos, suavizarSaldo } from "@/lib/curva";
import { Segmentado } from "@/components/ajustes";
import { CartaoGrafico, classeDaParte } from "@/components/graficos/cartao";
import { formatCompacto } from "@/components/graficos/formato";
import { FotoProduto } from "@/components/foto-produto";

// Cartões de Relatórios que respondem ao toque. Os dados já chegam prontos do servidor.

// ---------------------------------------------------------------------------
// ritmo das vendas
// ---------------------------------------------------------------------------

// balão preso ao ponto: desliza junto com o x, então nunca sai do cartão
function Balao({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-[10px] bg-ink px-2.5 py-1.5 text-[12px] leading-snug text-canvas"
      style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-${x}%, calc(-100% - 12px))` }}
    >
      {children}
    </div>
  );
}

function Grade({ topo, marcas, children }: { topo: number; marcas: number[]; children: ReactNode }) {
  return (
    <div className="flex min-h-[230px] flex-1 gap-2 pt-14 lg:min-h-[290px]">
      <div className="relative w-9 shrink-0" aria-hidden="true">
        {marcas.map((m) => (
          <span key={m} className="absolute left-0 translate-y-1/2 whitespace-nowrap text-[11px] leading-none tabular-nums text-ink-muted" style={{ bottom: `${(m / topo) * 100}%` }}>
            {formatCompacto(m)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        {marcas.map((m) => (
          <span key={m} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${(m / topo) * 100}%` }} />
        ))}
        {children}
      </div>
    </div>
  );
}

// posição do mouse ou do dedo dentro do gráfico, de 0 a 1
function fracaoX(e: PointerEvent<HTMLDivElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  return Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
}

const maiuscula = (t: string) => t[0].toUpperCase() + t.slice(1);

function Acumulado({ dados }: { dados: NonNullable<Ritmo["acumulado"]> }) {
  const id = useId();
  const [sonda, setSonda] = useState<number | null>(null);
  const { atual, anterior, dias, nome, nomeAnterior } = dados;
  const { topo, marcas } = eixo(Math.max(atual[atual.length - 1], anterior[anterior.length - 1]));
  const x = (i: number) => (i / (dias - 1)) * 100;
  const y = (v: number) => 100 - (v / topo) * 100;
  // curva macia; o balão mostra sempre o valor de verdade
  const suave = (v: number[]) => (v.length > 2 ? suavizarSaldo(v, 1) : (i: number) => v[i]);
  const alturaAtual = suave(atual);
  const alturaAnterior = suave(anterior);
  const linha = (v: number[], altura: (i: number) => number) => ligarPontos(v.map((_, i) => ({ x: x(i) * 3, y: y(Math.max(altura(i), 0)) })));
  const d = linha(atual, alturaAtual);
  const n = Math.min(sonda ?? atual.length - 1, atual.length - 1);
  const px = x(n);
  const py = y(Math.max(alturaAtual(n), 0));
  const eixoX = [1, Math.round(dias / 3), Math.round((dias * 2) / 3), dias];
  const mover = (e: PointerEvent<HTMLDivElement>) => setSonda(Math.round(fracaoX(e) * (dias - 1)));

  return (
    <>
      <Grade topo={topo} marcas={marcas}>
        <div className="vivo-rapido absolute inset-0 touch-pan-y" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSonda(null)}>
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="vivo-curva absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="vivo-sob-1" />
                <stop offset="1" className="vivo-sob-2" />
              </linearGradient>
            </defs>
            <path d={linha(anterior, alturaAnterior)} className="ritmo-antes" />
            {atual.length > 1 && (
              <>
                <path d={`${d} L${x(atual.length - 1) * 3} 100 L0 100Z`} fill={`url(#${id})`} />
                <path d={d} className="vivo-fio" />
              </>
            )}
          </svg>
          <span aria-hidden="true" className="absolute bottom-0 w-px bg-brand/50" style={{ left: `${px}%`, top: `${py}%` }} />
          <span aria-hidden="true" className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand" style={{ left: `${px}%`, top: `${py}%` }} />
          <p className="sr-only">
            {maiuscula(nome)} até o dia {atual.length}: {formatBRL(atual[atual.length - 1])}. {maiuscula(nomeAnterior)} no mesmo ponto: {formatBRL(anterior[Math.min(atual.length, anterior.length) - 1])}.
          </p>
          <Balao x={px} y={py}>
            <b className="block text-[14px] tabular-nums">{formatBRL(atual[n])}</b>
            até o dia {n + 1}
            {n < anterior.length && ` · ${nomeAnterior} ${reais(anterior[n])}`}
          </Balao>
        </div>
      </Grade>
      <div className="mt-2 flex justify-between pl-11 text-[11px] text-ink-muted" aria-hidden="true">
        {eixoX.map((dia) => (
          <span key={dia}>dia {dia}</span>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-[12px] text-ink-muted">
        <span className="flex items-center gap-1.5">
          <i aria-hidden="true" className="w-4 border-t-[3px] border-brand" />
          {maiuscula(nome)}
        </span>
        <span className="flex items-center gap-1.5">
          <i aria-hidden="true" className="w-4 border-t-2 border-dashed border-line-strong" />
          {maiuscula(nomeAnterior)}
        </span>
      </div>
    </>
  );
}

function Barras({ barras, unidade }: Pick<Ritmo, "barras" | "unidade">) {
  const [sonda, setSonda] = useState<number | null>(null);
  const { topo, marcas } = eixo(Math.max(...barras.map((b) => b.valor)));
  const melhor = barras.reduce((m, b, i) => (b.valor > barras[m].valor ? i : m), 0);
  // o período pode encurtar com o dedo ainda no gráfico
  const n = sonda !== null && sonda < barras.length ? sonda : melhor;
  const pulo = barras.length <= 12 ? 1 : Math.ceil(barras.length / 8);
  const mover = (e: PointerEvent<HTMLDivElement>) => setSonda(Math.min(Math.floor(fracaoX(e) * barras.length), barras.length - 1));
  return (
    <>
      <Grade topo={topo} marcas={marcas}>
        <div className="absolute inset-0 flex touch-pan-y items-end" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSonda(null)}>
          {barras.map((b, i) => (
            <div key={i} className="flex h-full min-w-0 flex-1 items-end justify-center px-px sm:px-[3px]">
              <span
                className={`graf-barra block w-full max-w-[46px] rounded-t-md ${i === n ? "ritmo-barra-foco" : "ritmo-barra"}`}
                style={{ height: `${(b.valor / topo) * 100}%`, minHeight: b.valor > 0 ? 3 : 0 }}
              />
            </div>
          ))}
          <Balao x={((n + 0.5) / barras.length) * 100} y={100 - (barras[n].valor / topo) * 100}>
            <b className="block text-[14px] tabular-nums">{formatBRL(barras[n].valor)}</b>
            {barras[n].titulo}
            {barras[n].valor > 0 && ` · ${lucroEscrito(barras[n].lucro, reais)}`}
          </Balao>
        </div>
      </Grade>
      <div className="mt-2 flex pl-11 text-[11px] text-ink-muted" aria-hidden="true">
        {barras.map((b, i) => (
          <span key={i} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap ${i === melhor ? "font-bold text-ink" : ""}`}>
            {i % pulo === 0 ? b.rotulo : ""}
          </span>
        ))}
      </div>
      <p className="sr-only">
        Melhor {unidade}: {barras[melhor].titulo}, {formatBRL(barras[melhor].valor)}
      </p>
    </>
  );
}

export function CartaoRitmo({ ritmo, className }: { ritmo: Ritmo; className?: string }) {
  const [vista, setVista] = useState<"acumulado" | "barras">("acumulado");
  return (
    <CartaoGrafico
      titulo="Ritmo das vendas"
      achado={ritmo.achado}
      className={className}
      acao={
        ritmo.acumulado && (
          <Segmentado
            rotulo="Ritmo das vendas"
            valor={vista}
            onMudar={setVista}
            opcoes={[
              { valor: "acumulado", label: "Acumulado" },
              { valor: "barras", label: "Por dia" },
            ]}
          />
        )
      }
    >
      {ritmo.acumulado && vista === "acumulado" ? <Acumulado dados={ritmo.acumulado} /> : <Barras barras={ritmo.barras} unidade={ritmo.unidade} />}
    </CartaoGrafico>
  );
}

// ---------------------------------------------------------------------------
// quando você vende
// ---------------------------------------------------------------------------

export function CartaoCalor({ calor, className }: { calor: Calor; className?: string }) {
  const [alvo, setAlvo] = useState<Calor["pico"] | null>(null);
  const maior = calor.celulas[calor.pico.faixa][calor.pico.dia];
  // ao trocar o período o quadro pode ter menos faixas: volta para o pico
  const { faixa, dia } = alvo && calor.celulas[alvo.faixa] ? alvo : calor.pico;
  const vendas = calor.celulas[faixa][dia];
  return (
    <CartaoGrafico titulo="Quando você vende" achado={calor.achado} className={className}>
      <div
        className="grid grid-cols-[30px_repeat(7,minmax(0,1fr))] items-center gap-1 text-center text-[11px] text-ink-muted"
        role="img"
        aria-label={calor.achado}
        onPointerLeave={() => setAlvo(null)}
      >
        <span />
        {DIAS_DA_SEMANA.map((d) => (
          <span key={d}>{d.slice(0, 3)}</span>
        ))}
        {calor.faixas.map((hora, f) => [
          <span key={hora} className="text-left tabular-nums">
            {hora}h
          </span>,
          ...calor.celulas[f].map((n, d) => (
            <span
              key={`${hora}-${d}`}
              onPointerEnter={() => setAlvo({ faixa: f, dia: d })}
              onPointerDown={() => setAlvo({ faixa: f, dia: d })}
              className={`h-9 rounded-lg lg:h-10 ${f === faixa && d === dia ? "ring-2 ring-ink" : ""}`}
              style={{ background: n > 0 ? `color-mix(in srgb, var(--brand) ${Math.round(15 + (n / maior) * 85)}%, var(--fill))` : "var(--fill)" }}
            />
          )),
        ])}
      </div>
      <p className="mt-auto pt-3 text-[13px] text-ink-muted">
        <b className="font-semibold text-ink">
          {DIAS_DA_SEMANA[dia]}, {calor.faixas[faixa]}h às {calor.faixas[faixa] + 2}h:
        </b>{" "}
        {vendas === 0 ? "nenhuma venda" : vendas === 1 ? "1 venda" : `${vendas} vendas`}
      </p>
    </CartaoGrafico>
  );
}

// ---------------------------------------------------------------------------
// produtos
// ---------------------------------------------------------------------------

export interface ListaDeProdutos {
  achado: string;
  itens: { chave: string; nome: string; capa: string | null; valor: string; ruim: boolean; detalhe: string; fracao: number }[];
}

export type ChaveDeLista = "lucro" | "vendidos" | "baixa";

export function CartaoProdutos({ listas, className }: { listas: Record<ChaveDeLista, ListaDeProdutos>; className?: string }) {
  const [lista, setLista] = useState<ChaveDeLista>("lucro");
  const { achado, itens } = listas[lista];
  return (
    <CartaoGrafico
      titulo="Produtos"
      achado={achado}
      className={className}
      acao={
        <Segmentado
          rotulo="Lista de produtos"
          valor={lista}
          onMudar={setLista}
          opcoes={[
            { valor: "lucro", label: "Lucro" },
            { valor: "vendidos", label: "Vendidos" },
            { valor: "baixa", label: "Rende pouco" },
          ]}
        />
      }
    >
      <ol>
        {itens.map((p, i) => (
          <li key={`${lista}-${p.chave}`} className="flex items-center gap-3 py-2.5">
            <span aria-hidden="true" className={`w-4 shrink-0 text-center text-[15px] font-bold tabular-nums ${i === 0 ? "text-brand-text" : "text-ink-muted"}`}>
              {i + 1}
            </span>
            <FotoProduto url={p.capa} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-[15px] text-ink">{p.nome}</p>
                <p className={`shrink-0 text-[15px] font-semibold tabular-nums ${p.ruim ? "text-danger" : "text-ink"}`}>{p.valor}</p>
              </div>
              <div className="my-1.5 h-2 overflow-hidden rounded-full bg-fill" aria-hidden="true">
                <div className={`graf-barra-h h-full rounded-full ${i === 0 ? "bg-brand" : "bg-line-strong"}`} style={{ width: `${p.fracao * 100}%` }} />
              </div>
              <p className="truncate text-[13px] text-ink-muted">{p.detalhe}</p>
            </div>
          </li>
        ))}
      </ol>
    </CartaoGrafico>
  );
}

// ---------------------------------------------------------------------------
// de onde vieram as vendas
// ---------------------------------------------------------------------------

export interface OrigemDasVendas {
  achado: string;
  partes: Parte[];
}

export function CartaoOrigem({ canal, pagamento, className }: { canal: OrigemDasVendas; pagamento: OrigemDasVendas; className?: string }) {
  const listras = useId();
  const [corte, setCorte] = useState<"canal" | "pagamento">("canal");
  const [alvo, setAlvo] = useState(0);
  const { achado, partes } = corte === "canal" ? canal : pagamento;
  const foco = alvo < partes.length ? alvo : 0;
  const vao = partes.length > 1 ? 1.2 : 0;
  return (
    <CartaoGrafico
      titulo="De onde vieram as vendas"
      achado={achado}
      className={className}
      acao={
        <Segmentado
          rotulo="De onde vieram as vendas"
          valor={corte}
          onMudar={(c) => {
            setCorte(c);
            setAlvo(0);
          }}
          opcoes={[
            { valor: "canal", label: "Canal" },
            { valor: "pagamento", label: "Pagamento" },
          ]}
        />
      }
    >
      <div className="flex flex-1 flex-col items-center gap-5 sm:flex-row">
        <div className="relative h-[168px] w-[168px] shrink-0">
          <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90" aria-hidden="true">
            <defs>
              <pattern id={listras} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="7" height="7" fill="var(--fill)" />
                <rect width="3" height="7" fill="var(--line-strong)" />
              </pattern>
            </defs>
            {partes.map((p, i) => (
              <circle
                key={p.nome}
                cx="75"
                cy="75"
                r="59"
                fill="none"
                pathLength={100}
                strokeWidth={i === foco ? 27 : 20}
                strokeDasharray={`${Math.max(p.pct - vao, 0.4)} 100`}
                strokeDashoffset={-partes.slice(0, i).reduce((s, x) => s + x.pct, 0)}
                className={`transition-[stroke-width] ${p.outros ? "" : `${classeDaParte(i, false)}-traco`}`}
                stroke={p.outros ? `url(#${listras})` : undefined}
                onPointerEnter={() => setAlvo(i)}
                onPointerDown={() => setAlvo(i)}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <b className="text-[28px] leading-none tracking-tight tabular-nums text-ink">{Math.round(partes[foco].pct)}%</b>
            <span className="mt-1 max-w-[84px] truncate text-[12px] text-ink-muted">{partes[foco].nome}</span>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1">
          {partes.map((p, i) => (
            <li key={p.nome}>
              <button
                type="button"
                aria-pressed={i === foco}
                onClick={() => setAlvo(i)}
                onPointerEnter={() => setAlvo(i)}
                onFocus={() => setAlvo(i)}
                className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition ${i === foco ? "bg-fill" : ""}`}
              >
                <i aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-[4px] ${classeDaParte(i, p.outros)}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-ink">{p.nome}</span>
                  {p.margem !== null && <span className={`block text-[13px] ${p.margem < 0 ? "text-danger" : "text-ink-muted"}`}>margem {pctEscrito(p.margem)}</span>}
                </span>
                <b className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{formatBRL(p.valor)}</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </CartaoGrafico>
  );
}
