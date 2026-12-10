// Service worker da extensão. Guarda a sessão própria (chrome.storage.local), fala com o Supabase
// usando só a chave anon e o login do dono (as regras de RLS do banco valem igual ao site) e repassa
// o texto pronto ou o arquivo escolhido (foto, PDF, áudio) para a aba do WhatsApp, que só abre a
// prévia de anexo. Nada aqui manda conversa a servidor (o script da aba lê a conversa à vista só no
// computador, para Quem recebe e a sugestão).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AMBIENTE, BASE_LOJA, SUPABASE_ANON, SUPABASE_URL } from "./config.ts";
import { buscarProdutos, carregarCatalogo, esquecerVitrine, listarProdutos, produtosComFoto } from "./busca.ts";
import { dadosDaConta } from "./conta-db.ts";
import { carregarFavoritos, carregarPaleta, carregarRespostas, esquecerLinkDaVitrine } from "./respostas-db.ts";
import type { Oferta } from "./regras-painel.ts";
import { bloqueadosDaConta } from "./plano-db.ts";
import { carregarDadosDaVenda, enviarVenda, validarVendaRapida } from "./venda.ts";
import { PEDIDOS_DA_ABA, PEDIDOS_DO_MOTOR, type Alvo, type Pedido, type PedidoAba, type PedidoMotor, type Resposta, type ResultadoAnexar, type RetratoMotor, type Sessao } from "./mensagens.ts";
import { atualizarExecucao, conteudoDoNo, fluxoParaDisparo, fluxosAtivos, gravarInterruptor, historicoFluxos, iniciarExecucao, ligarFluxo, reservarEnvio, type HistoricoFluxos } from "./fluxos-db.ts";
import { lerDadosDasVariaveis } from "./respostas-db.ts";
import { CHAVE_FLUXOS_LIGADOS } from "./ajustes.ts";
import { lerGrafo, tipoDaConversa, validarGrafo } from "../../src/lib/fluxos.ts";
import type { DadosDaConta } from "./respostas.ts";
import { mensagemDeFalha, type ResultadoInsercao } from "./inserir.ts";
import { mensagemDeFalhaAnexo, type ResultadoAnexo } from "./anexar.ts";
import {
  arquivoDaFoto,
  arquivoDaMidia,
  fotosDoProduto,
  listarMidias,
} from "./midias-db.ts";
import { marcarFavorito } from "./gestao-db.ts";
import { mensagemDeFalhaVoz, type Conversa, type RespostaPagina } from "./voz.ts";
import type { ArquivoAnexo } from "./base64.ts";
import { escolherAba, RECUSAS, URL_FACEBOOK, type Destino } from "./destino.ts";
import { mensagemDeFalhaFb, type ConversaFb, type ResultadoFb } from "./conversa-fb.ts";

const armazenamento = {
  getItem: async (k: string) => ((await chrome.storage.local.get(k))[k] as string | undefined) ?? null,
  setItem: async (k: string, v: string) => chrome.storage.local.set({ [k]: v }),
  removeItem: async (k: string) => chrome.storage.local.remove(k),
};

const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    storage: armazenamento,
    persistSession: true,
    autoRefreshToken: true, // e, se o service worker dormiu, getSession renova o token vencido
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});

const ORIGEM = chrome.runtime.getURL("").replace(/\/$/, "");
const WHATSAPP = "https://web.whatsapp.com/";
const CHAVE_FLUXO = "marcon_fluxo_google"; // marca de "login com Google em andamento", vale 10 min

// O clique no ícone. WhatsApp Web ou Facebook: abre ou fecha o painel embutido na própria aba
// (painel-embutido.ts). Aba aberta antes da atualização da extensão ainda não tem o script: recarrega
// a aba e o dono clica de novo. Qualquer outro site: leva à aba do WhatsApp Web (abre uma se não houver).
async function irParaOWhatsApp() {
  const abas = await chrome.tabs.query({ url: `${WHATSAPP}*` });
  const alvo = abas.find((a) => a.id !== undefined);
  if (alvo?.id === undefined) {
    await chrome.tabs.create({ url: WHATSAPP });
    return;
  }
  await chrome.tabs.update(alvo.id, { active: true });
  if (alvo.windowId !== undefined) await chrome.windows.update(alvo.windowId, { focused: true });
}

chrome.action.onClicked.addListener((aba) => {
  if (aba.id && (aba.url?.startsWith(WHATSAPP) || aba.url?.startsWith(URL_FACEBOOK))) {
    const id = aba.id;
    chrome.tabs
      .sendMessage(id, { tipo: "alternarPainel" } satisfies PedidoAba, { frameId: 0 })
      .catch(() => chrome.tabs.reload(id).catch(() => {}));
    return;
  }
  irParaOWhatsApp().catch(() => {});
});

