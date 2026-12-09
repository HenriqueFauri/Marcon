import type { ProdutoBusca } from "./formatar.ts";
import type { VendaRapida } from "../../src/lib/venda-rapida.ts";
import type { ArquivoAnexo } from "./base64.ts";
import type { EstadoExecucao, No, TipoEnvio } from "../../src/lib/fluxos.ts";
import type { FluxoAtivo } from "./motor.ts";
import type { ModoPainel, Oferta, Sugestao } from "./regras-painel.ts";

// Recados do script da aba para o painel e a barra (quadros da extensão na mesma aba). Vão por
// chrome.runtime.sendMessage, que a página não consegue imitar, e só os quadros da própria aba atendem.
export type AvisoDaAba =
  // conversa, sugestão, ofertas ou modo mudaram: perguntem de novo (estadoAba)
  | { tipo: "abaMudou" }
  // Alt+1 a Alt+4 na conversa: o chip de favorito nesta posição
  | { tipo: "atalhoAlt"; posicao: number }
  // paleta "/": arquivo ou áudio escolhido; quem baixa e envia é a barra, como no clique no chip
  | { tipo: "agirNaAba"; acao: "anexar" | "voz"; id: string; titulo: string; duracao: string };

// O que o script da aba sabe da conversa à vista (só dela, só neste computador)
export interface ConversaAtual {
  id: string;
  nome: string;
  individual: boolean;
  // só no WhatsApp, conversa individual: para achar o cliente cadastrado
  numero?: string | null;
}

export interface EstadoDaAba {
  site: "whatsapp" | "facebook";
  modo: ModoPainel;
  conversa: ConversaAtual | null;
  sugestao: Sugestao | null;
  ofertas: Oferta[];
  // Facebook: o último "Texto inserido" ainda pode ser desfeito
  desfazer: boolean;
}

export type Alvo = { ok: true; onde: "whatsapp" | "facebook"; aba: number; conversa: string | null } | { ok: false; mensagem: string };

// Pedidos que o painel faz ao service worker. Tudo que fala com o Supabase fica no service worker.
export type Pedido =
  | { tipo: "sessao" }
  | { tipo: "entrar"; email: string; senha: string }
  | { tipo: "entrarGoogle" }
  | { tipo: "trocarCodigo"; code: string }
  | { tipo: "sair" }
  | { tipo: "buscar"; termo: string }
  | { tipo: "respostas" }
  | { tipo: "inserir"; texto: string; oferta?: Oferta }
  // catálogo inteiro (até 500 produtos) para a aba Responder, a sugestão e a paleta
  | { tipo: "catalogo" }
  | { tipo: "paleta" }
  // o que o script da aba sabe: conversa à vista, sugestão, ofertas e o modo do painel
  | { tipo: "estadoAba" }
  | { tipo: "modoPainel"; modo: ModoPainel; salvar?: boolean }
  // menu da conta no Recolhido: o quadro alarga para o menu caber à esquerda do trilho
  | { tipo: "menuRecolhido"; aberto: boolean }
  // barra acima da caixa: confirmação do áudio de voz e Desfazer
  | { tipo: "confirmarVoz"; conversa: string; nome: string; titulo: string; duracao: string; rascunho: boolean }
  | { tipo: "fecharVoz" }
  | { tipo: "desfazer" }
  | { tipo: "vendaFeita" }
  // Facebook (0.7.0): para qual aba vai o clique, e anexar um áudio já convertido para WAV
  | { tipo: "destino" }
  | { tipo: "anexarAudio"; base64: string; nome: string; alvo: Alvo }
  // a conversa escolhida no instante do clique: conferida de novo antes de entregar o arquivo
  | { tipo: "alvo" }
  | { tipo: "dadosVenda" }
  | { tipo: "vender"; venda: VendaRapida }
  | { tipo: "fecharPainel" }
  // parte 3: fotos do produto e biblioteca de mídia. Anexar só abre a prévia do WhatsApp.
  | { tipo: "fotosProduto"; produtoId: string }
  | { tipo: "anexarFoto"; path: string; nome: string; alvo: Alvo; legenda?: string; oferta?: Oferta }
  | { tipo: "midias" }
  | { tipo: "anexarMidia"; id: string; alvo: Alvo }
  // áudio de voz: o painel converte para OGG/Opus e manda depois de confirmar a conversa aberta
  | { tipo: "arquivoMidia"; id: string }
  | { tipo: "conversaAberta" }
  | { tipo: "enviarVoz"; conversa: string; base64: string }
  // aba Mídia: produtos com foto (lista inicial ou busca)
  | { tipo: "produtosComFoto"; termo: string }
  // topo e rodapé (como a barra lateral do app) e lista de produtos ao abrir
  | { tipo: "conta" }
  | { tipo: "listarProdutos"; pagina: number }
  // área WhatsApp (0077): coração no painel e barra de favoritos acima da caixa do WhatsApp
  | { tipo: "favoritar"; qual: "mensagem" | "midia"; id: string; favorito: boolean }
  | { tipo: "favoritos" }
  // fluxos automáticos (0079): o que o motor da aba está fazendo, histórico, parar e retomar
  | { tipo: "fluxosPainel" }
  | { tipo: "ligarFluxos"; ligado: boolean }
  | { tipo: "ligarFluxo"; id: string; ativo: boolean }
  | { tipo: "pararFluxo"; conversa: string }
  | { tipo: "retomarFluxo"; conversa: string }
  | { tipo: "recarregarFluxos" }
  | { tipo: "encerrarExecucao"; id: string }
  // início à mão (0.7.8): o dono confirmou a conversa; o motivo da recusa volta para a tela traduzir
  | { tipo: "dispararFluxo"; fluxoId: string; conversa: string; nome: string };

