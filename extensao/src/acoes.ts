// O que um clique do dono faz com um item, igual no painel e na barra de favoritos: inserir o texto na
// caixa do WhatsApp, abrir a prévia do anexo ou mandar UM áudio de voz para a conversa aberta.
// Nada sai sem o clique do dono; o áudio, por padrão, ainda pergunta o nome da conversa.
import { pedir, type Alvo, type ResultadoAnexar } from "./mensagens.ts";
import { deBase64, paraBase64, type ArquivoAnexo } from "./base64.ts";
import { codificaOpus, paraOggOpus } from "./ogg-opus.ts";
import { CHAVE_FLUXOS_LIGADOS, lerAjustes } from "./ajustes.ts";
import { paraWav } from "./wav.ts";
import { TEXTO_INCERTO } from "./conversa-fb.ts";
import type { Onde } from "./destino.ts";
import { avisar, h } from "./ui.ts";

// Texto vazio (resposta em que toda linha usa um dado que a conta não tem): avisa e não insere.
export const SEM_TEXTO = "Falta dado na conta para esta mensagem. Preencha em Configurações, no Marcon.";

export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = h("textarea", {});
    t.value = texto;
    t.style.cssText = "position:fixed;opacity:0";
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  }
}

// Inserir na caixa do WhatsApp (sem enviar). Sem a caixa, copia para o dono colar.
// true quando o texto entrou ou foi copiado.
export async function inserirNaConversa(texto: string, aoPerderSessao?: (erro: string) => void): Promise<boolean> {
  if (!texto.trim()) {
    avisar(SEM_TEXTO, true);
    return false;
  }
  const r = await pedir<string>({ tipo: "inserir", texto });
  if (r.ok) {
    avisar(r.dados);
    return true;
  }
  if (r.erro.includes("sessão") && aoPerderSessao) {
    aoPerderSessao(r.erro);
    return false;
  }
  // Plano B automático: o texto já vai para a área de transferência.
  const copiou = await copiar(texto);
  // Facebook sem confirmação: o texto pode ter entrado. Colar por cima escreveria em dobro, então o
  // aviso não manda colar e a sequência não avança.
  if (r.erro === TEXTO_INCERTO) {
    avisar(copiou ? `${r.erro} Deixei o texto copiado: cole só se ele não estiver na caixa.` : r.erro, true);
    return false;
  }
  avisar(copiou ? `${r.erro} Já copiei o texto: clique na caixa e cole.` : r.erro, true);
  return copiou;
}

