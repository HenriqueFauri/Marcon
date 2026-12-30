// Publicar pelo Muse: tipos e textos que a tela e o conector usam. Sem imports de servidor.
import { ESTADOS } from "./ia-perguntas";

// Condição do produto, guardada no anúncio: os mesmos ids do anúncio com IA. O banco (0093) aceita só estes.
export const CONDICOES_MUSE = ESTADOS;
export type CondicaoMuse = (typeof ESTADOS)[number]["id"];
export const limparCondicao = (c: unknown): CondicaoMuse | null => ESTADOS.find((e) => e.id === c)?.id ?? null;

export const CAMINHO_CONECTOR = "/api/muse";

export type StatusMuse = "nao_marcado" | "pendente" | "publicado";

export interface VersaoNoMuse {
  anuncioId: string;
  produtoId: string;
  produtoNome: string;
  rotulo: string | null;
  titulo: string | null;
  preco: number;
  totalFotos: number;
  status: StatusMuse;
  condicao: CondicaoMuse | null;
  link: string | null;
  marcadoEm: string | null;
  entregueEm: string | null; // o Muse já leu este item
  publicadoEm: string | null;
  problemas: string[]; // vazio = pode ir
}

export interface ConexaoMuse {
  url: string;
  chave: { prefixo: string; criadaEm: string; ultimoUsoEm: string | null } | null;
  mensagemParaConectar: string;
  mensagemParaPublicar: string;
}

// O que o revendedor manda ao Muse uma vez. A chave fica fora: ela vai na tela segura de credenciais do Muse.
export function mensagemParaConectar(url: string) {
  return [
    "Crie um conector personalizado chamado UseMarcon.",
    `É um servidor MCP remoto, transporte Streamable HTTP, no endereço ${url}`,
    "A autenticação é uma chave fixa no cabeçalho Authorization: Bearer. Peça a chave pela tela segura de credenciais, nunca aqui no chat.",
    "Depois de conectar, só liste as ferramentas. Não leia a fila nem publique nada ainda.",
  ].join("\n");
}

export const MENSAGEM_PARA_PUBLICAR = [
  "Consulte a fila do UseMarcon.",
  "Publique cada item no Marketplace com o título, a descrição, o preço, a condição e as fotos exatamente como vieram, pedindo minha confirmação.",
  "Depois de publicar, registre o link no UseMarcon.",
  "Se o item já tiver sido entregue antes, confira nos meus anúncios antes de publicar para não duplicar.",
].join("\n");
