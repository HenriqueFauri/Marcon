"use client";

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { formatBRL } from "@/lib/format";
import { lembrarPreferencia } from "@/lib/cookie";

// Início: Dia, Semana e Mês. A página já manda os números dos três períodos, então
// trocar de aba é instantâneo (sem ir ao servidor) e a última escolha fica num cookie
// para a próxima visita abrir no mesmo período, já com os dados.

export type Periodo = "hoje" | "semana" | "mes";

const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Dia" },
  { valor: "semana", rotulo: "Semana" },
  { valor: "mes", rotulo: "Mês" },
];

export interface DadosPeriodo {
  faturamento: number;
  lucro: number;
  serie: PontoSerie[]; // pontos do cartão de vendas, do mais antigo até agora
  qtd: number;
  ticketMedio: number | null;
}

export type DadosPorPeriodo = Record<Periodo, DadosPeriodo>;

const Contexto = createContext<{ periodo: Periodo; dados: DadosPeriodo } | null>(null);
const Troca = createContext<(p: Periodo) => void>(() => {});

function usePeriodo() {
  const c = useContext(Contexto);
  if (!c) throw new Error("PeriodoProvider ausente");
  return c;
}

export function PeriodoProvider({
  inicial,
  dados,
  children,
}: {
  inicial: Periodo;
  dados: DadosPorPeriodo;
  children: ReactNode;
}) {
  const [periodo, setPeriodo] = useState<Periodo>(inicial);

  function trocar(p: Periodo) {
    setPeriodo(p);
    lembrarPreferencia("marcon-periodo", p);
  }

  return (
    <Troca.Provider value={trocar}>
      <Contexto.Provider value={{ periodo, dados: dados[periodo] }}>{children}</Contexto.Provider>
    </Troca.Provider>
  );
}

function Abas({ vivo = false }: { vivo?: boolean }) {
  const { periodo } = usePeriodo();
  const trocar = useContext(Troca);
  return (
    <div className={`grid grid-cols-3 rounded-full p-[3px] ${vivo ? "vivo-abas" : "bg-fill"}`} role="tablist" aria-label="Período">
      {PERIODOS.map((p) => (
        <button
          key={p.valor}
          type="button"
          role="tab"
          aria-selected={periodo === p.valor}
          onClick={() => trocar(p.valor)}
          className={`min-h-9 rounded-full px-3 py-1 text-center text-[12px] transition sm:min-h-0 sm:px-3.5 ${
            periodo === p.valor ? "vivo-aba-ativa font-semibold shadow-sm" : "font-medium text-vivo-muted hover:text-vivo-ink"
          }`}
        >
          {p.rotulo}
        </button>
      ))}
    </div>
  );
}

// Ponto de uma série do cartão de vendas (hora, dia da semana ou dia do mês)
export interface PontoSerie {
  rotulo: string;
  valor: number;
}

const X0 = 14;
const X1 = 286;
const BASE = 118;