// Plano B do Anexar: salva o arquivo no computador para o dono arrastar para a conversa
export function baixarArquivo(a: ArquivoAnexo) {
  const url = URL.createObjectURL(new Blob([deBase64(a.base64)], { type: a.mime }));
  const link = h("a", { href: url, download: a.nome });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// A conversa escolhida agora. Pedido no clique, antes de baixar ou converter o arquivo.
async function alvoDeAgora(): Promise<Alvo> {
  const r = await pedir<Alvo>({ tipo: "alvo" });
  return r.ok ? r.dados : { ok: false, mensagem: r.erro };
}

export type PedidoDeAnexo = { tipo: "anexarFoto"; path: string; nome: string } | { tipo: "anexarMidia"; id: string };

export async function pedirAnexo(p: PedidoDeAnexo) {
  const alvo = await alvoDeAgora();
  return pedir<ResultadoAnexar>({ ...p, alvo });
}

// Anexar: o arquivo vai para a prévia de anexo da conversa. Quem envia é o dono, na prévia.
// true quando a prévia abriu.
export async function anexarComBotao(p: PedidoDeAnexo, botao: HTMLButtonElement, aoPerderSessao?: (erro: string) => void): Promise<boolean> {
  if (botao.disabled) return false;
  // botão de texto mostra "Anexando..."; miniatura de foto e chip só escurecem (classe ocupado)
  const antes = [...botao.childNodes];
  const deTexto = botao.children.length === 0;
  botao.disabled = true;
  if (deTexto) botao.textContent = "Anexando...";
  else botao.classList.add("ocupado");
  const r = await pedirAnexo(p);
  botao.disabled = false;
  botao.classList.remove("ocupado");
  if (deTexto) botao.replaceChildren(...antes);
  if (!r.ok) {
    if (r.erro.includes("sessão") && aoPerderSessao) aoPerderSessao(r.erro);
    else avisar(r.erro, true);
    return false;
  }
  if (r.dados.anexou) {
    avisar(r.dados.mensagem);
    return true;
  }
  const arquivo = r.dados.arquivo;
  avisar(r.dados.mensagem, true, arquivo ? { rotulo: "Baixar", fazer: () => baixarArquivo(arquivo) } : undefined);
  return false;
}

// ---------------------------------------------------------------------------------------------
// Áudio de voz: converte para OGG/Opus aqui, pergunta qual conversa está aberta no WhatsApp, mostra o
// nome para o dono confirmar e só então manda UM áudio de voz nela. Sem prévia: o clique em Enviar
// da confirmação é o envio. Um por vez (os botões ficam travados até voltar). Com "Perguntar antes
// de enviar áudio" desligado nos Ajustes, o clique no áudio já é o envio, para a conversa aberta.

let vozOcupada = false;

// ---- botão de áudio conforme a conversa à vista: no WhatsApp envia voz; no Facebook só anexa
const ROTULO_VOZ = "Enviar áudio de voz";
const ROTULO_FB = "Anexar áudio";
const ROTULO_VOZ_CURTO = "Enviar voz";
const ROTULO_FB_CURTO = "Anexar";
let destinoVisto: Onde | null = null;

export const rotuloAudio = (curto = false) =>
  destinoVisto === "facebook" ? (curto ? ROTULO_FB_CURTO : ROTULO_FB) : curto ? ROTULO_VOZ_CURTO : ROTULO_VOZ;

// rótulo trocado há menos que isto: o clique pode ter sido dado lendo o rótulo antigo
const RECEM_TROCADO_MS = 1500;

// rótulo curto: o aria-label leva o nome completo e o do item ("Enviar áudio de voz {título}")
const nomeAcessivel = (titulo: string | null | undefined) => (titulo ? `${rotuloAudio(false)} ${titulo}` : rotuloAudio(false));

export function marcarBotaoDeAudio(botao: HTMLButtonElement, curto = false, titulo?: string) {
  botao.setAttribute("data-rotulo-audio", curto ? "curto" : "longo");
  if (titulo) botao.setAttribute("data-titulo-audio", titulo);
  botao.textContent = rotuloAudio(curto);
  if (curto) botao.setAttribute("aria-label", nomeAcessivel(titulo));
}

export async function atualizarDestino() {
  const r = await pedir<Onde | null>({ tipo: "destino" });
  if (!r.ok) return;
  const mudou = destinoVisto !== r.dados;
  destinoVisto = r.dados;
  for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-rotulo-audio]")) {
    const curto = b.getAttribute("data-rotulo-audio") === "curto";
    const texto = rotuloAudio(curto);
    if (b.disabled || b.textContent === texto) continue;
    b.textContent = texto;
    if (curto) b.setAttribute("aria-label", nomeAcessivel(b.getAttribute("data-titulo-audio")));
    b.dataset.trocadoEm = String(Date.now());
  }
  if (mudou) window.dispatchEvent(new CustomEvent("marcon-destino", { detail: destinoVisto }));
}

