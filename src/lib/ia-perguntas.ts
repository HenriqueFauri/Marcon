// Perguntas rápidas antes de escrever o anúncio com IA. O que o vendedor responde aqui vira
// fato no texto; o que ele deixa em branco a IA não diz. Sem imports de servidor: a tela e a action usam.

export const ESTADOS = [
  { id: "novo_caixa", rotulo: "Novo, na caixa", curto: "Novo na caixa" },
  { id: "novo", rotulo: "Novo, sem caixa", curto: "Novo" },
  { id: "seminovo", rotulo: "Seminovo, sem marcas de uso", curto: "Seminovo" },
  { id: "usado_bom", rotulo: "Usado, em bom estado", curto: "Usado, bom estado" },
  { id: "usado_marcas", rotulo: "Usado, com marcas de uso", curto: "Usado com marcas" },
] as const;

export const ENTREGAS = [
  { id: "retirada", rotulo: "Só retirada em mãos", curto: "Só retirada" },
  { id: "entrega", rotulo: "Só entrega (combinar)", curto: "Só entrega" },
  { id: "ambos", rotulo: "Retirada em mãos ou combinar entrega", curto: "Retirada ou entrega" },
] as const;

// Jeito do texto. No automático a IA escolhe pelo produto.
export const TIPOS_TEXTO = [
  { id: "auto", rotulo: "Auto" },
  { id: "curto", rotulo: "Curto" },
  { id: "completo", rotulo: "Longo" },
  { id: "conversa", rotulo: "Conversa" },
] as const;
export type TipoTexto = (typeof TIPOS_TEXTO)[number]["id"];

// Mudanças de um toque no texto que já está na tela. É uma lista fechada de propósito: pedido livre
// seria uma porta para a IA receber ordem escondida em texto colado.
export const AJUSTES = [
  { id: "curto", rotulo: "Mais curto" },
  { id: "detalhes", rotulo: "Mais detalhado" },
  { id: "comeco", rotulo: "Outro começo" },
  { id: "simples", rotulo: "Mais simples" },
] as const;
export type AjusteTexto = (typeof AJUSTES)[number]["id"];

export interface PerguntasIA {
  estado: string; // id de ESTADOS, ou "" se o vendedor não quis dizer
  entrega: string; // id de ENTREGAS, ou ""
  acompanha: string; // o que vem junto (cabo, caixa, divisor...)
  dica: string; // informações do produto com as palavras do vendedor (descrição do fornecedor colada, anotações)
  garantia: boolean;
}

export const PERGUNTAS_VAZIAS: PerguntasIA = { estado: "", entrega: "", acompanha: "", dica: "", garantia: false };

export const LIMITE_ACOMPANHA = 150;
export const LIMITE_DICA = 5000;

// Servidor: não confia no que veio da tela. Valor desconhecido vira "não informado".
export function limparPerguntas(p: PerguntasIA): PerguntasIA {
  return {
    estado: ESTADOS.some((e) => e.id === p.estado) ? p.estado : "",
    entrega: ENTREGAS.some((e) => e.id === p.entrega) ? p.entrega : "",
    acompanha: String(p.acompanha ?? "").trim().slice(0, LIMITE_ACOMPANHA),
    dica: String(p.dica ?? "").trim().slice(0, LIMITE_DICA),
    garantia: p.garantia === true,
  };
}

export const limparTipo = (t: unknown): TipoTexto => TIPOS_TEXTO.find((x) => x.id === t)?.id ?? "auto";
export const limparAjuste = (a: unknown): AjusteTexto | null => AJUSTES.find((x) => x.id === a)?.id ?? null;

export function rotuloDoEstado(id: string) {
  return ESTADOS.find((e) => e.id === id)?.rotulo ?? null;
}

export function rotuloDaEntrega(id: string) {
  return ENTREGAS.find((e) => e.id === id)?.rotulo ?? null;
}
