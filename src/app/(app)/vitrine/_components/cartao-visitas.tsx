"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { X0, X1, curvaMacia } from "@/lib/curva";
import { formatBRL } from "@/lib/format";

export interface DiaDaLoja {
  dia: string; // AAAA-MM-DD
  visitas: number;
  pedidos: number;
  valor: number;
}

const DIAS = [7, 30] as const;
const pos = (x: number, y: number) => ({ left: `${(x / 3).toFixed(2)}%`, top: `${(y / 1.4).toFixed(2)}%` });
const data = (dia: string, curto: boolean) =>
  new Intl.DateTimeFormat("pt-BR", { ...(curto ? { weekday: "short" } : { day: "numeric", month: "short" }), timeZone: "UTC" })
    .format(new Date(`${dia}T12:00:00Z`))
    .replace(/\./g, "")
    .replace(" de ", " ");
const visitasDe = (n: number) => `${n} ${n === 1 ? "visita" : "visitas"}`;

// Cartão principal da Vitrine: curva de visitas, ponto no pico (ou onde o dedo está) e o total.
export function CartaoVisitas({ dias }: { dias: DiaDaLoja[] }) {
  const id = useId();
  const area = useRef<HTMLDivElement>(null);
  const [periodo, setPeriodo] = useState<(typeof DIAS)[number]>(30);
  const [sonda, setSonda] = useState<number | null>(null);
  const serie = dias.slice(-periodo);
  const valores = serie.map((d) => d.visitas);
  const curva = curvaMacia(valores);
  const total = valores.reduce((s, v) => s + v, 0);
  const pedidos = serie.reduce((s, d) => s + d.pedidos, 0);
  const valor = serie.reduce((s, d) => s + d.valor, 0);

  let pico = 0;
  if (curva) valores.forEach((_, i) => curva.altura(i) >= curva.altura(pico) && (pico = i));
  const marcado = sonda !== null && sonda < serie.length ? sonda : valores[pico] > 0 ? pico : null;
  const ponto = curva && marcado !== null ? curva.perto(marcado) : null;

  function mirar(clientX: number) {
    const el = area.current;
    if (!el || serie.length < 2) return;
    const r = el.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * 300;
    setSonda(Math.min(Math.max(Math.round(((x - X0) / (X1 - X0)) * (serie.length - 1)), 0), serie.length - 1));
  }

  return (
    <section className="cartao-vivo entra-cartao flex min-h-[360px] min-w-0 flex-col rounded-3xl p-[18px] lg:col-span-7 lg:row-span-2 lg:min-h-[400px]">
      <div className="relative z-10 flex items-center justify-between gap-2">
        <h2 className="text-[13px] text-vivo-muted">Visitas na loja</h2>
        <div role="group" aria-label="Período" className="vivo-abas flex gap-0.5 rounded-full p-[3px]">
          {DIAS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={periodo === d}
              onClick={() => {
                setPeriodo(d);
                setSonda(null);
              }}
              className={`rounded-full px-3.5 py-1 text-[12px] ${periodo === d ? "vivo-aba-ativa font-semibold" : "text-vivo-ink"}`}
            >
              {d} dias
            </button>
          ))}
        </div>
      </div>
      {/* key: trocar de período desenha a curva de novo */}
      <div
        key={periodo}
        ref={area}
        onPointerMove={(e) => mirar(e.clientX)}
        onPointerDown={(e) => mirar(e.clientX)}
        onPointerLeave={() => setSonda(null)}
        onPointerCancel={() => setSonda(null)}
        className="relative -mx-[18px] mt-4 h-[180px] touch-pan-y lg:h-[240px]"
      >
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
        {ponto && marcado !== null && (
          <span className={`vivo-ponto ${ponto.x > 220 ? "vivo-ponto-fim" : ponto.x < 80 ? "vivo-ponto-inicio" : ""}`} style={pos(ponto.x, ponto.y)} aria-hidden="true">
            <b>
              {visitasDe(valores[marcado])}, {data(serie[marcado].dia, periodo === 7)}
            </b>
          </span>
        )}
      </div>
      <div className="relative z-10 mt-auto pb-6 text-center">
        <p className="text-[15px] text-vivo-ink">Visitas em {periodo} dias</p>
        <p className="text-[40px] font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink sm:text-[52px]">{total}</p>
        <p className="mt-1 text-[13px] text-vivo-muted">
          {pedidos === 0 ? "Nenhum pedido no período" : `${pedidos} ${pedidos === 1 ? "pedido" : "pedidos"}, ${formatBRL(valor)} pela vitrine`}
        </p>
      </div>
    </section>
  );
}

// Loja sem visitas (ou fora do ar): o mesmo cartão vivo, com o convite no lugar dos zeros.
export function CartaoConvite({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="cartao-vivo entra-cartao flex min-h-[360px] min-w-0 flex-col rounded-3xl p-[18px] lg:col-span-7 lg:row-span-2 lg:min-h-[400px]">
      <h2 className="relative z-10 text-[13px] text-vivo-muted">Sua loja</h2>
      <div className="relative -mx-[18px] mt-4 h-[150px] lg:h-[210px]" aria-hidden="true">
        <div className="vivo-grade" />
        <svg viewBox="0 0 300 140" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <path d="M14 118C70 118 85 98 140 100S225 78 286 40" className="vivo-fio opacity-70" strokeDasharray="6 8" />
        </svg>
      </div>
      <div className="relative z-10 mt-auto pb-5 text-center">
        <p className="text-[26px] font-bold leading-tight tracking-tight text-vivo-ink">{titulo}</p>
        <p className="mx-auto mt-1 max-w-sm text-[14px] text-vivo-muted">{texto}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>
      </div>
    </section>
  );
}
