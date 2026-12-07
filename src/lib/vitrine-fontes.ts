// Fontes que o lojista pode escolher (coluna vitrines.fonte, migrations 0084 e 0087).
// "classe" é aplicada na raiz da loja; as famílias estão em app/loja/fontes.ts e globals.css.

export const FONTES_DA_LOJA = [
  { valor: "padrao", nome: "Moderna", resumo: "Limpa e discreta", classe: "" },
  { valor: "geometrica", nome: "Geométrica", resumo: "Redonda e atual", classe: "fonte-geometrica" },
  { valor: "amigavel", nome: "Amigável", resumo: "Leve e simpática", classe: "fonte-amigavel" },
  { valor: "marcante", nome: "Marcante", resumo: "Firme, boa para oferta", classe: "fonte-marcante" },
  { valor: "digital", nome: "Digital", resumo: "Cara de tecnologia", classe: "fonte-digital" },
  { valor: "classica", nome: "Clássica", resumo: "Letra de livro", classe: "fonte-classica" },
  { valor: "elegante", nome: "Elegante", resumo: "Títulos de revista", classe: "fonte-elegante" },
  { valor: "serif", nome: "Editorial", resumo: "Serifa tradicional", classe: "font-serif" },
  { valor: "mono", nome: "Técnica", resumo: "Letra de máquina", classe: "font-mono" },
] as const;

export type FonteVitrine = (typeof FONTES_DA_LOJA)[number]["valor"];

export function normalizarFonte(bruto: unknown): FonteVitrine {
  return FONTES_DA_LOJA.find((f) => f.valor === bruto)?.valor ?? "padrao";
}

export const classeDaFonte = (bruto: unknown) => FONTES_DA_LOJA.find((f) => f.valor === bruto)?.classe ?? "";