// Facebook: converte para WAV (o formato que aparece como mensagem de voz) e põe na prévia da
// conversa escolhida no clique. Quem envia é o dono. O botão já chega travado.
async function anexarAudioNoFacebook(
  titulo: string,
  obterBytes: () => Promise<ArrayBuffer | string>,
  rotulo: (t: string) => void,
  aoPerderSessao?: (erro: string) => void,
): Promise<boolean> {
  const alvo = await alvoDeAgora();
  if (!alvo.ok || alvo.onde !== "facebook") {
    avisar(alvo.ok ? "A conversa à vista mudou. Nada foi anexado. Confira e clique de novo." : alvo.mensagem, true);
    return false;
  }
  rotulo("Preparando...");
  const bytes = await obterBytes();
  if (typeof bytes === "string") {
    if (bytes.includes("sessão") && aoPerderSessao) aoPerderSessao(bytes);
    else avisar(bytes, true);
    return false;
  }
  let wav: ArrayBuffer;
  try {
    wav = await paraWav(bytes);
  } catch (e) {
    avisar((e as Error)?.message === "longo" ? "Áudio longo demais para anexar (até 5 minutos)." : "Não deu para converter esse áudio.", true);
    return false;
  }
  rotulo("Anexando...");
  const r = await pedir<ResultadoAnexar>({ tipo: "anexarAudio", base64: paraBase64(new Uint8Array(wav)), nome: titulo, alvo });
  if (!r.ok) {
    avisar(r.erro, true);
    return false;
  }
  if (r.dados.anexou) {
    avisar(r.dados.mensagem);
    return true;
  }
  const arquivo = r.dados.arquivo;
  avisar(r.dados.mensagem, true, arquivo ? { rotulo: "Baixar", fazer: () => baixarArquivo(arquivo) } : undefined);
  return false;
}

// Confirmação por cima da página com o nome da conversa. true só no clique em Enviar.
export function confirmarEnvio(nome: string, titulo: string, rascunho: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const fundo = h("div", { class: "confirmar-fundo" });
    // o nome da conversa aberta fica no próprio botão: o clique manda para quem está escrito nele
    const enviar = h("button", { class: "btn btn-principal botao-para", type: "button" }, `Enviar para ${nome.length > 40 ? `${nome.slice(0, 39)}…` : nome}`);
    const cancelar = h("button", { class: "btn btn-secundario", type: "button" }, "Cancelar");
    const fechar = (ok: boolean) => {
      fundo.remove();
      document.removeEventListener("keydown", tecla);
      resolve(ok);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar(false);
    enviar.addEventListener("click", () => fechar(true));
    cancelar.addEventListener("click", () => fechar(false));
    fundo.append(
      h(
        "div",
        { class: "confirmar", role: "dialog", "aria-modal": "true", "aria-label": "Confirmar envio do áudio de voz" },
        h("strong", {}, "Enviar áudio de voz?"),
        h("span", { class: "detalhe" }, titulo),
        h("span", { class: "confirmar-para" }, "Para: ", h("b", {}, nome)),
        h("span", { class: "detalhe" }, "Vai direto para a conversa, como mensagem de voz."),
        rascunho ? h("span", { class: "confirmar-aviso" }, "Tem texto na caixa de mensagem que ainda não saiu. Se enviar agora, o áudio chega antes dele.") : null,
        enviar,
        cancelar,
      ),
    );
    document.body.append(fundo);
    document.addEventListener("keydown", tecla);
    cancelar.focus();
  });
}

// Confirmação ao começar uma sequência: para quem vai (WhatsApp) e quantos passos. Nada é enviado aqui:
// confirmar só liga o avanço passo a passo. true só no clique em Começar.
export function confirmarSequencia(titulo: string, passos: number, nome: string | null, rascunho: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const fundo = h("div", { class: "confirmar-fundo" });
    // o nome da conversa fica no próprio botão: o clique começa com quem está escrito nele
    const curto = nome === null ? null : nome.length > 40 ? `${nome.slice(0, 39)}…` : nome;
    const comecar = h("button", { class: "btn btn-principal botao-para", type: "button" }, curto === null ? "Começar" : `Começar com ${curto}`);
    const cancelar = h("button", { class: "btn btn-secundario", type: "button" }, "Cancelar");
    const fechar = (ok: boolean) => {
      fundo.remove();
      document.removeEventListener("keydown", tecla);
      resolve(ok);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar(false);
    comecar.addEventListener("click", () => fechar(true));
    cancelar.addEventListener("click", () => fechar(false));
    fundo.append(
      h(
        "div",
        { class: "confirmar", role: "dialog", "aria-modal": "true", "aria-label": "Confirmar o começo da sequência" },
        h("strong", {}, "Começar sequência?"),
        h("span", { class: "detalhe" }, `${titulo} · ${passos === 1 ? "1 passo" : `${passos} passos`}`),
        nome === null ? null : h("span", { class: "confirmar-para" }, "Para: ", h("b", {}, nome)),
        rascunho ? h("span", { class: "confirmar-aviso" }, "Tem texto na caixa que ainda não saiu. O primeiro passo entra junto dele.") : null,
        comecar,
        cancelar,
      ),
    );
    document.body.append(fundo);
    document.addEventListener("keydown", tecla);
    cancelar.focus();
  });
}