// ---------------------------------------------------------------------------------------------
// Sessão

async function sessaoAtual(): Promise<Sessao | null> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email;
  return email ? { email, ambiente: AMBIENTE } : null;
}

function traduzirErro(msg: string | undefined): string {
  const m = (msg ?? "").toLowerCase();
  if (m.includes("invalid login")) return "Email ou senha não conferem.";
  if (m.includes("email not confirmed")) return "Confirme o email antes de entrar.";
  if (m.includes("rate") || m.includes("too many")) return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (m.includes("fetch") || m.includes("network")) return "Sem conexão com o Marcon. Confira a internet.";
  return "Não deu para entrar. Tente de novo.";
}

async function entrar(email: string, senha: string): Promise<Resposta<Sessao>> {
  esquecerCaches();
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
  if (error) return { ok: false, erro: traduzirErro(error.message) };
  const s = await sessaoAtual();
  return s ? { ok: true, dados: s } : { ok: false, erro: "Não deu para entrar. Tente de novo." };
}

async function trocarCodigo(code: string): Promise<Resposta<Sessao>> {
  // Só troca código de um login que esta extensão começou (o verificador PKCE também só existe aqui).
  const marca = (await chrome.storage.local.get(CHAVE_FLUXO))[CHAVE_FLUXO] as number | undefined;
  await chrome.storage.local.remove(CHAVE_FLUXO);
  if (!marca || Date.now() - marca > 10 * 60 * 1000) return { ok: false, erro: "Login expirou. Tente de novo." };
  esquecerCaches();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return { ok: false, erro: traduzirErro(error.message) };
  const s = await sessaoAtual();
  return s ? { ok: true, dados: s } : { ok: false, erro: "Não deu para entrar. Tente de novo." };
}

async function urlDoGoogle(redirectTo: string): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  return error || !data.url ? null : data.url;
}

// Google: primeiro pela janela própria do navegador (chrome.identity.launchWebAuthFlow). Se o
// navegador não tiver a API, abre o login numa aba e a página retorno.html devolve o código.
async function entrarGoogle(): Promise<Resposta<Sessao | "aba">> {
  await chrome.storage.local.set({ [CHAVE_FLUXO]: Date.now() });

  if (typeof chrome.identity?.launchWebAuthFlow === "function") {
    const url = await urlDoGoogle(chrome.identity.getRedirectURL("google"));
    if (!url) return { ok: false, erro: "Login com Google indisponível agora." };
    let volta: string | undefined;
    try {
      volta = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
    } catch (e) {
      const m = String((e as Error)?.message ?? e).toLowerCase();
      if (m.includes("did not approve") || m.includes("cancel") || m.includes("closed")) {
        await chrome.storage.local.remove(CHAVE_FLUXO);
        return { ok: false, erro: "Login com Google cancelado." };
      }
      return entrarGooglePorAba();
    }
    const params = new URL(volta ?? "about:blank").searchParams;
    const code = params.get("code");
    if (!code) {
      await chrome.storage.local.remove(CHAVE_FLUXO);
      return { ok: false, erro: params.get("error_description") ? "O Google recusou o login." : "Login com Google cancelado." };
    }
    return trocarCodigo(code);
  }
  return entrarGooglePorAba();
}

async function entrarGooglePorAba(): Promise<Resposta<"aba">> {
  const url = await urlDoGoogle(chrome.runtime.getURL("retorno.html"));
  if (!url) return { ok: false, erro: "Login com Google indisponível agora." };
  await chrome.tabs.create({ url });
  return { ok: true, dados: "aba" };
}

// ---------------------------------------------------------------------------------------------
// Inserir na aba do WhatsApp

async function abaDoWhatsApp(remetente: chrome.runtime.MessageSender): Promise<number | null> {
  if (remetente.tab?.id && remetente.tab.url?.startsWith(WHATSAPP)) return remetente.tab.id; // painel embutido
  const naJanela = await chrome.tabs.query({ url: `${WHATSAPP}*`, active: true, lastFocusedWindow: true });
  if (naJanela[0]?.id) return naJanela[0].id;
  const qualquer = await chrome.tabs.query({ url: `${WHATSAPP}*`, lastFocusedWindow: true });
  return qualquer[0]?.id ?? null;
}

