// Regras puras da nova venda, sem import: usadas pela tela (venda-form.tsx) e pela ação que grava (actions.ts).

// O que aparece na lista enquanto a pessoa ainda não cadastrou os próprios (Configurações).
export const FORMAS_SUGERIDAS = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Transferência"];
export const CANAIS_SUGERIDOS = ["Facebook Marketplace", "OLX", "WhatsApp", "Instagram", "Mercado Livre", "Vitrine"];

// "Marketplace" cadastrado já cobre a sugestão "Facebook Marketplace" (e vice-versa).
export function sugestoesExtras(opcoes: { nome: string }[], sugestoes: readonly string[]): string[] {
  const cadastrados = new Set(opcoes.map((o) => o.nome.trim().toLowerCase()));
  return sugestoes.filter((n) => {
    const x = n.toLowerCase();
    return ![...cadastrados].some((c) => c === x || c.includes(x) || x.includes(c));
  });
}

// Campo de dinheiro: só dígitos, que entram como centavos (1 → 0,01; 12 → 0,12; 125 → 1,25).
export function mascaraDinheiro(digitado: string): string {
  const digitos = digitado.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  return digitos ? (Number(digitos) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

export function somarMeses(dataISO: string, meses: number): string {
  const [a, m, d] = dataISO.split("-").map(Number);
  const alvo = new Date(a, m - 1 + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimoDia));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ehUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}