// Pede a conversa aberta e mostra a confirmação. No Facebook não há nome (a conversa não é lida): só o
// título e os passos. Sem conversa aberta, avisa e não começa. true quando o dono confirmou.
export async function confirmarComecoDeSequencia(titulo: string, passos: number, aoAbrir?: { abrir: () => void; fechar: () => void }): Promise<boolean> {
  const onde = await pedir<Onde | null>({ tipo: "destino" });
  if (!onde.ok) {
    avisar(onde.erro, true);
    return false;
  }
  let nome: string | null = null;
  let rascunho = false;
  if (onde.dados !== "facebook") {
    const c = await pedir<{ id: string; nome: string; rascunho?: boolean }>({ tipo: "conversaAberta" });
    if (!c.ok) {
      avisar(c.erro, true);
      return false;
    }
    nome = c.dados.nome;
    rascunho = c.dados.rascunho === true;
  }
  aoAbrir?.abrir();
  const sim = await confirmarSequencia(titulo, passos, nome, rascunho);
  aoAbrir?.fechar();
  return sim;
}

// Confirmação ao iniciar um fluxo à mão: para quem vai e o que muda. As mensagens saem sozinhas depois
// do clique, com as esperas do fluxo. true só no clique em Iniciar.
export function confirmarFluxo(titulo: string, nome: string, rascunho: boolean, geralDesligado: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const fundo = h("div", { class: "confirmar-fundo" });
    const curto = nome.length > 40 ? `${nome.slice(0, 39)}…` : nome;
    const iniciar = h("button", { class: "btn btn-principal botao-para", type: "button" }, `Iniciar com ${curto}`);
    const cancelar = h("button", { class: "btn btn-secundario", type: "button" }, "Cancelar");
    const fechar = (ok: boolean) => {
      fundo.remove();
      document.removeEventListener("keydown", tecla);
      resolve(ok);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar(false);
    iniciar.addEventListener("click", () => fechar(true));
    cancelar.addEventListener("click", () => fechar(false));
    fundo.append(
      h(
        "div",
        { class: "confirmar", role: "dialog", "aria-modal": "true", "aria-label": "Confirmar o início do fluxo" },
        h("strong", {}, "Iniciar fluxo?"),
        h("span", { class: "detalhe" }, titulo),
        h("span", { class: "confirmar-para" }, "Para: ", h("b", {}, nome)),
        h("span", { class: "detalhe" }, "As mensagens saem sozinhas, com as esperas do fluxo. Escrever na conversa pausa."),
        geralDesligado ? h("span", { class: "detalhe" }, "Só este fluxo roda. Os automáticos seguem desligados.") : null,
        rascunho ? h("span", { class: "confirmar-aviso" }, "Tem texto na caixa. Se você enviar, o fluxo pausa.") : null,
        iniciar,
        cancelar,
      ),
    );
    document.body.append(fundo);
    document.addEventListener("keydown", tecla);
    cancelar.focus();
  });
}