// Para onde vai o clique do dono: a conversa à vista (WhatsApp Web ou Facebook). O painel embutido
// mora na aba do WhatsApp ou do Facebook; a barra de favoritos, só na do WhatsApp.
async function destinoDoClique(remetente: chrome.runtime.MessageSender): Promise<Destino> {
  if (remetente.tab?.id && remetente.tab.url?.startsWith(WHATSAPP)) return { ok: true, id: remetente.tab.id, onde: "whatsapp" };
  if (remetente.tab?.id && remetente.tab.url?.startsWith(URL_FACEBOOK)) return { ok: true, id: remetente.tab.id, onde: "facebook" };
  const [ativa] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const daJanela = await chrome.tabs.query({ url: [`${WHATSAPP}*`, `${URL_FACEBOOK}*`], lastFocusedWindow: true });
  return escolherAba(ativa, daJanela);
}

const MUDOU = "A conversa mudou. Nada foi anexado. Confira e clique de novo.";
const SEM_LEGENDA = "A foto abriu, mas a legenda não entrou. Cole o texto na prévia.";
const SEM_LEGENDA_FB = "A foto abriu, mas a legenda não entrou. Cole o texto na caixa.";

// A conversa escolhida agora: aba, site e a identidade da conversa. No Facebook, sem uma conversa
// certa não há alvo. No WhatsApp a identidade vem da WA-JS; se ela não responder, vale a aba.
async function alvoDoClique(remetente: chrome.runtime.MessageSender): Promise<Alvo> {
  const d = await destinoDoClique(remetente);
  if (!d.ok) return { ok: false, mensagem: d.motivo === "sem-aba" ? mensagemDeFalhaAnexo("sem-aba") : RECUSAS[d.motivo] };
  const r = await chrome.tabs.sendMessage(d.id, { tipo: "conversa", prazo: 1500 } satisfies PedidoAba, { frameId: 0 }).catch(() => null);
  if (d.onde === "facebook") {
    const f = r as ConversaFb | null;
    if (!f) return { ok: false, mensagem: "Recarregue a aba do Facebook (F5) e tente de novo." };
    if (!f.ok) return { ok: false, mensagem: mensagemDeFalhaFb(f.motivo, true) };
    return { ok: true, onde: "facebook", aba: d.id, conversa: f.conversa.id };
  }
  const w = r as RespostaPagina | null;
  return { ok: true, onde: "whatsapp", aba: d.id, conversa: (w?.ok ? w.conversa?.id : null) ?? null };
}

// Arquivo na prévia de anexo da conversa escolhida NO CLIQUE. Baixar o arquivo leva tempo: se nesse
// meio tempo a aba ou a conversa mudou, nada é anexado. Quem envia é o dono, na própria prévia.
async function anexar(
  arquivo: Resposta<ArquivoAnexo>,
  alvo: Alvo,
  remetente: chrome.runtime.MessageSender,
  extra: { legenda?: string; oferta?: Oferta } = {},
): Promise<Resposta<ResultadoAnexar>> {
  if (!arquivo.ok) return arquivo;
  const naoFoi = (mensagem: string): Resposta<ResultadoAnexar> => ({ ok: true, dados: { anexou: false, mensagem, arquivo: arquivo.dados } });
  if (!alvo?.ok) return naoFoi(alvo?.mensagem ?? MUDOU);
  const agora = await alvoDoClique(remetente);
  if (!agora.ok) return naoFoi(agora.mensagem);
  if (agora.onde !== alvo.onde || agora.aba !== alvo.aba || agora.conversa !== alvo.conversa) return naoFoi(MUDOU);
  const aba = alvo.aba;
  if (alvo.onde === "facebook") {
    try {
      const r = (await chrome.tabs.sendMessage(aba, { tipo: "anexar", arquivo: arquivo.dados, conversa: alvo.conversa ?? "", ...extra } satisfies PedidoAba, { frameId: 0 })) as ResultadoFb;
      if (!r?.ok) return naoFoi(mensagemDeFalhaFb(r?.motivo ?? "nao-abriu", true));
      await chrome.tabs.update(aba, { active: true });
      if (r.semLegenda) return { ok: true, dados: { anexou: true, semLegenda: true, mensagem: SEM_LEGENDA_FB } };
      const com = r.nome ? ` com ${r.nome}` : "";
      return { ok: true, dados: { anexou: true, mensagem: `Anexado na conversa${com}. Confira e envie no Facebook.` } };
    } catch {
      return naoFoi("Recarregue a aba do Facebook (F5) e tente de novo.");
    }
  }
  try {
    const r = (await chrome.tabs.sendMessage(aba, { tipo: "anexar", arquivo: arquivo.dados, ...extra } satisfies PedidoAba, { frameId: 0 })) as ResultadoAnexo;
    if (r?.ok) {
      await chrome.tabs.update(aba, { active: true });
      if (r.semLegenda) return { ok: true, dados: { anexou: true, semLegenda: true, mensagem: SEM_LEGENDA } };
      return { ok: true, dados: { anexou: true, mensagem: "Arquivo na prévia do WhatsApp. Confira e envie." } };
    }
    return naoFoi(mensagemDeFalhaAnexo(r?.motivo ?? "nao-abriu"));
  } catch {
    return naoFoi("Recarregue a aba do WhatsApp (F5) e tente de novo.");
  }
}

