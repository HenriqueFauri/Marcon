// Servidor MCP mínimo (Streamable HTTP, sem sessão e sem SSE) do conector do Muse: só ferramentas, resposta
// sempre em JSON. Usa o aperto de mão "initialize"; cliente que só fala uma revisão mais nova recebe 400 no
// cabeçalho de versão e volta para o initialize. Sem imports de servidor: quem lê o banco é a rota.
import { ESTADOS } from "./ia-perguntas";

export const VERSOES_MCP = ["2025-11-25", "2025-06-18", "2025-03-26"];

// condição do jeito que o Marketplace pergunta
const CONDICAO_MARKETPLACE: Record<string, string> = {
  novo_caixa: "Novo",
  novo: "Novo",
  seminovo: "Usado, como novo",
  usado_bom: "Usado, em bom estado",
  usado_marcas: "Usado, em estado aceitável",
};

export interface ItemDoBanco {
  item_id: string;
  titulo: string;
  descricao: string;
  preco: number;
  condicao: string;
  categoria: string | null;
  fotos: string[]; // caminhos no Storage
  ja_entregue_em: string | null;
}

export interface DadosDoConector {
  fila(): Promise<{ itens: ItemDoBanco[]; restantes: number }>;
  assinar(caminhos: string[]): Promise<(string | null)[]>; // links temporários, na mesma ordem
  entregues(itemIds: string[]): Promise<void>; // só o que vai mesmo na resposta
  registrar(itemId: string, link: string): Promise<string>;
}

const INSTRUCOES =
  "Fila de anúncios que o revendedor marcou no UseMarcon para publicar no Facebook Marketplace. " +
  "Use os dados como vieram. Cada item é publicado uma vez; depois de publicar, registre o link com registrar_publicacao.";