// Pede a conversa aberta e mostra a confirmação. Facebook: não roda. O id que o dono viu na confirmação
// é o que vai para o motor (trocar de conversa depois não muda o destino).
export async function confirmarInicioDeFluxo(titulo: string, aoAbrir?: { abrir: () => void; fechar: () => void }): Promise<{ conversa: string; nome: string } | null> {
  const onde = await pedir<Onde | null>({ tipo: "destino" });
  if (!onde.ok) {
    avisar(onde.erro, true);
    return null;
  }
  if (onde.dados === "facebook") {
    avisar("Fluxo só roda no WhatsApp Web.", true);
    return null;
  }
  const c = await pedir<{ id: string; nome: string; rascunho?: boolean }>({ tipo: "conversaAberta" });
  if (!c.ok) {
    avisar(c.erro, true);
    return null;
  }
  // lido direto do armazenamento da extensão: leve (sem o histórico do painel)
  let geralDesligado = false;
  try {
    geralDesligado = (await chrome.storage.local.get(CHAVE_FLUXOS_LIGADOS))[CHAVE_FLUXOS_LIGADOS] !== true;
  } catch {
    // sem armazenamento: não mostra o aviso extra
  }
  aoAbrir?.abrir();
  const sim = await confirmarFluxo(titulo, c.dados.nome, c.dados.rascunho === true, geralDesligado);
  aoAbrir?.fechar();
  return sim ? { conversa: c.dados.id, nome: c.dados.nome } : null;
}

// Texto do aviso vermelho para cada recusa do início à mão
export function mensagemDeFalhaFluxo(motivo: string, titulo: string, nome: string): string {
  switch (motivo) {
    case "desligado":
      return `Ligue o fluxo ${titulo} para iniciar.`;
    case "invalido":
      return "Arrume o fluxo no Marcon antes de iniciar.";
    case "sem-motor":
      return "Abra o WhatsApp Web neste navegador para iniciar.";
    case "ocupada":
      return `${nome} já tem um fluxo rodando. Pare ele na aba Fluxos antes.`;
    case "repetido":
      return `Este fluxo já rodou com ${nome} há pouco.`;
    case "limite":
      return "Chegou ao limite de 300 fluxos por dia.";
    case "proibida":
      return "Fluxo não roda em status, lista de transmissão nem canal.";
    case "grupo":
      return "Este fluxo não vale para grupos. Ligue grupos no Iniciar do fluxo.";
    default:
      return "Não deu para iniciar o fluxo. Tente de novo.";
  }
}

// Fluxo completo do clique em Iniciar: confirma com o dono, pede o início e avisa o resultado.
// true quando o fluxo começou.
export async function iniciarFluxoComConfirmacao(fluxoId: string, titulo: string, aoAbrir?: { abrir: () => void; fechar: () => void }): Promise<boolean> {
  const alvo = await confirmarInicioDeFluxo(titulo, aoAbrir);
  if (!alvo) return false;
  const r = await pedir<{ ok: true } | { ok: false; motivo: string }>({ tipo: "dispararFluxo", fluxoId, conversa: alvo.conversa, nome: alvo.nome });
  if (!r.ok) {
    avisar(r.erro, true);
    return false;
  }
  if (!r.dados.ok) {
    avisar(mensagemDeFalhaFluxo(r.dados.motivo, titulo, alvo.nome), true);
    return false;
  }
  avisar(`Fluxo iniciado com ${alvo.nome}.`);
  return true;
}