// Áudio de voz: primeiro o nome da conversa aberta (o painel pede confirmação com ele), depois UM
// envio, só se a conversa ainda é a confirmada. Quem manda é o clique do dono no painel.
async function conversaAberta(remetente: chrome.runtime.MessageSender): Promise<Resposta<Conversa & { rascunho: boolean }>> {
  // voz com envio direto é só do WhatsApp: com o Facebook à vista, nada é mandado para outra aba
  const d = await destinoDoClique(remetente);
  if (d.ok && d.onde !== "whatsapp") return { ok: false, erro: "No Facebook o áudio é anexado e quem envia é você." };
  if (!d.ok && d.motivo !== "sem-aba") return { ok: false, erro: RECUSAS[d.motivo] };
  const aba = await abaDoWhatsApp(remetente);
  if (!aba) return { ok: false, erro: mensagemDeFalhaVoz("sem-aba") };
  try {
    const r = (await chrome.tabs.sendMessage(aba, { tipo: "conversa" } satisfies PedidoAba, { frameId: 0 })) as RespostaPagina;
    if (!r?.ok) return { ok: false, erro: mensagemDeFalhaVoz(r?.motivo ?? "sem-resposta") };
    if (!r.conversa) return { ok: false, erro: mensagemDeFalhaVoz("sem-conversa") };
    const caixa = (await chrome.tabs.sendMessage(aba, { tipo: "caixaTemTexto" } satisfies PedidoAba, { frameId: 0 }).catch(() => null)) as { temTexto?: boolean } | null;
    return { ok: true, dados: { ...r.conversa, rascunho: caixa?.temTexto === true } };
  } catch {
    return { ok: false, erro: "Recarregue a aba do WhatsApp (F5) e tente de novo." };
  }
}

const LIMITE_VOZ_BASE64 = 8 * 1024 * 1024;
async function enviarVoz(conversa: string, base64: string, remetente: chrome.runtime.MessageSender): Promise<Resposta<string>> {
  if (!conversa || !base64 || base64.length > LIMITE_VOZ_BASE64) return { ok: false, erro: mensagemDeFalhaVoz("audio-invalido") };
  const d = await destinoDoClique(remetente);
  if (d.ok && d.onde !== "whatsapp") return { ok: false, erro: "A conversa à vista mudou. Nada foi enviado." };
  if (!d.ok && d.motivo !== "sem-aba") return { ok: false, erro: RECUSAS[d.motivo] };
  const aba = await abaDoWhatsApp(remetente);
  if (!aba) return { ok: false, erro: mensagemDeFalhaVoz("sem-aba") };
  try {
    const r = (await chrome.tabs.sendMessage(aba, { tipo: "enviarVoz", conversa, base64 } satisfies PedidoAba, { frameId: 0 })) as RespostaPagina;
    if (!r?.ok) return { ok: false, erro: mensagemDeFalhaVoz(r?.motivo ?? "sem-resposta") };
    return { ok: true, dados: "Áudio de voz enviado." };
  } catch {
    return { ok: false, erro: mensagemDeFalhaVoz("sem-resposta") };
  }
}