// curva bem arredondada (pedido do dono): suaviza os pontos com média gaussiana normalizada e
// reescala pelo próprio topo, assim o pico encosta no alto do gráfico e as subidas viram colinas.
// O rótulo do pico mostra sempre o valor real.
function curvaMacia(valores: number[]) {
  const n = valores.length;
  if (n < 2) return null;
  const sigma = Math.max(0.75, n / 24);
  const suave = (t: number) => {
    let soma = 0;
    let pesos = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.exp(-((t - i) ** 2) / (2 * sigma * sigma));
      soma += valores[i] * w;
      pesos += w;
    }
    return soma / pesos;
  };
  const m = Math.max(48, n * 4);
  const amostras = Array.from({ length: m + 1 }, (_, k) => (k * (n - 1)) / m);
  const alturas = amostras.map(suave);
  const topo = Math.max(...alturas, 0);
  const y = (v: number) => BASE - (topo > 0 ? (v / topo) * 90 : 0);
  const x = (t: number) => X0 + (t * (X1 - X0)) / (n - 1);
  const p = amostras.map((t, k) => ({ x: x(t), y: y(alturas[k]) }));
  // Catmull-Rom para bezier: liga as amostras sem quina
  let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  for (let k = 0; k < p.length - 1; k++) {
    const a = p[Math.max(k - 1, 0)];
    const b = p[k];
    const c = p[k + 1];
    const e = p[Math.min(k + 2, p.length - 1)];
    d += ` C${(b.x + (c.x - a.x) / 6).toFixed(1)} ${(b.y + (c.y - a.y) / 6).toFixed(1)} ${(c.x - (e.x - b.x) / 6).toFixed(1)} ${(c.y - (e.y - b.y) / 6).toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
  }
  return { d, perto: (i: number) => ({ x: x(i), y: y(suave(i)) }), altura: suave, ultimo: p[p.length - 1] };
}

// número que sobe do zero ao valor ao abrir o cartão (o carregamento do protótipo)
function useContagem(valor: number, duracao = 2400, atraso = 450) {
  // null até montar: o servidor mostra o valor final (invisível), nunca um R$ 0,00 falso
  const [atual, setAtual] = useState<number | null>(null);
  useEffect(() => {
    let quadro = 0;
    const inicio = performance.now() + atraso;
    const passo = (agora: number) => {
      const t = Math.min(Math.max((agora - inicio) / duracao, 0), 1);
      setAtual(valor * (1 - Math.pow(1 - t, 3)));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, duracao, atraso]);
  return atual;
}

const pos = (x: number, y: number) => ({ left: `${(x / 3).toFixed(2)}%`, top: `${(y / 1.4).toFixed(2)}%` });
const semCentavos = (v: number) => formatBRL(v).replace(",00", "");
// número grande sem cortar centavos: diminui a fonte quando o valor é longo
const tamanhoTotal = (t: string) => (t.length > 12 ? "text-[32px] sm:text-[44px]" : t.length > 10 ? "text-[36px] sm:text-[48px]" : "text-[40px] sm:text-[52px]");
const tamanhoLucro = (t: string) => (t.length > 12 ? "text-[26px]" : t.length > 10 ? "text-[30px]" : "text-[34px]");

const TITULO_CARTAO: Record<Periodo, string> = { hoje: "Vendas hoje", semana: "Vendas em 7 dias", mes: "Vendas no mês" };

// Cartão principal: curva do período, ponto no pico e o total no centro
export function CartaoVendas({ nomeMes }: { nomeMes: string }) {
  const { periodo, dados } = usePeriodo();
  const id = useId();
  const valores = dados.serie.map((p) => p.valor);
  const curva = curvaMacia(valores);
  const maior = Math.max(...valores, 0);
  // o balão fica no topo do morro mais alto da curva e mostra o valor real daquele ponto
  let iPico = 0;
  if (curva) {
    valores.forEach((_, i) => {
      if (curva.altura(i) >= curva.altura(iPico)) iPico = i;
    });
  }
  const pico = curva && maior > 0 && valores[iPico] > 0 ? curva.perto(iPico) : null;
  const picoNoFim = iPico === valores.length - 1;
  const titulo = periodo === "mes" ? `Vendas em ${nomeMes}` : TITULO_CARTAO[periodo];

  return (
    <section className="cartao-vivo entra-cartao flex min-h-[360px] [animation-delay:0.15s] min-w-0 flex-col rounded-3xl p-[18px] lg:col-span-5 lg:row-span-2 lg:min-h-[400px]">
      <div className="relative z-10 flex items-center justify-between gap-2">
        <h2 className="text-[13px] text-vivo-muted">Vendas</h2>
        <Abas vivo />
      </div>
      {/* key: trocar de período desenha a curva de novo */}
      <div key={periodo} className="relative -mx-[18px] mt-4 h-[170px]">
        <div className="vivo-grade" aria-hidden="true" />
        {curva && (
          <svg viewBox="0 0 300 140" preserveAspectRatio="none" className="vivo-curva absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`${id}-sob`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="vivo-sob-1" />
                <stop offset="1" className="vivo-sob-2" />
              </linearGradient>
            </defs>
            <path d={`${curva.d} L${X1} 140 L${X0} 140z`} fill={`url(#${id}-sob)`} />
            <path d={curva.d} className="vivo-fio" />
          </svg>
        )}
        {pico && (
          <span className={`vivo-ponto ${pico.x > 250 ? "vivo-ponto-fim" : pico.x < 50 ? "vivo-ponto-inicio" : ""}`} style={pos(pico.x, pico.y)}>
            <b>{semCentavos(valores[iPico])}</b>
            <small>{dados.serie[iPico]?.rotulo}</small>
          </span>
        )}
        {curva && !picoNoFim && <span className="vivo-agora" style={pos(curva.ultimo.x, curva.ultimo.y)} aria-hidden="true" />}
        <span className="absolute bottom-0 left-[14px] text-[11px] text-vivo-muted">{dados.serie[0]?.rotulo}</span>
        <span className="absolute bottom-0 right-[14px] text-[11px] font-semibold text-brand-text">{periodo === "hoje" ? "agora" : "hoje"}</span>
      </div>
      <div className="relative z-10 mt-auto pb-6 text-center">
        <p className="text-[15px] text-vivo-ink">{titulo}</p>
        <p className={`${tamanhoTotal(formatBRL(dados.faturamento))} font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink`}>
          <TotalContando key={periodo} valor={dados.faturamento} />
        </p>
        <p className="mt-1 text-[13px] text-vivo-muted">
          {dados.qtd ? (
            <>
              {dados.qtd} {dados.qtd === 1 ? "venda" : "vendas"}
              {dados.ticketMedio !== null && <>, ticket médio {formatBRL(dados.ticketMedio)}</>}
            </>
          ) : (
            "Nenhuma venda ainda"
          )}
        </p>
      </div>
    </section>
  );
}

function PctContando({ valor }: { valor: number }) {
  const atual = useContagem(valor, 2200, 950);
  return <>{Math.round(atual ?? valor)}</>;
}

function TotalContando({ valor, atraso }: { valor: number; atraso?: number }) {
  const atual = useContagem(valor, 2400, atraso);
  return (
    <>
      <span aria-hidden="true" className={atual === null ? "invisible" : undefined}>
        {formatBRL(atual ?? valor)}
      </span>
      <span className="sr-only">{formatBRL(valor)}</span>
    </>
  );
}

