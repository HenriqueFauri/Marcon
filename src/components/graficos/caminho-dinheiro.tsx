"use client";

import { useId, useState, type CSSProperties } from "react";
import { formatBRL } from "@/lib/format";

// O caminho do dinheiro: o vendido entra à esquerda e se divide em fitas. A largura da fita é o valor.
// No prejuízo, a parte que o vendido não cobriu entra embaixo, em vermelho.

const ALTURA = 312;
const BARRA = 170; // altura do total
const VAGA = 46; // espaço mínimo do rótulo
const L = 600;

export function CaminhoDoDinheiro({ vendido, custo, despesas, gastos }: { vendido: number; custo: number; despesas: number; gastos: number }) {
  const id = useId();
  const [foco, setFoco] = useState<string | null>(null);
  const sobrou = vendido - custo - despesas - gastos;
  const faltou = sobrou < -0.005 ? -sobrou : 0;
  const destinos = [
    { nome: "Sobrou", valor: Math.max(sobrou, 0) },
    { nome: "Custo dos produtos", valor: custo },
    { nome: "Despesas", valor: despesas },
    { nome: "Gastos das vendas", valor: gastos },
  ].filter((d) => d.valor > 0.005);
  const total = destinos.reduce((s, d) => s + d.valor, 0);
  if (total <= 0) return null;

  const px = (v: number) => (v / total) * BARRA;
  const topo = (ALTURA - BARRA) / 2;
  const vagas = destinos.map((d) => Math.max(px(d.valor), VAGA));
  const folga = destinos.length > 1 ? (ALTURA - vagas.reduce((a, b) => a + b, 0)) / (destinos.length - 1) : 0;
  const corte = total - faltou; // daqui para baixo é o que o vendido não cobriu

  const fitas = destinos.map((d, i) => {
    const antes = destinos.slice(0, i).reduce((s, x) => s + x.valor, 0);
    const meio = destinos.length > 1 ? vagas.slice(0, i).reduce((a, b) => a + b, 0) + folga * i + vagas[i] / 2 : ALTURA / 2;
    const chegada = meio - px(d.valor) / 2;
    const coberto = Math.min(Math.max(corte - antes, 0), d.valor);
    const pedaco = (de: number, ate: number, falta: boolean) => {
      const a = topo + px(antes + de);
      const b = topo + px(antes + ate);
      const e = chegada + px(de);
      const f = chegada + px(ate);
      const k = L / 2;
      return { falta, d: `M0 ${a}C${k} ${a} ${k} ${e} ${L} ${e}L${L} ${f}C${k} ${f} ${k} ${b} 0 ${b}Z` };
    };
    return {
      ...d,
      meio,
      altura: px(d.valor),
      pedacos: [...(coberto > 0.005 ? [pedaco(0, coberto, false)] : []), ...(d.valor - coberto > 0.005 ? [pedaco(coberto, d.valor, true)] : [])],
    };
  });
  const apagada = (nome: string) => (foco && foco !== nome ? "opacity-25" : "");

  return (
    // no celular o rótulo do vendido fica no canto, longe da fita que sobe; no computador, colado na barra
    <div className="relative flex min-w-0" style={{ height: ALTURA, "--borda": `${ALTURA - topo + 6}px` } as CSSProperties} onPointerLeave={() => setFoco(null)}>
      <div className="pointer-events-none absolute left-0 top-1 z-10 whitespace-nowrap lg:bottom-(--borda) lg:top-auto">
        <span className="block text-[13px] leading-tight text-ink-muted">Vendido</span>
        <b className="block text-[15px] leading-tight tabular-nums text-ink lg:text-[17px]">{formatBRL(vendido)}</b>
      </div>
      {faltou > 0 && (
        <div className="pointer-events-none absolute bottom-1 left-0 z-10 whitespace-nowrap lg:bottom-auto lg:top-(--borda)">
          <span className="block text-[13px] leading-tight text-ink-muted">Faltou</span>
          <b className="block text-[15px] leading-tight tabular-nums text-danger lg:text-[17px]">{formatBRL(faltou)}</b>
        </div>
      )}
      <div aria-hidden="true" className="flex w-2.5 shrink-0 flex-col self-center overflow-hidden rounded-full" style={{ height: BARRA }}>
        <span className="bg-ink" style={{ flex: `${corte} 0 0px` }} />
        {faltou > 0 && <span className="bg-danger" style={{ flex: `${faltou} 0 0px` }} />}
      </div>
      <svg viewBox={`0 0 ${L} ${ALTURA}`} preserveAspectRatio="none" className="h-full min-w-0 flex-1" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-s`}>
            <stop offset="0" className="rio-sobra-1" />
            <stop offset="1" className="rio-sobra-2" />
          </linearGradient>
          <linearGradient id={`${id}-c`}>
            <stop offset="0" className="rio-custo-1" />
            <stop offset="1" className="rio-custo-2" />
          </linearGradient>
          <linearGradient id={`${id}-f`}>
            <stop offset="0" className="rio-falta-1" />
            <stop offset="1" className="rio-falta-2" />
          </linearGradient>
        </defs>
        {fitas.map((f) => (
          <g key={f.nome} className={`transition-opacity ${apagada(f.nome)}`} onPointerEnter={() => setFoco(f.nome)} onPointerDown={() => setFoco(f.nome)}>
            {f.pedacos.map((p) => (
              <path key={p.d} d={p.d} fill={`url(#${id}-${p.falta ? "f" : f.nome === "Sobrou" ? "s" : "c"})`} />
            ))}
          </g>
        ))}
      </svg>
      <ul className="relative w-[136px] shrink-0 lg:w-[168px]">
        {fitas.map((f) => (
          <li
            key={f.nome}
            className={`absolute inset-x-0 -translate-y-1/2 pl-3 transition-opacity ${apagada(f.nome)}`}
            style={{ top: f.meio }}
            onPointerEnter={() => setFoco(f.nome)}
            onPointerDown={() => setFoco(f.nome)}
          >
            <span
              aria-hidden="true"
              className={`absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-full ${f.nome === "Sobrou" ? "bg-brand" : "bg-line-strong"}`}
              style={{ height: Math.max(f.altura, 2) }}
            />
            <span className="block text-[13px] leading-tight text-ink-muted">{f.nome}</span>
            <b className={`block whitespace-nowrap leading-tight tabular-nums ${f.nome === "Sobrou" ? "text-[16px] text-brand-text lg:text-[19px]" : "text-[15px] text-ink lg:text-[17px]"}`}>
              {formatBRL(f.valor)}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}