// desfazer: no Facebook o painel mostra o Desfazer; no WhatsApp ele aparece acima da caixa
type Inserido = { mensagem: string; desfazer: "aba" | "painel" };
async function inserir(texto: string, remetente: chrome.runtime.MessageSender, oferta?: Oferta): Promise<Resposta<Inserido>> {
  const d = await destinoDoClique(remetente);
  if (!d.ok && d.motivo !== "sem-aba") return { ok: false, erro: RECUSAS[d.motivo] };
  if (d.ok && d.onde === "facebook") {
    try {
      const r = (await chrome.tabs.sendMessage(d.id, { tipo: "inserir", texto, oferta } satisfies PedidoAba, { frameId: 0 })) as ResultadoFb;
      if (!r?.ok) return { ok: false, erro: mensagemDeFalhaFb(r?.motivo ?? "nao-entrou", false) };
      await chrome.tabs.update(d.id, { active: true });
      return { ok: true, dados: { mensagem: "Texto inserido", desfazer: "painel" } };
    } catch {
      return { ok: false, erro: "Recarregue a aba do Facebook (F5) e tente de novo." };
    }
  }
  const aba = d.ok ? d.id : await abaDoWhatsApp(remetente);
  if (!aba) return { ok: false, erro: mensagemDeFalha("sem-aba") };
  try {
    const r = (await chrome.tabs.sendMessage(aba, { tipo: "inserir", texto, oferta } satisfies PedidoAba, { frameId: 0 })) as ResultadoInsercao;
    if (r?.ok) {
      await chrome.tabs.update(aba, { active: true });
      return { ok: true, dados: { mensagem: "Texto inserido", desfazer: "aba" } };
    }
    return { ok: false, erro: mensagemDeFalha(r?.motivo ?? "nao-entrou") };
  } catch {
    return { ok: false, erro: "Recarregue a aba do WhatsApp (F5) e tente de novo." };
  }
}

// ---------------------------------------------------------------------------------------------
// Pedidos do painel e da barra que são respondidos pelo script da aba à vista (modo, conversa à
// vista, confirmação de voz, Desfazer e "Você ofereceu agora")

async function pedirAAba(p: PedidoAba, remetente: chrome.runtime.MessageSender): Promise<Resposta> {
  const d = await destinoDoClique(remetente);
  if (!d.ok) return { ok: false, erro: d.motivo === "sem-aba" ? "Abra o WhatsApp Web nesta janela e tente de novo." : RECUSAS[d.motivo] };
  const r = (await chrome.tabs.sendMessage(d.id, p, { frameId: 0 }).catch(() => null)) as Resposta | null;
  return r ?? { ok: false, erro: "Recarregue a página da conversa (F5) e tente de novo." };
}

// catálogo guardado por 2 minutos: o painel, a sugestão e a paleta pedem o mesmo
let cacheCatalogo: { ate: number; resposta: Awaited<ReturnType<typeof carregarCatalogo>> } | null = null;
async function catalogo() {
  if (cacheCatalogo && cacheCatalogo.ate > Date.now()) return cacheCatalogo.resposta;
  const resposta = await carregarCatalogo(supabase, BASE_LOJA);
  if (resposta.ok) cacheCatalogo = { ate: Date.now() + 2 * 60 * 1000, resposta };
  return resposta;
}

async function paleta() {
  const [itens, produtos] = await Promise.all([carregarPaleta(supabase, BASE_LOJA), catalogo()]);
  if (!itens.ok) return itens;
  return { ok: true as const, dados: { ...itens.dados, produtos: produtos.ok ? produtos.dados : [] } };
}

function esquecerCaches() {
  esquecerVitrine();
  esquecerLinkDaVitrine();
  cacheCatalogo = null;
}

// ---------------------------------------------------------------------------------------------
// Fluxos automáticos: o motor roda na aba do WhatsApp; aqui ficam o banco, o selo do ícone e o
// caminho do painel até a aba.

// dados das variáveis ({negocio}, {pix}...) guardados por 2 minutos: cada envio de texto usa
let cacheDados: { ate: number; dados: DadosDaConta } | null = null;
async function dadosDoEnvio(): Promise<DadosDaConta> {
  if (cacheDados && cacheDados.ate > Date.now()) return cacheDados.dados;
  const { dados, falhou } = await lerDadosDasVariaveis(supabase, BASE_LOJA);
  // uma falha (rede, sessão) com tudo vazio não fica presa por 2 minutos: a próxima chamada tenta de novo
  const vazio = !dados.negocio && !dados.pix && !dados.endereco && !dados.telefone;
  if (!(falhou && vazio)) cacheDados = { ate: Date.now() + 2 * 60 * 1000, dados };
  return dados;
}

