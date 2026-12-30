import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSOES_MCP, erroRpc, responderMcp, type ItemDoBanco, type RespostaMcp } from "@/lib/muse-mcp";

// Conector do Muse (MCP Streamable HTTP). Sem login: quem entra é identificado pela chave do cabeçalho
// Authorization, guardada só como hash. A rota fica fora do proxy (src/proxy.ts). Tudo o que ela lê e grava
// passa pelas funções da migration 0092, sempre com o dono que saiu da chave.

export const dynamic = "force-dynamic";

const CHAVE = /^Bearer\s+(mmk_[A-Za-z0-9_-]{43})\s*$/i; // o nome do esquema não diferencia maiúsculas
const MAX_PEDIDOS = 120; // por conta
const JANELA_SEGUNDOS = 600;
const VALIDADE_DAS_FOTOS = 2 * 60 * 60;
const MAX_CORPO = 16 * 1024;
const ORIGENS = /(^|\.)(muse\.ai|meta\.ai|meta\.com|facebook\.com)$/;

function responder({ status, corpo }: RespostaMcp, cabecalhos: Record<string, string> = {}) {
  const headers = { "Cache-Control": "no-store", ...cabecalhos };
  return corpo ? Response.json(corpo, { status, headers }) : new Response(null, { status, headers });
}

const recusar = (status: number, mensagem: string, cabecalhos?: Record<string, string>) =>
  responder(erroRpc(null, -32000, mensagem, status), cabecalhos);

// o protocolo manda recusar pedido de navegador vindo de outro site; servidor para servidor não manda Origin
function origemAceita(request: Request) {
  const origem = request.headers.get("origin");
  if (!origem) return true;
  try {
    const { host, hostname } = new URL(origem);
    return host === request.headers.get("host") || ORIGENS.test(hostname);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!origemAceita(request)) return recusar(403, "Origem não permitida.");

  const chave = CHAVE.exec(request.headers.get("authorization") ?? "")?.[1];
  const semAcesso = () => recusar(401, "Chave ausente, inválida ou revogada.", { "WWW-Authenticate": 'Bearer realm="UseMarcon"' });
  if (!chave) return semAcesso();

  const admin = createAdminClient();
  if (!admin) return recusar(503, "Conector indisponível.");
  const { data: dono, error } = await admin.rpc("muse_autenticar", { p_hash: createHash("sha256").update(chave).digest("hex") });
  if (error) {
    console.error("[muse] autenticar", error.message);
    return recusar(503, "Conector indisponível.");
  }
  if (!dono) return semAcesso();

  const limite = await admin.rpc("consumir_limite", { p_chave: `muse:${dono}`, p_max: MAX_PEDIDOS, p_segundos: JANELA_SEGUNDOS });
  if (limite.error) {
    console.error("[muse] limite", limite.error.message);
    return recusar(503, "Conector indisponível.");
  }
  if (limite.data !== true) return recusar(429, "Muitos pedidos. Espere alguns minutos.", { "Retry-After": String(JANELA_SEGUNDOS) });

  const versao = request.headers.get("mcp-protocol-version");
  if (versao && !VERSOES_MCP.includes(versao)) return recusar(400, "Versão do protocolo não suportada.");

  const texto = await request.text();
  if (texto.length > MAX_CORPO) return recusar(413, "Pedido grande demais.");
  let mensagem: unknown;
  try {
    mensagem = JSON.parse(texto);
  } catch {
    return responder(erroRpc(null, -32700, "JSON inválido.", 400));
  }

  return responder(
    await responderMcp(mensagem, {
      async fila() {
        const { data, error } = await admin.rpc("muse_fila_do_dono", { p_owner: dono, p_limite: 10 });
        if (error) throw new Error(error.message);
        return data as { itens: ItemDoBanco[]; restantes: number };
      },
      async assinar(caminhos) {
        if (!caminhos.length) return [];
        const { data, error } = await admin.storage.from("produto-fotos").createSignedUrls(caminhos, VALIDADE_DAS_FOTOS);
        if (error) throw new Error(error.message);
        return caminhos.map((_, i) => data[i]?.signedUrl || null);
      },
      async entregues(itemIds) {
        const { error } = await admin.rpc("muse_entregues", { p_owner: dono, p_itens: itemIds });
        if (error) throw new Error(error.message);
      },
      async registrar(itemId, link) {
        const { data, error } = await admin.rpc("muse_registrar", { p_owner: dono, p_item: itemId, p_link: link });
        if (error) throw new Error(error.message);
        return data as string;
      },
    }),
  );
}

// sem SSE e sem sessão: só POST
const soPost = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = soPost;
export const DELETE = soPost;
