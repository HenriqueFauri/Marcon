import "server-only";
import { randomBytes } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { AnuncioReprovado, FORMATO, INSTRUCOES, limparSaida, montarPedido, type EntradaIA, type TextoAnuncio } from "@/lib/ia-anuncio-texto";

// Escrita de anúncio com IA (Claude). Só importar em código de servidor (actions):
// a chave nunca pode ir ao navegador. O pedido e a conferência do texto ficam em ia-anuncio-texto.ts.
export const MODELO_IA = "claude-sonnet-5-6";

export function iaDisponivel() {
  return !!process.env.ANTHROPIC_API_KEY;
}

// A IA respondeu e a chamada foi cobrada, mas o conteúdo não serve. Conta na cota: quem escolhe o conteúdo
// é quem pede, e devolver sempre deixaria repetir sem limite uma ficha feita para dar errado.
export class ErroCobrado extends Error {
  constructor(
    mensagem: string,
    readonly tokensEntrada: number,
    readonly tokensSaida: number,
  ) {
    super(mensagem);
  }
}

export interface SaidaIA extends TextoAnuncio {
  tokensEntrada: number;
  tokensSaida: number;
}

// A foto do app tem até 2048 px. Com 1092 px a IA enxerga o produto e o texto da embalagem,
// e cada foto custa cerca de um terço dos tokens.
const LADO_FOTO = 1092;

async function reduzirFoto(foto: Blob) {
  try {
    const jpeg = await sharp(Buffer.from(await foto.arrayBuffer()))
      .rotate()
      .resize(LADO_FOTO, LADO_FOTO, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return jpeg.toString("base64");
  } catch (e) {
    console.error("[ia-anuncio] foto ignorada", e);
    return null; // foto que não abre não impede o anúncio
  }
}

export async function escreverAnuncioComIA(e: EntradaIA, fotos: Blob[]): Promise<SaidaIA> {
  const imagens = (await Promise.all(fotos.map(reduzirFoto))).filter((f): f is string => f !== null);
  const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
  const resposta = await client.messages.create({
    model: MODELO_IA,
    max_tokens: 8000, // o raciocínio da IA conta aqui dentro
    system: INSTRUCOES,
    output_config: { effort: "medium", format: FORMATO },
    messages: [
      {
        role: "user",
        content: [
          ...imagens.map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
          { type: "text" as const, text: montarPedido(e, randomBytes(8).toString("hex"), imagens.length) },
        ],
      },
    ],
  });

  const { input_tokens: tokensEntrada, output_tokens: tokensSaida } = resposta.usage;
  const cobrado = (mensagem: string) => new ErroCobrado(`${mensagem} Esta tentativa contou no mês.`, tokensEntrada, tokensSaida);
  if (resposta.stop_reason === "refusal") throw cobrado("A IA não quis escrever este anúncio. Confira os dados do produto.");
  if (resposta.stop_reason === "max_tokens") throw cobrado("O texto ficou grande demais. Encurte a descrição do fornecedor.");
  // qualquer outro motivo (ex.: saída fora do formato) não traz um JSON confiável
  if (resposta.stop_reason !== "end_turn") throw new Error("A IA não terminou o texto. Tente de novo.");

  const bloco = resposta.content.findLast((b) => b.type === "text");
  if (!bloco || bloco.type !== "text") throw new Error("A IA não devolveu texto. Tente de novo.");
  let dados: TextoAnuncio;
  try {
    dados = JSON.parse(bloco.text) as TextoAnuncio;
  } catch {
    throw new Error("A IA devolveu um texto quebrado. Tente de novo.");
  }

  try {
    return { ...limparSaida(dados, e), tokensEntrada, tokensSaida };
  } catch (erro) {
    if (erro instanceof AnuncioReprovado) throw cobrado(erro.message);
    throw erro;
  }
}