// Selo no ícone da extensão: "AUTO" com os fluxos ligados, o número de conversas rodando, nada desligado
async function selo(ligado: boolean, rodando = 0, pausados = 0) {
  try {
    await chrome.action.setBadgeText({ text: !ligado ? "" : rodando > 0 ? String(Math.min(rodando, 99)) : "AUTO" });
    await chrome.action.setBadgeBackgroundColor({ color: pausados > 0 && rodando === 0 ? "#b26a00" : "#1f8a4c" });
    await chrome.action.setTitle({ title: ligado ? "Fluxos ligados" + (rodando ? ": " + rodando + " rodando" : "") : "Marcon" });
  } catch {
    // navegador sem selo: segue sem
  }
}
chrome.storage.local.get(CHAVE_FLUXOS_LIGADOS).then((r) => selo(r[CHAVE_FLUXOS_LIGADOS] === true)).catch(() => {});
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area === "local" && CHAVE_FLUXOS_LIGADOS in mudou) void selo(mudou[CHAVE_FLUXOS_LIGADOS].newValue === true);
});

let interruptorGravado: { ligado: boolean; em: number } | null = null;

// Id deste navegador (0083): cada extensão grava o próprio "Fluxos ligados" na conta
const CHAVE_DISPOSITIVO = "marcon_dispositivo";
async function idDoDispositivo(): Promise<string> {
  const atual = (await chrome.storage.local.get(CHAVE_DISPOSITIVO))[CHAVE_DISPOSITIVO];
  if (typeof atual === "string" && /^[0-9a-f-]{36}$/.test(atual)) return atual;
  const novo = crypto.randomUUID();
  await chrome.storage.local.set({ [CHAVE_DISPOSITIVO]: novo });
  return novo;
}

async function atenderMotor(p: PedidoMotor): Promise<Resposta> {
  switch (p.tipo) {
    case "motorFluxos":
      return fluxosAtivos(supabase);
    case "motorIniciar":
      return { ok: true, dados: await iniciarExecucao(supabase, p.execucao) };
    case "motorAtualizar":
      return atualizarExecucao(supabase, String(p.id ?? ""), p.mudanca);
    case "motorReservar":
      return { ok: true, dados: await reservarEnvio(supabase, p.envio) };
    case "motorConteudo":
      return conteudoDoNo(supabase, p.no, dadosDoEnvio, BASE_LOJA);
    case "motorMudou":
      await selo(p.ligado === true, Number(p.rodando) || 0, Number(p.pausados) || 0);
      // O app mostra o estado guardado na conta, com a hora: grava quando o motor abre, quando o valor
      // muda e de 10 em 10 minutos (a aba avisa). Informação velha o app mostra como "Não sei".
      if (interruptorGravado?.ligado !== (p.ligado === true) || Date.now() - (interruptorGravado?.em ?? 0) > 9 * 60 * 1000) {
        const valor = p.ligado === true;
        interruptorGravado = { ligado: valor, em: Date.now() };
        await gravarInterruptor(supabase, valor, await idDoDispositivo()).catch(() => {
          interruptorGravado = null;
        });
      }
      return { ok: true, dados: null };
    default:
      return { ok: false, erro: "Pedido desconhecido." };
  }
}

// a aba que roda o motor (só uma roda; as outras respondem ativo: false)
async function pedirAoMotor(pedido: PedidoAba): Promise<RetratoMotor | null> {
  const abas = await chrome.tabs.query({ url: WHATSAPP + "*" });
  for (const aba of abas) {
    if (!aba.id) continue;
    const r = (await chrome.tabs.sendMessage(aba.id, pedido, { frameId: 0 }).catch(() => null)) as Resposta<RetratoMotor> | null;
    if (r?.ok && r.dados.ativo) return r.dados;
  }
  return null;
}

// Início à mão: o sw confere o fluxo com o login do dono e passa à aba que roda o motor
type ResultadoDisparo = { ok: true } | { ok: false; motivo: string };
async function dispararFluxo(p: { fluxoId: string; conversa: string; nome: string }): Promise<Resposta<ResultadoDisparo>> {
  const { data: sessao } = await supabase.auth.getSession();
  if (!sessao.session) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const conversa = String(p.conversa ?? "");
  if (tipoDaConversa(conversa) === "proibida") return { ok: true, dados: { ok: false, motivo: "proibida" } };
  const lido = await fluxoParaDisparo(supabase, String(p.fluxoId ?? ""));
  if (!lido.ok) return { ok: true, dados: { ok: false, motivo: lido.motivo } };
  const nome = String(p.nome ?? "").slice(0, 80);
  const abas = await chrome.tabs.query({ url: WHATSAPP + "*" });
  for (const aba of abas) {
    if (!aba.id) continue;
    const r = (await chrome.tabs
      .sendMessage(aba.id, { tipo: "dispararFluxo", fluxo: lido.fluxo, conversa, nome } satisfies PedidoAba, { frameId: 0 })
      .catch(() => null)) as Resposta<ResultadoDisparo> | null;
    if (r?.ok && !(r.dados.ok === false && r.dados.motivo === "sem-motor")) return r;
  }
  return { ok: true, dados: { ok: false, motivo: "sem-motor" } };
}

