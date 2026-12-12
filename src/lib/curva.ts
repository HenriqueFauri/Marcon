// Curvas dos gráficos do app: sempre arredondadas (pedido do dono), nunca em degrau.

export interface Ponto {
  x: number;
  y: number;
}

// Catmull-Rom para bezier: liga os pontos sem quina
export function ligarPontos(p: Ponto[]) {
  let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  for (let k = 0; k < p.length - 1; k++) {
    const a = p[Math.max(k - 1, 0)];
    const b = p[k];
    const c = p[k + 1];
    const e = p[Math.min(k + 2, p.length - 1)];
    d += ` C${(b.x + (c.x - a.x) / 6).toFixed(1)} ${(b.y + (c.y - a.y) / 6).toFixed(1)} ${(c.x - (e.x - b.x) / 6).toFixed(1)} ${(c.y - (e.y - b.y) / 6).toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
  }
  return d;
}

// Suaviza uma série de saldos (o estoque muda em degraus) com média gaussiana, sem mexer nas pontas:
// o começo e o fim continuam no valor de verdade.
export function suavizarSaldo(valores: number[], sigma = 1.5) {
  const n = valores.length;
  const media = (t: number) => {
    let soma = 0;
    let pesos = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.exp(-((t - i) ** 2) / (2 * sigma * sigma));
      soma += valores[i] * w;
      pesos += w;
    }
    return soma / pesos;
  };
  const inicio = valores[0] - media(0);
  const fim = valores[n - 1] - media(n - 1);
  return (t: number) => media(t) + inicio * Math.exp(-t / sigma) + fim * Math.exp(-(n - 1 - t) / sigma);
}

// Moldura dos gráficos dos cartões vivos (viewBox 300 x 140)
export const X0 = 14;
export const X1 = 286;
export const BASE = 118;

// curva bem arredondada (pedido do dono): suaviza os pontos com média gaussiana normalizada e
// reescala pelo próprio topo, assim o pico encosta no alto do gráfico e as subidas viram colinas.
// O rótulo do pico mostra sempre o valor real.
export function curvaMacia(valores: number[]) {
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
  return { d: ligarPontos(p), perto: (i: number) => ({ x: x(i), y: y(suave(i)) }), altura: suave, ultimo: p[p.length - 1] };
}
