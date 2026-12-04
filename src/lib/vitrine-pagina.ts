// Página da loja (coluna vitrines.pagina, migration 0085): modelo, ordem das seções e o texto das
// seções novas. O banco guarda um JSON que o dono pode gravar direto pela API, então tudo que lê
// passa por normalizarPagina: formato estranho vira o padrão, nunca quebra a loja.

export type ModeloPagina = "catalogo" | "completa";
export type SecaoMovel = "destaques" | "produtos" | "sobre" | "confianca";
export type SecaoOcultavel = "capa" | "destaques" | "sobre" | "confianca";

export const SECOES_MOVEIS: SecaoMovel[] = ["destaques", "produtos", "sobre", "confianca"];
const OCULTAVEIS: SecaoOcultavel[] = ["capa", "destaques", "sobre", "confianca"];

export const NOMES_DAS_SECOES: Record<SecaoMovel | "capa", string> = {
  capa: "Capa",
  destaques: "Destaques",
  produtos: "Produtos",
  sobre: "Sobre a loja",
  confianca: "Por que comprar aqui",
};

export const SOBRE_LIMITES = { texto: 600, regiao: 80, envio: 160, trocas: 300 } as const;
export const DIFERENCIAIS_MAX = 3;
export const DIFERENCIAL_TITULO_MAX = 40;
export const DIFERENCIAL_TEXTO_MAX = 100;
export const SUGESTOES_DE_DIFERENCIAL = ["Entrega rápida", "Pagamento na entrega", "Garantia"];

export interface SobreALoja {
  texto: string;
  regiao: string;
  envio: string;
  trocas: string;
}

export interface Diferencial {
  titulo: string;
  texto: string;
}

export interface Pagina {
  modelo: ModeloPagina;
  ordem: SecaoMovel[];
  ocultas: SecaoOcultavel[];
  sobre: SobreALoja;
  diferenciais: Diferencial[];
  facebook: string;
  tiktok: string;
}

const objeto = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const frase = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// aceita "@loja", "loja" ou o endereço do perfil; o que não for um usuário válido vira ""
export function usuarioDoFacebook(bruto: string) {
  const u = bruto
    .trim()
    .replace(/^(https?:\/\/)?((www|m)\.)?(facebook|fb)\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  // link de compartilhar, de grupo ou de outro site não é o usuário da página
  const outroEndereco = /^(share|pages|people|groups|profile\.php)$|\.com(\.br)?$/i.test(u);
  return /^[A-Za-z0-9.]{1,50}$/.test(u) && !outroEndereco ? u : "";
}

export function usuarioDoTiktok(bruto: string) {
  const u = bruto
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?tiktok\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  return /^[A-Za-z0-9._]{1,24}$/.test(u) && !/\.com(\.br)?$/i.test(u) ? u : "";
}

export function normalizarPagina(bruto: unknown): Pagina {
  const p = objeto(bruto);
  const sobre = objeto(p.sobre);
  const ordem = [...new Set(lista(p.ordem))].filter((s): s is SecaoMovel => SECOES_MOVEIS.includes(s as SecaoMovel));
  return {
    modelo: p.modelo === "completa" ? "completa" : "catalogo",
    // seção que faltar entra no fim, na ordem padrão
    ordem: [...ordem, ...SECOES_MOVEIS.filter((s) => !ordem.includes(s))],
    ocultas: OCULTAVEIS.filter((s) => lista(p.ocultas).includes(s)),
    sobre: {
      texto: frase(sobre.texto, SOBRE_LIMITES.texto),
      regiao: frase(sobre.regiao, SOBRE_LIMITES.regiao),
      envio: frase(sobre.envio, SOBRE_LIMITES.envio),
      trocas: frase(sobre.trocas, SOBRE_LIMITES.trocas),
    },
    // sem título, o diferencial não existe
    diferenciais: lista(p.diferenciais)
      .map((d) => ({
        titulo: frase(objeto(d).titulo, DIFERENCIAL_TITULO_MAX),
        texto: frase(objeto(d).texto, DIFERENCIAL_TEXTO_MAX),
      }))
      .filter((d) => d.titulo)
      .slice(0, DIFERENCIAIS_MAX),
    facebook: usuarioDoFacebook(frase(p.facebook, 200)),
    tiktok: usuarioDoTiktok(frase(p.tiktok, 200)),
  };
}

// troca a seção de lugar com a vizinha (direcao -1 sobe, 1 desce)
export function moverSecao(ordem: SecaoMovel[], secao: SecaoMovel, direcao: -1 | 1) {
  const de = ordem.indexOf(secao);
  const para = de + direcao;
  if (de < 0 || para < 0 || para >= ordem.length) return ordem;
  const nova = [...ordem];
  [nova[de], nova[para]] = [nova[para], nova[de]];
  return nova;
}
