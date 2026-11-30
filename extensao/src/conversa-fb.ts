// Conversa do Facebook (chat flutuante, Mensagens e conversas do Marketplace), só com o clique do dono:
// coloca texto na caixa ou um arquivo na prévia de anexo. NUNCA envia: não aperta Enter e não clica em
// botão nenhum. Não lê mensagens: só olha a caixa de escrever, o rótulo dela e a lista de anexos.
//
// Onde escrever (teste real de 30/11/2026): cada conversa tem uma região própria, "Compositor do
// Threads". As caixas de comentário e de publicação usam o mesmo editor, mas ficam fora dela. Sem a
// região, nada é escrito. Com mais de uma conversa aberta, vale a última caixa em que o dono clicou;
// sem isso, nada é escrito (na dúvida sobre o destino, a extensão não faz nada).
import { inserirNaCaixa } from "./inserir.ts";

export const REGIOES = [
  '[role="region"][aria-label="Compositor do Threads"]',
  '[role="region"][aria-label="Thread composer"]',
  "[data-marcon-fb]", // página de simulação local
];
const SELETOR_REGIAO = REGIOES.join(",");
const SELETOR_CAIXA = '[contenteditable="true"][role="textbox"]';

export type MotivoFb = "sem-conversa" | "varias" | "layout" | "nao-entrou" | "nao-abriu";

export type ResultadoFb = { ok: true; nome: string } | { ok: false; motivo: MotivoFb };

// "Escrever para Fulano" vira "Fulano". Outro formato: sem nome.
export function nomeDaConversa(rotulo: string | null | undefined): string {
  const m = /^(?:Escrever para|Write to)\s+(.+)$/i.exec((rotulo ?? "").trim());
  return m ? m[1].trim() : "";
}

// O Facebook não entende a formatação do WhatsApp (*negrito*, _itálico_, ~riscado~): os sinais
// apareceriam na mensagem. Tira só os pares em volta de um trecho; sublinhado no meio de link ou
// código fica como está.
export function semMarcasDoWhatsApp(texto: string): string {
  return texto.replace(/(^|[\s(])([*_~])(?=\S)([^\n]*?\S)\2(?=$|[\s).,!?:;])/gm, "$1$3");
}

// Regra do destino, separada do DOM para ser testada
export function escolherCaixa<T>(caixas: T[], ultima: T | null): { ok: true; caixa: T } | { ok: false; motivo: "sem-conversa" | "varias" } {
  if (caixas.length === 0) return { ok: false, motivo: "sem-conversa" };
  if (caixas.length === 1) return { ok: true, caixa: caixas[0] };
  if (ultima !== null && caixas.includes(ultima)) return { ok: true, caixa: ultima };
  return { ok: false, motivo: "varias" };
}

export function caixasDeConversa(doc: Document = document): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>(SELETOR_REGIAO)]
    .flatMap((r) => [...r.querySelectorAll<HTMLElement>(SELETOR_CAIXA)])
    .filter((c) => c.getClientRects().length > 0);
}

let ultimaCaixa: HTMLElement | null = null;

// Guarda a última caixa de conversa em que o cursor entrou (só o elemento, nada do que está escrito)
export function acompanharCaixa(doc: Document = document) {
  doc.addEventListener(
    "focusin",
    (ev) => {
      const alvo = ev.target as Element | null;
      const caixa = alvo?.closest?.<HTMLElement>(SELETOR_CAIXA);
      if (caixa?.closest(SELETOR_REGIAO)) ultimaCaixa = caixa;
    },
    true,
  );
}

function destino(doc: Document) {
  return escolherCaixa(caixasDeConversa(doc), ultimaCaixa);
}

export async function inserirNoFacebook(texto: string, doc: Document = document): Promise<ResultadoFb> {
  const d = destino(doc);
  if (!d.ok) return d;
  const r = await inserirNaCaixa(d.caixa, semMarcasDoWhatsApp(texto), doc);
  if (!r.ok) return { ok: false, motivo: "nao-entrou" };
  return { ok: true, nome: nomeDaConversa(d.caixa.getAttribute("aria-label")) };
}

function anexosNaTela(regiao: Element): number {
  return regiao.querySelectorAll('[role="listitem"], img[src^="blob:"]').length;
}

function esperar(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// Uma tentativa por clique. Foto: colar na caixa (como Ctrl+V). O resto (áudio, vídeo e documento):
// pelo seletor de arquivo da própria conversa, porque o Facebook ignora áudio colado, sem avisar.
// Só conta como anexado quando a prévia ganha um item.
export async function anexarNoFacebook(arquivo: File, doc: Document = document, prazo = 6000): Promise<ResultadoFb> {
  const d = destino(doc);
  if (!d.ok) return d;
  const regiao = d.caixa.closest(SELETOR_REGIAO);
  if (!regiao) return { ok: false, motivo: "layout" };
  const antes = anexosNaTela(regiao);
  try {
    if (arquivo.type.startsWith("image/")) {
      const dt = new DataTransfer();
      dt.items.add(arquivo);
      d.caixa.focus();
      d.caixa.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    } else {
      const entrada = regiao.querySelector<HTMLInputElement>('input[type="file"][accept="*/*"]');
      if (!entrada) return { ok: false, motivo: "layout" };
      const dt = new DataTransfer();
      dt.items.add(arquivo);
      entrada.files = dt.files;
      entrada.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } catch {
    return { ok: false, motivo: "nao-abriu" };
  }
  const fim = Date.now() + prazo;
  while (Date.now() < fim) {
    await esperar(150);
    if (anexosNaTela(regiao) > antes) return { ok: true, nome: nomeDaConversa(d.caixa.getAttribute("aria-label")) };
  }
  return { ok: false, motivo: "nao-abriu" };
}

export function mensagemDeFalhaFb(motivo: MotivoFb, anexo: boolean): string {
  switch (motivo) {
    case "sem-conversa":
      return "Abra a conversa no Facebook e tente de novo.";
    case "varias":
      return "Há mais de uma conversa aberta. Clique na caixa da conversa certa e tente de novo.";
    case "layout":
      return anexo
        ? "Não achei o anexo da conversa. O Facebook pode ter mudado. Use Baixar e anexe pelo Facebook."
        : "Não achei a caixa da conversa. O Facebook pode ter mudado. Use Copiar e cole.";
    case "nao-entrou":
      return "O texto não entrou na caixa. Use Copiar e cole na conversa.";
    case "nao-abriu":
      return "O anexo não apareceu na conversa. Use Baixar e anexe pelo Facebook.";
  }
}