// Pedidos do motor dos fluxos (script da aba do WhatsApp) ao service worker. Só estes: o script da aba
// não pede mais nada.
export type PedidoMotor =
  | { tipo: "motorFluxos" }
  | { tipo: "motorIniciar"; execucao: { id: string; fluxoId: string; conversa: string; nome: string; no: string; passo: string } }
  | { tipo: "motorAtualizar"; id: string; mudanca: { estado: EstadoExecucao; no: string | null; passo: string | null; motivo?: string | null } }
  | { tipo: "motorReservar"; envio: { execucaoId: string; noId: string; tipo: TipoEnvio; resumo: string } }
  | { tipo: "motorConteudo"; no: No }
  | { tipo: "motorMudou"; ligado: boolean; rodando: number; pausados: number };

export const PEDIDOS_DO_MOTOR = ["motorFluxos", "motorIniciar", "motorAtualizar", "motorReservar", "motorConteudo", "motorMudou"];
// O script da aba do WhatsApp pede só isto ao service worker: o motor, a paleta "/" e o catálogo da sugestão
export const PEDIDOS_DA_ABA: string[] = [...PEDIDOS_DO_MOTOR, "paleta", "catalogo"];

// O que a aba conta ao painel sobre o motor
export interface RetratoMotor {
  ativo: boolean; // esta aba roda o motor (só uma roda)
  ligado: boolean;
  escutando: boolean; // a WA-JS está passando as mensagens
  conexao: string; // modo da conexão do WhatsApp nesta aba ("MAIN" = conectada; "CONFLICT" = aberta em outra aba)
  execucoes: { conversa: string; nome: string; fluxo: string; estado: EstadoExecucao; passo: string; acordarEm: number | null; enviados: number; iniciadaEm: number; manual: boolean }[];
  eventos: { em: number; conversa: string; nome: string; texto: string }[];
}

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
  // a prévia abriu, mas a legenda não entrou: o painel copia o texto
  semLegenda?: boolean;
}

// Pedidos do service worker ao script da aba do WhatsApp.
export type PedidoAba =
  | { tipo: "inserir"; texto: string; oferta?: Oferta }
  | { tipo: "anexar"; arquivo: ArquivoAnexo; conversa?: string; legenda?: string; oferta?: Oferta }
  | { tipo: "estado" }
  | { tipo: "modoPainel"; modo: ModoPainel; salvar?: boolean }
  | { tipo: "menuRecolhido"; aberto: boolean }
  | { tipo: "confirmarVoz"; conversa: string; nome: string; titulo: string; duracao: string; rascunho: boolean }
  | { tipo: "fecharVoz" }
  | { tipo: "desfazer" }
  | { tipo: "vendaFeita" }
  | { tipo: "conversa"; prazo?: number }
  | { tipo: "caixaTemTexto" }
  | { tipo: "enviarVoz"; conversa: string; base64: string }
  | { tipo: "alternarPainel" }
  | { tipo: "fluxosEstado" }
  | { tipo: "pararFluxo"; conversa: string }
  | { tipo: "retomarFluxo"; conversa: string }
  | { tipo: "recarregarFluxos" }
  | { tipo: "dispararFluxo"; fluxo: FluxoAtivo; conversa: string; nome: string };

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