export const FERRAMENTAS = [
  {
    name: "listar_fila",
    title: "Ver a fila de anúncios",
    description:
      "Lista os anúncios marcados pelo revendedor que ainda não foram publicados: título, descrição, preço em reais, condição, categoria e links temporários das fotos (valem 2 horas; liste de novo para renovar). " +
      "Quando ja_entregue_em vem preenchido, o item já foi lido antes: confira os anúncios do revendedor antes de publicar para não duplicar.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "registrar_publicacao",
    title: "Registrar o anúncio publicado",
    description:
      "Grava no UseMarcon o link do anúncio que acabou de ser publicado no Facebook e tira o item da fila. Chame só depois da publicação confirmada.",
    inputSchema: {
      type: "object",
      properties: {
        item_id: { type: "string", description: "item_id devolvido por listar_fila" },
        link: { type: "string", description: "Endereço https do anúncio publicado no Facebook" },
      },
      required: ["item_id", "link"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const RESPOSTAS_DO_REGISTRO: Record<string, { erro: boolean; texto: string }> = {
  registrado: { erro: false, texto: "Link registrado. O item saiu da fila." },
  ja_registrado: { erro: false, texto: "Esse link já estava registrado. Nada mudou." },
  outro_link: { erro: true, texto: "Esse item já tem outro link registrado. Não publique de novo; avise o revendedor." },
  nao_encontrado: { erro: true, texto: "Item fora da fila: o revendedor pode ter desmarcado. Não publique; se já publicou, avise o revendedor." },
  link_invalido: { erro: true, texto: "Link inválido. Mande o endereço https do anúncio no Facebook." },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function listarFila(dados: DadosDoConector) {
  const { itens, restantes } = await dados.fila();
  const urls = await dados.assinar(itens.flatMap((i) => i.fotos));
  let posicao = 0;
  const anuncios = itens.flatMap((item) => {
    const fotos = urls.slice(posicao, (posicao += item.fotos.length)).filter((u): u is string => !!u);
    // sem foto não dá para anunciar: fica na fila para a próxima leitura
    if (!fotos.length) return [];
    // lista fechada de campos: nada que a função do banco venha a devolver a mais passa daqui
    return [
      {
        item_id: item.item_id,
        titulo: item.titulo,
        descricao: item.descricao,
        preco: Number(item.preco),
        moeda: "BRL",
        condicao: ESTADOS.find((e) => e.id === item.condicao)?.rotulo ?? item.condicao,
        condicao_marketplace: CONDICAO_MARKETPLACE[item.condicao] ?? null,
        categoria: item.categoria,
        fotos,
        ja_entregue_em: item.ja_entregue_em,
      },
    ];
  });
  if (anuncios.length) await dados.entregues(anuncios.map((a) => a.item_id));
  return { anuncios, restantes };
}

type Id = string | number | null;

export interface RespostaMcp {
  status: number;
  corpo: object | null;
}

const resultado = (id: Id, result: object): RespostaMcp => ({ status: 200, corpo: { jsonrpc: "2.0", id, result } });
export const erroRpc = (id: Id, code: number, message: string, status = 200): RespostaMcp => ({
  status,
  corpo: { jsonrpc: "2.0", id, error: { code, message } },
});

const conteudo = (dados: object) => ({ content: [{ type: "text", text: JSON.stringify(dados) }], structuredContent: dados });
const falhaDaFerramenta = (texto: string) => ({ content: [{ type: "text", text: texto }], isError: true });

export async function responderMcp(mensagem: unknown, dados: DadosDoConector): Promise<RespostaMcp> {
  // lote (array) saiu do protocolo em 2025-06-18
  if (!mensagem || typeof mensagem !== "object" || Array.isArray(mensagem)) return erroRpc(null, -32600, "Pedido inválido.", 400);
  const { jsonrpc, id, method, params } = mensagem as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Record<string, unknown> };
  if (jsonrpc !== "2.0") return erroRpc(null, -32600, "Pedido inválido.", 400);
  // notificação (sem id) ou resposta do cliente (sem método): só confirma o recebimento, nada é executado
  if (id === undefined || typeof method !== "string") return { status: 202, corpo: null };
  const ident = typeof id === "string" || typeof id === "number" ? id : null;

  if (method === "initialize") {
    const pedida = String(params?.protocolVersion ?? "");
    return resultado(ident, {
      protocolVersion: VERSOES_MCP.includes(pedida) ? pedida : VERSOES_MCP[0],
      capabilities: { tools: {} },
      serverInfo: { name: "usemarcon", title: "UseMarcon", version: "0.1.0" },
      instructions: INSTRUCOES,
    });
  }
  if (method === "ping") return resultado(ident, {});
  if (method === "tools/list") return resultado(ident, { tools: FERRAMENTAS });
  if (method !== "tools/call") return erroRpc(ident, -32601, "Método não suportado.");

  const nome = params?.name;
  const args = (params?.arguments ?? {}) as Record<string, unknown>;
  if (nome !== "listar_fila" && nome !== "registrar_publicacao") return erroRpc(ident, -32602, "Ferramenta desconhecida.");
  try {
    if (nome === "listar_fila") return resultado(ident, conteudo(await listarFila(dados)));

    const itemId = String(args.item_id ?? "");
    const link = String(args.link ?? "").trim();
    if (!UUID.test(itemId)) return resultado(ident, falhaDaFerramenta("item_id inválido. Use o que veio de listar_fila."));
    const situacao = await dados.registrar(itemId, link);
    const resposta = RESPOSTAS_DO_REGISTRO[situacao];
    if (!resposta) throw new Error(`situação inesperada: ${situacao}`);
    return resultado(ident, resposta.erro ? falhaDaFerramenta(resposta.texto) : conteudo({ situacao, mensagem: resposta.texto }));
  } catch (e) {
    console.error("[muse]", e instanceof Error ? e.message : e);
    return resultado(ident, falhaDaFerramenta("O UseMarcon não respondeu agora. Tente de novo em alguns minutos."));
  }
}
