"use client";

import { useId, useRef, useState } from "react";
import { ligarPontos, suavizarSaldo } from "@/lib/curva";
import type { SerieEstoque } from "@/lib/movimento-estoque";

const TOPO = 34;
const BASE = 118;
const X0 = 8;
const X1 = 286;

const diaMes = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

// O estoque nos últimos 30 dias, em curva arredondada como a das Vendas no Início. As compras ficam
// marcadas; passar o mouse ou o dedo mostra o saldo de verdade daquele dia (a curva é só o desenho).
export function CurvaEstoque({ serie, unidade }: { serie: SerieEstoque; unidade: string }) {
  const id = useId();
  const area = useRef<HTMLDivElement>(null);
  const [sonda, setSonda] = useState<number | null>(null);
  const valores = serie.dias.map((d) => d.saldo);
  const ultimo = valores.length - 1;
  const altura = suavizarSaldo(valores);
  const x = (t: number) => X0 + (t * (X1 - X0)) / ultimo;
  const passos = ultimo * 3;
  const amostras = Array.from({ length: passos + 1 }, (_, k) => {
    const t = (k * ultimo) / passos;
    return { t, v: altura(t) };
  });
  const maior = Math.max(...amostras.map((a) => a.v), 1);
  const menor = Math.min(...amostras.map((a) => a.v), 0);
  const y = (v: number) => BASE - ((v - menor) / (maior - menor)) * (BASE - TOPO);
  const d = ligarPontos(amostras.map((a) => ({ x: x(a.t), y: y(a.v) })));
  const lugar = (t: number) => ({ left: `${(x(t) / 3).toFixed(2)}%`, top: `${(y(altura(t)) / 1.4).toFixed(2)}%` });

  function mirar(clientX: number) {
    const r = area.current?.getBoundingClientRect();
    if (!r) return;
    const t = ((((clientX - r.left) / r.width) * 300 - X0) / (X1 - X0)) * ultimo;
    setSonda(Math.min(Math.max(Math.round(t), 0), ultimo));
  }
  const saldo = (n: number) => (n < 0 ? `${n === -1 ? "faltou" : "faltaram"} ${-n}` : `${n} ${unidade}`);
  const borda = sonda === null ? "" : x(sonda) > 250 ? "vivo-ponto-fim" : x(sonda) < 50 ? "vivo-ponto-inicio" : "";

  return (
    <div
      ref={area}
      onPointerMove={(e) => mirar(e.clientX)}
      onPointerDown={(e) => mirar(e.clientX)}
      onPointerLeave={() => setSonda(null)}
      onPointerCancel={() => setSonda(null)}
      className="vivo-rapido relative -mx-5 mt-2 h-[170px] touch-pan-y sm:h-[200px]"
    >
      <svg
        viewBox="0 0 300 140"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Estoque nos últimos 30 dias: de ${valores[0]} para ${valores[ultimo]}`}
        className="vivo-curva absolute inset-0 h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id={`${id}-sob`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="vivo-sob-1" />
            <stop offset="1" className="vivo-sob-2" />
          </linearGradient>
        </defs>
        <path d={`M0 ${y(amostras[0].v)} L${d.slice(1)} L300 ${y(amostras[passos].v)} L300 140 L0 140z`} fill={`url(#${id}-sob)`} />
        <path d={d} className="vivo-fio" />
      </svg>
      {sonda === null &&
        serie.compras.map((c) => (
          <span key={c.dia} style={lugar(c.dia)} className="vivo-compra" aria-hidden="true">
            <small>+{c.quantidade}</small>
          </span>
        ))}
      {sonda === null ? (
        <span className="vivo-agora" style={lugar(ultimo)} aria-hidden="true" />
      ) : (
        <>
          <span className="vivo-guia" style={{ left: lugar(sonda).left }} aria-hidden="true" />
          <span className={`vivo-ponto vivo-sonda ${borda}`} style={lugar(sonda)} aria-hidden="true">
            <b>
              {diaMes(serie.dias[sonda].data)}, {saldo(valores[sonda])}
            </b>
          </span>
        </>
      )}
      <span className="absolute bottom-1.5 left-5 z-10 text-[11px] text-vivo-muted">{diaMes(serie.dias[0].data)}</span>
      <span className="absolute bottom-1.5 right-5 z-10 text-[11px] font-semibold text-brand-text">hoje</span>
    </div>
  );
}
