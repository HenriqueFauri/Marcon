import type { ProdutoBusca } from "./formatar.ts";
import type { VendaRapida } from "../../src/lib/venda-rapida.ts";
import type { ArquivoAnexo } from "./base64.ts";

// Pedidos que o painel faz ao service worker. Tudo que fala com o Supabase fica no service worker.
export type Pedido =
  | { tipo: "sessao" }
  | { tipo: "entrar"; email: string; senha: string }
  | { tipo: "entrarGoogle" }
  | { tipo: "trocarCodigo"; code: string }
  | { tipo: "sair" }
  | { tipo: "buscar"; termo: string }
  | { tipo: "respostas" }
  | { tipo: "inserir"; texto: string }
  | { tipo: "dadosVenda" }
  | { tipo: "vender"; venda: VendaRapida }
  | { tipo: "fecharPainel" }
  // parte 3: fotos do produto e biblioteca de mídia. Anexar só abre a prévia do WhatsApp.
  | { tipo: "fotosProduto"; produtoId: string }
  | { tipo: "anexarFoto"; path: string; nome: string }
  | { tipo: "midias" }
  | { tipo: "anexarMidia"; id: string }
  | { tipo: "urlMidia"; id: string }
  | { tipo: "salvarGravacao"; base64: string; ext: string; titulo: string; duracao: number }
  | { tipo: "abrirMicrofone" }
  // áudio de voz: o painel converte para OGG/Opus e manda depois de confirmar a conversa aberta
  | { tipo: "arquivoMidia"; id: string }
  | { tipo: "conversaAberta" }
  | { tipo: "enviarVoz"; conversa: string; base64: string }
  // aba Mídia: produtos com foto (lista inicial ou busca)
  | { tipo: "produtosComFoto"; termo: string }
  // topo e rodapé (como a barra lateral do app), lista de produtos ao abrir e renomear áudio
  | { tipo: "conta" }
  | { tipo: "listarProdutos"; pagina: number }
  | { tipo: "renomearMidia"; id: string; titulo: string }
  // criar, editar, apagar e ordenar no próprio painel (mesmas regras do app)
  | { tipo: "salvarResposta"; id?: string; titulo: string; texto: string; atalho: string }
  | { tipo: "apagarResposta"; id: string }
  | { tipo: "reordenarRespostas"; ids: string[] }
  | { tipo: "subirMidia"; base64: string; nome: string; mime: string; duracao: number | null }
  | { tipo: "salvarMidia"; id: string; titulo: string; respostaId: string | null }
  | { tipo: "ligarMidia"; id: string; respostaId: string | null }
  | { tipo: "apagarMidia"; id: string }
  | { tipo: "salvarSequencia"; id?: string; titulo: string }
  | { tipo: "apagarSequencia"; id: string }
  | { tipo: "reordenarSequencias"; ids: string[] }
  | { tipo: "salvarPasso"; id?: string; sequenciaId: string; fonte: string; texto: string; respostaId: string; midiaId: string }
  | { tipo: "apagarPasso"; id: string }
  | { tipo: "reordenarPassos"; sequenciaId: string; ids: string[] }
  // área WhatsApp (0077): coração no painel e barra de favoritos acima da caixa do WhatsApp
  | { tipo: "favoritar"; qual: "mensagem" | "midia" | "sequencia"; id: string; favorito: boolean }
  | { tipo: "favoritos" };

export type Resposta<T = unknown> = { ok: true; dados: T } | { ok: false; erro: string };

export interface Sessao {
  email: string;
  ambiente: "staging" | "producao";
}

export type RespostaBusca = Resposta<ProdutoBusca[]>;

// Resultado de Anexar. Sem a prévia aberta, o arquivo volta para o painel oferecer Baixar.
export interface ResultadoAnexar {
  anexou: boolean;
  mensagem: string;
  arquivo?: ArquivoAnexo;
}

// Pedidos do service worker ao script da aba do WhatsApp.
export type PedidoAba =
  | { tipo: "inserir"; texto: string }
  | { tipo: "anexar"; arquivo: ArquivoAnexo }
  | { tipo: "conversa" }
  | { tipo: "caixaTemTexto" }
  | { tipo: "enviarVoz"; conversa: string; base64: string }
  | { tipo: "alternarPainel" };

export function pedir<T>(p: Pedido): Promise<Resposta<T>> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(p, (r: Resposta<T> | undefined) => {
        if (chrome.runtime.lastError || !r) {
          resolve({ ok: false, erro: "A extensão não respondeu. Feche e abra o painel." });
        } else resolve(r);
      });
    } catch {
      resolve({ ok: false, erro: "A extensão foi atualizada. Recarregue a página." });
    }
  });
}