function erroDoGrafo(bruto: unknown): string | null {
  const v = validarGrafo(lerGrafo(bruto));
  return v.ok ? null : "Arrume o fluxo no app antes de ligar: " + v.erros[0].mensagem;
}

async function painelDosFluxos(): Promise<Resposta<{ ligado: boolean; motor: RetratoMotor | null; historico: HistoricoFluxos; guardados: string[]; gratis: boolean }>> {
  const [ligado, motor, historico] = await Promise.all([
    chrome.storage.local.get(CHAVE_FLUXOS_LIGADOS).then((r) => r[CHAVE_FLUXOS_LIGADOS] === true),
    pedirAoMotor({ tipo: "fluxosEstado" }),
    historicoFluxos(supabase),
  ]);
  if (!historico.ok) return historico;
  const b = await bloqueadosDaConta(supabase);
  return { ok: true, dados: { ligado, motor, historico: historico.dados, guardados: b.fluxos, gratis: b.gratis } };
}

// ---------------------------------------------------------------------------------------------

async function atender(p: Pedido, remetente: chrome.runtime.MessageSender): Promise<Resposta> {
  switch (p.tipo) {
    case "sessao": {
      const s = await sessaoAtual();
      return { ok: true, dados: s };
    }
    case "entrar":
      return entrar(String(p.email ?? ""), String(p.senha ?? ""));
    case "entrarGoogle":
      return entrarGoogle();
    case "trocarCodigo":
      return trocarCodigo(String(p.code ?? ""));
    case "sair":
      // scope local: sai só da extensão, sem derrubar o login do site no computador e no celular.
      // quem entrar depois liga de novo, passando pela confirmação do risco
      await chrome.storage.local.set({ [CHAVE_FLUXOS_LIGADOS]: false });
      await gravarInterruptor(supabase, false, await idDoDispositivo()).catch(() => {});
      await supabase.auth.signOut({ scope: "local" });
      esquecerCaches();
      return { ok: true, dados: null };
    case "buscar":
      return buscarProdutos(supabase, String(p.termo ?? ""), BASE_LOJA);
    case "respostas":
      return carregarRespostas(supabase, BASE_LOJA);
    case "paleta":
      return paleta();
    case "catalogo":
      return catalogo();
    case "estadoAba":
      return pedirAAba({ tipo: "estado" }, remetente);
    case "modoPainel":
      return pedirAAba({ tipo: "modoPainel", modo: p.modo, salvar: p.salvar }, remetente);
    case "menuRecolhido":
      return pedirAAba({ tipo: "menuRecolhido", aberto: p.aberto === true }, remetente);
    case "confirmarVoz":
      return pedirAAba({ tipo: "confirmarVoz", conversa: String(p.conversa), nome: String(p.nome), titulo: String(p.titulo), duracao: String(p.duracao), rascunho: p.rascunho === true }, remetente);
    case "fecharVoz":
      return pedirAAba({ tipo: "fecharVoz" }, remetente);
    case "desfazer":
      return pedirAAba({ tipo: "desfazer" }, remetente);
    case "vendaFeita":
      return pedirAAba({ tipo: "vendaFeita" }, remetente);
    case "dadosVenda":
      return carregarDadosDaVenda(supabase);
    case "vender": {
      // confere aqui também, para nunca mandar ao servidor algo fora do formato
      const v = validarVendaRapida(p.venda);
      if (!v.ok) return { ok: false, erro: v.erro };
      return enviarVenda(supabase, BASE_LOJA, v.dados);
    }
    case "inserir":
      return inserir(String(p.texto ?? "").slice(0, 4000), remetente, p.oferta);
    case "fotosProduto":
      return fotosDoProduto(supabase, String(p.produtoId ?? ""));
    case "anexarFoto":
      return anexar(await arquivoDaFoto(supabase, String(p.path ?? ""), String(p.nome ?? "foto")), p.alvo, remetente, {
        legenda: p.legenda ? String(p.legenda).slice(0, 1000) : undefined,
        oferta: p.oferta,
      });
    case "midias":
      return listarMidias(supabase);
    case "anexarMidia":
      return anexar(await arquivoDaMidia(supabase, String(p.id ?? "")), p.alvo, remetente);
    case "arquivoMidia":
      return arquivoDaMidia(supabase, String(p.id ?? ""));
    case "conversaAberta":
      return conversaAberta(remetente);
    case "enviarVoz":
      return enviarVoz(String(p.conversa ?? ""), String(p.base64 ?? ""), remetente);
    case "conta":
      return dadosDaConta(supabase);
    case "listarProdutos":
      return listarProdutos(supabase, Number(p.pagina) || 0, BASE_LOJA);
    case "produtosComFoto":
      return produtosComFoto(supabase, String(p.termo ?? ""), BASE_LOJA);
    case "alvo":
      return { ok: true, dados: await alvoDoClique(remetente) };
    case "destino": {
      const d = await destinoDoClique(remetente);
      return { ok: true, dados: d.ok ? d.onde : null };
    }
    case "anexarAudio": {
      const base64 = String(p.base64 ?? "");
      if (!base64 || base64.length > 20 * 1024 * 1024) return { ok: false, erro: "Áudio grande demais para anexar." };
      const nome = String(p.nome ?? "").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 60) || "audio";
      return anexar({ ok: true, dados: { base64, nome: `${nome}.wav`, mime: "audio/wav" } }, p.alvo, remetente);
    }
    case "favoritar":
      return marcarFavorito(supabase, String(p.qual ?? ""), String(p.id ?? ""), p.favorito === true);
    case "favoritos":
      return carregarFavoritos(supabase, BASE_LOJA);
    case "fluxosPainel":
      return painelDosFluxos();
    case "ligarFluxos":
      // o motor da aba ouve a mudança (chrome.storage) e liga ou desliga na hora
      await chrome.storage.local.set({ [CHAVE_FLUXOS_LIGADOS]: p.ligado === true });
      await gravarInterruptor(supabase, p.ligado === true, await idDoDispositivo()).catch(() => {});
      return { ok: true, dados: null };
    case "ligarFluxo": {
      const r = await ligarFluxo(supabase, String(p.id ?? ""), p.ativo === true, erroDoGrafo);
      if (r.ok) await pedirAoMotor({ tipo: "recarregarFluxos" });
      return r;
    }
    case "pararFluxo":
    case "retomarFluxo":
      return { ok: true, dados: await pedirAoMotor({ tipo: p.tipo, conversa: String(p.conversa ?? "") }) };
    case "recarregarFluxos":
      return { ok: true, dados: await pedirAoMotor({ tipo: "recarregarFluxos" }) };
    case "dispararFluxo":
      return dispararFluxo(p);
    case "encerrarExecucao":
      return atualizarExecucao(supabase, String(p.id ?? ""), { estado: "interrompida", no: null, passo: "Encerrado no painel", motivo: "Encerrado por você no painel." });
    case "fecharPainel":
      if (remetente.tab?.id) chrome.tabs.sendMessage(remetente.tab.id, { tipo: "alternarPainel" } satisfies PedidoAba, { frameId: 0 }).catch(() => {});
      return { ok: true, dados: null };
    default:
      return { ok: false, erro: "Pedido desconhecido." };
  }
}

