// O que o script da aba do WhatsApp sabe da conversa à vista: nome (Quem recebe), telefone (Vender),
// a sugestão de produto pela última mensagem do cliente e "Você ofereceu agora". Tudo fica neste
// computador, só na memória desta aba: nada vai a servidor. Lê só a conversa ativa; a última mensagem
// só em conversa individual e só quando há catálogo para comparar.
import { falarComPagina } from "./voz.ts";
import { pedir, type ConversaAtual } from "./mensagens.ts";
import { OfertasDaConversa, sugerirProduto, type Sugestao } from "./regras-painel.ts";
import type { ProdutoBusca } from "./formatar.ts";

const VALE_CATALOGO_MS = 2 * 60 * 1000;
const CONTATO = /^[0-9]{5,20}@(c\.us|lid)$/;

export const ofertas = new OfertasDaConversa();
let conversa: ConversaAtual | null = null;
let sugestao: Sugestao | null = null;
let catalogo: ProdutoBusca[] = [];
let catalogoAte = 0;
const ouvintes = new Set<() => void>();

export const conversaAtual = () => conversa;
export const sugestaoAtual = () => sugestao;
export const ouvirConversa = (fazer: () => void) => void ouvintes.add(fazer);
export const avisarConversa = () => {
  for (const f of ouvintes) f();
};

async function carregarCatalogo() {
  if (catalogoAte > Date.now()) return;
  // sem sessão ou com erro: tenta de novo daqui a pouco, sem ler a conversa enquanto isso
  catalogoAte = Date.now() + 30000;
  const r = await pedir<ProdutoBusca[]>({ tipo: "catalogo" });
  catalogo = r.ok ? r.dados : [];
  if (r.ok) catalogoAte = Date.now() + VALE_CATALOGO_MS;
}

let lendo = false;
let denovo = false;
export async function atualizarConversa(): Promise<void> {
  if (lendo) {
    denovo = true;
    return;
  }
  lendo = true;
  try {
    await carregarCatalogo();
    const r = await falarComPagina("conversa", { detalhes: catalogo.length > 0 }, 4000);
    // WhatsApp carregando ou sem resposta: fica como estava
    if (!r.ok) return;
    const c = r.conversa ?? null;
    const nova: ConversaAtual | null = c ? { id: c.id, nome: c.nome, individual: CONTATO.test(c.id), numero: c.numero ?? null } : null;
    // sem os detalhes nesta leitura, o telefone já conhecido continua
    if (nova && conversa?.id === nova.id) nova.numero ??= conversa.numero;
    const proxima = nova?.individual && c?.ultima && !c.ultima.deMim ? sugerirProduto(c.ultima.texto, catalogo) : null;
    const antes = JSON.stringify([conversa, sugestao?.produto.id, sugestao?.palavra]);
    const limpou = ofertas.trocar(nova?.id ?? null);
    conversa = nova;
    sugestao = proxima;
    if (limpou || JSON.stringify([conversa, sugestao?.produto.id, sugestao?.palavra]) !== antes) avisarConversa();
  } finally {
    lendo = false;
    if (denovo) {
      denovo = false;
      void atualizarConversa();
    }
  }
}

let iniciada = false;
export function iniciarConversa() {
  if (iniciada) return;
  iniciada = true;
  let titulo = "";
  let timer: number | undefined;
  const logo = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void atualizarConversa(), 150);
  };
  // a WA-JS avisa a troca de conversa e a mensagem nova
  window.addEventListener("message", (ev) => {
    const d = ev.data as { fonte?: string; evento?: string } | undefined;
    if (ev.source === window && d?.fonte === "marcon-pagina" && d.evento === "conversa") logo();
  });
  // reserva: o cabeçalho da conversa mudou (e, de tempos em tempos, confere tudo)
  window.setInterval(() => {
    const agora = document.querySelector("#main header")?.textContent ?? "";
    if (agora === titulo) return;
    titulo = agora;
    logo();
  }, 500);
  window.setInterval(() => document.visibilityState === "visible" && void atualizarConversa(), 4000);
  void atualizarConversa();
}
