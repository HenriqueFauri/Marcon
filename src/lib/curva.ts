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
