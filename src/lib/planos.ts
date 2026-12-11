// Planos do Marcon. Por enquanto há um plano pago só, cobrado por mês ou por ano; um plano maior
// entra quando existir algo a mais para entregar nele (equipe, subdomínio da vitrine).
//
// Os LIMITES são impostos pelo banco (função limites_do_plano, hoje na migration 0088) e o app
// lê o uso de lá (src/lib/uso.ts). Os números abaixo são só os textos da tela: ao mudar
// um limite, mude nos dois lugares.
import { EXTENSAO_PUBLICA } from "./extensao";

// enquanto a extensão não está pública, as linhas dela dizem "em breve"
const EM_BREVE = EXTENSAO_PUBLICA ? "" : " (em breve)";

// limites da extensão do WhatsApp no plano Marcon e no teste (os do grátis ficam em PLANO_GRATIS.limites)
export const LIMITES_ZAP_MARCON = { mensagens: 200, audios: 200, arquivos: 200, fluxos: 30 } as const;
export const PLANOS = {
  marcon: {
    nome: "Marcon",
    valor: 15.9, // mensal
    valorAnual: 149, // anual, cobrado de uma vez (decisão de 2026-10-24)
    // o pago ainda tem teto de 30 escritas com IA por mês: não dá para dizer "sem limite" de tudo
    resumo: "Vendas e produtos ilimitados.",
    inclui: [
      // na mesma ordem do plano grátis, para dar para comparar linha a linha; a vitrine, que só o
      // plano Marcon tem, vem por último. Sem "tudo do grátis": a lista já é completa.
      "Vendas e produtos ilimitados",
      "Até 10 fotos por produto",
      "Estoque, vendas a prazo e caixa",
      "Anúncios e lembrete de cobrança",
      "Até 3 versões de anúncio por produto",
      "30 anúncios com IA por mês",
      "Importar produtos, vendas e caixa",
      `Extensão do WhatsApp com ${LIMITES_ZAP_MARCON.fluxos} fluxos automáticos${EM_BREVE}`,
      "Vitrine com link pro seu WhatsApp",
    ],
  },
} as const;

export type PlanoId = keyof typeof PLANOS;

export const PLANO_PADRAO: PlanoId = "marcon";

// o que sobra depois do teste, para quem não assina
export const PLANO_GRATIS = {
  nome: "Grátis",
  limites: { vendasPorMes: 20, produtos: 30, fotosPorProduto: 3, iaPorMes: 10, anunciosPorProduto: 1, mensagens: 5, audios: 2, arquivos: 3, fluxos: 1 },
  inclui: [
    "Até 20 vendas por mês",
    "Até 30 produtos, com 3 fotos cada",
    "Estoque, vendas a prazo e caixa",
    "Anúncios e lembrete de cobrança",
    "1 versão de anúncio por produto",
    "10 anúncios com IA por mês",
    "Importar seus produtos",
    `Extensão com 5 mensagens, 2 áudios, 3 arquivos e 1 fluxo${EM_BREVE}`,
  ],
} as const;

// Ciclo de cobrança do plano Marcon. Fica na coluna assinaturas.ciclo (migration 0063).
export type Ciclo = "mensal" | "anual";

export const CICLOS: Record<Ciclo, { rotulo: string; valor: number; asaas: "MONTHLY" | "YEARLY"; sufixo: string; meses: number }> = {
  mensal: { rotulo: "Mensal", valor: PLANOS.marcon.valor, asaas: "MONTHLY", sufixo: "/mês", meses: 1 },
  anual: { rotulo: "Anual", valor: PLANOS.marcon.valorAnual, asaas: "YEARLY", sufixo: "/ano", meses: 12 },
};

export function ehCiclo(valor: unknown): valor is Ciclo {
  return valor === "mensal" || valor === "anual";
}

// assinaturas de antes da 0063 não têm ciclo: eram todas mensais
export function cicloDe(valor: unknown): Ciclo {
  return ehCiclo(valor) ? valor : "mensal";
}

const centavos = (n: number) => Math.round(n * 100) / 100;
// R$ 149 por ano = R$ 12,42 por mês
export const ANUAL_POR_MES = centavos(PLANOS.marcon.valorAnual / 12);
// 12 x R$ 15,90 = R$ 190,80; no anual paga R$ 149, o que equivale a 2,6 mensalidades de desconto.
// Dito em meses, arredondado pra cima: "quase 3 meses grátis" (nunca promete mais que o desconto real).
export const MESES_GRATIS_ANUAL = (() => {
  const meses = (PLANOS.marcon.valor * 12 - PLANOS.marcon.valorAnual) / PLANOS.marcon.valor;
  const n = Math.ceil(meses);
  const exato = Math.abs(meses - n) < 0.05;
  return `${exato ? "" : "quase "}${n} ${n === 1 ? "mês" : "meses"} grátis`;
})();

export function ehPlano(valor: unknown): valor is PlanoId {
  return typeof valor === "string" && valor in PLANOS;
}

// assinaturas antigas guardam ids de planos que deixaram de existir
export function nomeDoPlano(id: string | null | undefined) {
  return id && ehPlano(id) ? PLANOS[id].nome : PLANOS[PLANO_PADRAO].nome;
}

export const DIAS_DE_TESTE = 14;