const ROTULO_PERIODO: Record<Periodo, string> = { hoje: "Hoje", semana: "7 dias", mes: "Mês" };

// Lucro do período: meio arco com a margem e a divisão entre custo e lucro
export function CartaoLucro() {
  const { periodo, dados } = usePeriodo();
  const margem = dados.faturamento > 0 ? dados.lucro / dados.faturamento : 0;
  const arco = Math.round(Math.min(Math.max(margem, 0), 1) * 100);
  const custo = Math.max(dados.faturamento - dados.lucro, 0);
  const pctCusto = dados.faturamento > 0 ? Math.min((custo / dados.faturamento) * 100, 100) : 100;
  return (
    <section key={periodo} className="hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] [animation-delay:0.65s] lg:col-span-7">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Lucro</h2>
        <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">{ROTULO_PERIODO[periodo]}</span>
      </div>
      <div className="grid flex-1 items-center gap-4 sm:grid-cols-[210px_minmax(0,1fr)] sm:gap-7">
        <div className="relative mx-auto w-[200px] max-w-full">
          <svg viewBox="0 0 200 112" className="block w-full overflow-visible" role="img" aria-label={`Margem de ${Math.round(margem * 100)}%`}>
            <path d="M14 104 A86 86 0 0 1 186 104" className="vivo-riscos" />
            <path d="M28 104 A72 72 0 0 1 172 104" pathLength={100} className="vivo-arco-fundo" />
            {arco > 0 && <path d="M28 104 A72 72 0 0 1 172 104" pathLength={100} className="vivo-arco" style={{ strokeDasharray: `${arco} 100`, animationDelay: "0.95s" }} />}
          </svg>
          <div className="absolute inset-x-0 bottom-0 text-center">
            <b className="block text-[30px] leading-none tracking-tight text-ink">{margem < 0 ? "−" : ""}<PctContando valor={Math.abs(Math.round(margem * 100))} />%</b>
            <small className="text-[12px] text-ink-muted">de margem</small>
          </div>
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <p className={`${tamanhoLucro(formatBRL(Math.abs(dados.lucro)))} font-bold tracking-tight tabular-nums ${dados.lucro >= 0 ? "text-positive" : "text-danger"}`}>
            {dados.lucro < 0 ? "−" : ""}
            <TotalContando valor={Math.abs(dados.lucro)} atraso={950} />
          </p>
          <div className="mt-3 flex h-2.5 gap-[3px]" aria-hidden="true">
            <i className="vivo-barra-h block rounded-full bg-fill-strong" style={{ width: `${pctCusto}%` }} />
            {pctCusto < 100 && <i className="vivo-barra-h block flex-1 rounded-full bg-positive" />}
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-[12px] text-ink-muted">
            <span>Custo {formatBRL(custo)}</span>
            <span>Lucro {formatBRL(Math.max(dados.lucro, 0))}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface DiaVenda {
  data: string;
  dia: string;
  valor: number;
}

// Vendas por dia: cápsulas dos últimos 14 dias, melhor dia aceso, hoje marcado
export function VendasPorDia({ dias }: { dias: DiaVenda[] }) {
  const maior = Math.max(...dias.map((d) => d.valor), 0);
  const iMelhor = maior > 0 ? dias.findIndex((d) => d.valor === maior) : -1;
  const media = dias.length ? dias.reduce((s, d) => s + d.valor, 0) / dias.length : 0;
  return (
    <section className="hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] [animation-delay:0.4s] lg:col-span-7">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Vendas por dia</h2>
        <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">Média {semCentavos(media)} por dia</span>
      </div>
      <div
        className="flex min-h-[190px] flex-1 gap-1 pt-9 sm:gap-2"
        role="img"
        aria-label={`Vendas por dia. Melhor dia: ${iMelhor >= 0 ? formatBRL(maior) : "nenhum"}`}
      >
        {dias.map((d, i) => {
          const hoje = i === dias.length - 1;
          const melhor = i === iMelhor;
          const altura = d.valor > 0 ? Math.max(14, Math.round((d.valor / maior) * 100)) : 0;
          return (
            <div key={d.data} className="flex min-w-0 flex-1 flex-col items-center gap-2">
              <div className={`vivo-trilho ${hoje ? "vivo-trilho-hoje" : ""}`}>
                {altura > 0 && (
                  <div
                    className={`vivo-capsula ${melhor ? "vivo-capsula-melhor" : hoje ? "vivo-capsula-hoje" : ""}`}
                    style={{ height: `${altura}%` }}
                  >
                    {melhor && <span className={`vivo-balao ${i === 0 ? "vivo-balao-inicio" : i === dias.length - 1 ? "vivo-balao-fim" : ""}`}>{semCentavos(d.valor)}</span>}
                  </div>
                )}
              </div>
              <small className={`text-[11px] ${hoje ? "font-bold text-brand-text" : "text-ink-muted"}`}>{hoje ? "Hoje" : d.dia}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