export async function enviarAudioDeVoz(
  titulo: string,
  obterBytes: () => Promise<ArrayBuffer | string>,
  botao: HTMLButtonElement,
  aoPerderSessao?: (erro: string) => void,
  // a barra de favoritos cresce para mostrar a confirmação e volta ao tamanho no fim; sempre: pergunta
  // mesmo com o ajuste desligado (na barra, o chip fica colado na caixa: clique errado não vira envio)
  aoConfirmar?: { abrir: () => void; fechar: () => void; sempre?: boolean },
): Promise<boolean> {
  if (vozOcupada) {
    avisar("Termine o áudio anterior primeiro.", true);
    return false;
  }
  // TRAVA ANTES DE QUALQUER ESPERA: sem isso, um clique duplo manda o mesmo áudio duas vezes
  vozOcupada = true;
  const rotuloNoClique = botao.textContent;
  // medido NO CLIQUE: a resposta do service worker pode demorar e esconder que o rótulo acabou de mudar
  const trocadoEm = Number(botao.dataset.trocadoEm ?? 0);
  const recemTrocado = trocadoEm > 0 && Date.now() - trocadoEm < RECEM_TROCADO_MS;
  const antes = [...botao.childNodes];
  const deTexto = botao.children.length === 0;
  const rotulo = (t: string) => (deTexto ? (botao.textContent = t) : botao.classList.add("ocupado"));
  botao.disabled = true;
  try {
    const onde = await pedir<Onde | null>({ tipo: "destino" });
    if (!onde.ok) {
      avisar(onde.erro, true);
      return false;
    }
    // o botão dizia "Anexar áudio" e a conversa à vista agora é do WhatsApp (onde o clique pode enviar
    // direto), ou o rótulo acabou de trocar sob o cursor: não faz nada e pede outro clique
    const dizia = rotuloNoClique === ROTULO_FB || rotuloNoClique === ROTULO_FB_CURTO ? "facebook" : null;
    if ((dizia === "facebook" && onde.dados !== "facebook") || recemTrocado) {
      avisar("A conversa à vista mudou. Nada foi enviado. Confira e clique de novo.", true);
      return false;
    }
    if (onde.dados === "facebook") return await anexarAudioNoFacebook(titulo, obterBytes, rotulo, aoPerderSessao);
    if (!codificaOpus()) {
      avisar("Este navegador não converte áudio para mensagem de voz. Use o Brave ou o Chrome atualizado.", true);
      return false;
    }
    rotulo("Preparando...");
    // sem pergunta, o destino é a conversa aberta NO CLIQUE: guarda agora e confere de novo antes de
    // mandar (a conversão leva segundos; trocar de conversa no meio não pode mudar o destino)
    const ajustes = await lerAjustes();
    const perguntar = ajustes.perguntarAudio || aoConfirmar?.sempre === true;
    let doClique: { id: string; nome: string } | null = null;
    if (!perguntar) {
      const c0 = await pedir<{ id: string; nome: string }>({ tipo: "conversaAberta" });
      if (!c0.ok) {
        avisar(c0.erro, true);
        return false;
      }
      doClique = c0.dados;
    }
    const bytes = await obterBytes();
    if (typeof bytes === "string") {
      if (bytes.includes("sessão") && aoPerderSessao) aoPerderSessao(bytes);
      else avisar(bytes, true);
      return false;
    }
    let ogg: Uint8Array;
    try {
      ogg = (await paraOggOpus(bytes)).ogg;
    } catch (e) {
      avisar((e as Error)?.message === "longo" ? "Áudio longo demais para mensagem de voz (até 15 minutos)." : "Não deu para converter esse áudio para mensagem de voz.", true);
      return false;
    }
    const c = await pedir<{ id: string; nome: string; rascunho?: boolean }>({ tipo: "conversaAberta" });
    if (!c.ok) {
      avisar(c.erro, true);
      return false;
    }
    if (doClique && doClique.id !== c.dados.id) {
      avisar("A conversa aberta mudou enquanto o áudio era preparado. Nada foi enviado. Confira e clique de novo.", true);
      return false;
    }
    if (perguntar) {
      rotulo("Confirme...");
      aoConfirmar?.abrir();
      const sim = await confirmarEnvio(c.dados.nome, titulo, c.dados.rascunho === true);
      aoConfirmar?.fechar();
      if (!sim) return false;
    }
    rotulo("Enviando...");
    const r = await pedir<string>({ tipo: "enviarVoz", conversa: c.dados.id, base64: paraBase64(ogg) });
    if (!r.ok) {
      avisar(r.erro, true);
      return false;
    }
    // sem a pergunta, o aviso do texto na caixa vem depois: o áudio chegou antes dele
    avisar(
      !perguntar && c.dados.rascunho
        ? `Áudio de voz enviado para ${c.dados.nome}. O texto que está na caixa ainda não saiu.`
        : `Áudio de voz enviado para ${c.dados.nome}.`,
    );
    return true;
  } finally {
    vozOcupada = false;
    botao.disabled = false;
    botao.classList.remove("ocupado");
    if (deTexto) botao.replaceChildren(...antes);
    void atualizarDestino();
  }
}

// bytes de um áudio da biblioteca (ou a mensagem de erro)
export async function bytesDaMidia(id: string): Promise<ArrayBuffer | string> {
  const r = await pedir<ArquivoAnexo>({ tipo: "arquivoMidia", id });
  return r.ok ? deBase64(r.dados.base64).buffer : r.erro;
}