chrome.runtime.onMessage.addListener((pedido: Pedido | PedidoMotor, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id) return false;
  // O script da aba do WhatsApp (quadro principal) só pede o que o motor dos fluxos usa: carregar os
  // fluxos ligados, registrar execução e envio e montar o conteúdo de um passo. Nada além disso.
  const daAba = !remetente.url?.startsWith(ORIGEM) && remetente.tab?.url?.startsWith(WHATSAPP) && remetente.frameId === 0;
  if (daAba) {
    if (!PEDIDOS_DA_ABA.includes((pedido as PedidoMotor).tipo)) return false;
    // paleta "/" e catálogo da sugestão: só leitura dos itens e produtos do próprio dono
    const doDono = (pedido as Pedido).tipo;
    if (doDono === "paleta" || doDono === "catalogo") {
      (doDono === "paleta" ? paleta() : catalogo())
        .then(responder)
        .catch(() => responder({ ok: false, erro: "Algo deu errado." } satisfies Resposta));
      return true;
    }
    atenderMotor(pedido as PedidoMotor)
      .then(responder)
      .catch(() => responder({ ok: false, erro: "Algo deu errado." } satisfies Resposta));
    return true;
  }
  // O resto só das páginas da própria extensão (painel, barra de favoritos e retorno)
  if (!remetente.url?.startsWith(ORIGEM)) return false;
  if (PEDIDOS_DO_MOTOR.includes((pedido as PedidoMotor).tipo)) return false;
  atender(pedido as Pedido, remetente)
    .then(responder)
    .catch(() => responder({ ok: false, erro: "Algo deu errado. Tente de novo." } satisfies Resposta));
  return true;
});
