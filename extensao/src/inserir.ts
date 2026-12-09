// Coloca o texto na caixa de mensagem do WhatsApp Web (e na legenda da prévia de foto). Nunca envia:
// não aperta Enter, não clica em botão nenhum. Aqui só se lê a própria caixa, para confirmar que o
// texto entrou; a conversa à vista é lida à parte, só no computador (conversa-aba.ts e pagina.ts).

export type ResultadoInsercao =
  | { ok: true; metodo: "colar" | "digitar" }
  | { ok: false; motivo: "sem-conversa" | "layout" | "nao-entrou" };

// Do mais específico ao mais genérico. A busca de conversas fica em #side e nunca entra.
const SELETORES = [
  '#main footer div[contenteditable="true"][role="textbox"]',
  '#main footer [contenteditable="true"]',
  'footer div[contenteditable="true"][data-tab="10"]',
  '[data-marcon-caixa] [contenteditable="true"]', // página de simulação local
];

export function acharCaixa(doc: Document = document): HTMLElement | null {
  for (const s of SELETORES) {
    const el = doc.querySelector<HTMLElement>(s);
    if (el && !el.closest("#side")) return el;
  }
  return null;
}

function normalizar(t: string): string {
  return t.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

// Põe o cursor no fim do que já estiver escrito, para somar ao rascunho do dono em vez de apagar.
function cursorNoFim(el: HTMLElement) {
  const sel = el.ownerDocument.getSelection();
  if (!sel) return;
  const r = el.ownerDocument.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
}

function entrou(el: HTMLElement, antes: string, texto: string): boolean {
  const depois = normalizar(el.textContent ?? "");
  const primeira = normalizar(texto.split("\n")[0] ?? "");
  return depois !== antes && depois.includes(primeira);
}

// O editor do WhatsApp atualiza a caixa depois do evento (fora do mesmo tique). Esperar antes de
// conferir evita cair no plano 2 e escrever o texto duas vezes.
function esperar(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function inserirTexto(texto: string, doc: Document = document): Promise<ResultadoInsercao> {
  const caixa = acharCaixa(doc);
  if (!caixa) {
    // #main é o painel da conversa aberta. Sem ele, o dono ainda não abriu uma conversa.
    const temConversa = doc.querySelector("#main") || doc.querySelector("[data-marcon-caixa]");
    return { ok: false, motivo: temConversa ? "layout" : "sem-conversa" };
  }
  return inserirNaCaixa(caixa, texto);
}

// o texto da caixa com as quebras de linha (para o Desfazer devolver como estava)
export function textoDaCaixa(caixa: HTMLElement): string {
  return (caixa.innerText ?? caixa.textContent ?? "").replace(/\n+$/, "");
}

export async function inserirNaCaixa(caixa: HTMLElement, texto: string): Promise<ResultadoInsercao> {
  const doc = caixa.ownerDocument;
  caixa.focus();
  cursorNoFim(caixa);
  const antes = normalizar(caixa.textContent ?? "");
  // Já tem rascunho (ou outro produto inserido): começa em linha nova, para não grudar no link
  // nem quebrar o negrito.
  const separar = antes.length > 0;

  // 1) Evento de colar: o editor do WhatsApp trata as quebras de linha como no Ctrl+V.
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", separar ? `\n${texto}` : texto);
    caixa.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch {
    // navegador sem DataTransfer construível: segue para o plano 2
  }
  await esperar(150);
  if (entrou(caixa, antes, texto)) return { ok: true, metodo: "colar" };
  // Algo mudou, mas não é o nosso texto: não escrever de novo por cima.
  if (normalizar(caixa.textContent ?? "") !== antes) return { ok: false, motivo: "nao-entrou" };

  // 2) Digitar: insertText linha a linha e quebra de linha sem Enter (Enter enviaria).
  caixa.focus();
  cursorNoFim(caixa);
  const linhas = texto.split("\n");
  linhas.forEach((linha, i) => {
    if (i > 0 || separar) doc.execCommand("insertLineBreak");
    if (linha) doc.execCommand("insertText", false, linha);
  });
  await esperar(60);
  if (entrou(caixa, antes, texto)) return { ok: true, metodo: "digitar" };

  return { ok: false, motivo: "nao-entrou" };
}

// Paleta "/": tira o "/termo" que o dono digitou (a ação escolhida não é um texto)
export async function apagarTrecho(caixa: HTMLElement, tamanho: number): Promise<boolean> {
  const doc = caixa.ownerDocument;
  const sel = doc.getSelection();
  const no = sel?.anchorNode;
  if (!sel || !sel.isCollapsed || !no || no.nodeType !== 3 || !caixa.contains(no) || sel.anchorOffset < tamanho) return false;
  const r = doc.createRange();
  r.setStart(no, sel.anchorOffset - tamanho);
  r.setEnd(no, sel.anchorOffset);
  if (!r.toString().startsWith("/")) return false;
  sel.removeAllRanges();
  sel.addRange(r);
  doc.execCommand("delete");
  await esperar(60);
  return true;
}

// Desfazer: limpa a caixa pelo próprio editor (selecionar tudo e apagar) e cola o que estava antes.
// Escrever direto no textContent não vale: o editor do WhatsApp guarda o próprio estado.
export async function restaurarTexto(caixa: HTMLElement, antes: string): Promise<boolean> {
  const doc = caixa.ownerDocument;
  const sel = doc.getSelection();
  if (!sel) return false;
  caixa.focus();
  const r = doc.createRange();
  r.selectNodeContents(caixa);
  sel.removeAllRanges();
  sel.addRange(r);
  doc.execCommand("delete");
  await esperar(60);
  if (normalizar(caixa.textContent ?? "") !== "") return false;
  if (!antes.trim()) return true;
  return (await inserirNaCaixa(caixa, antes)).ok;
}

function ocorrencias(texto: string, trecho: string): number {
  return trecho ? texto.split(trecho).length - 1 : 0;
}

// Autocomplete com /: troca o "/termo" que está antes do cursor pelo texto, sem enviar. Seleciona os
// `tamanho` caracteres antes do cursor (no mesmo nó de texto) e cola por cima. Nunca Enter, nunca botão.
export async function trocarTrecho(caixa: HTMLElement, tamanho: number, texto: string): Promise<ResultadoInsercao> {
  const doc = caixa.ownerDocument;
  const sel = doc.getSelection();
  const no = sel?.anchorNode;
  const fim = sel?.anchorOffset ?? 0;
  if (!sel || !no || no.nodeType !== 3 || tamanho < 1 || fim < tamanho || !caixa.contains(no)) return { ok: false, motivo: "nao-entrou" };
  const inicio = fim - tamanho;
  const selecionar = () => {
    const r = doc.createRange();
    r.setStart(no, inicio);
    r.setEnd(no, fim);
    sel.removeAllRanges();
    sel.addRange(r);
    return r;
  };
  const trecho = selecionar().toString();
  if (!trecho.startsWith("/")) return { ok: false, motivo: "nao-entrou" };

  const antesBruto = caixa.textContent ?? "";
  const antes = normalizar(antesBruto);
  caixa.focus();
  selecionar();
  // o trecho saiu e a primeira linha do texto entrou (um "/" que o próprio texto traga não conta como sobra)
  const trocou = () => {
    const depoisBruto = caixa.textContent ?? "";
    const primeira = normalizar(texto.split("\n")[0] ?? "");
    const sobrou = ocorrencias(depoisBruto, trecho) > ocorrencias(antesBruto, trecho) - 1 + ocorrencias(texto, trecho);
    return normalizar(depoisBruto) !== antes && normalizar(depoisBruto).includes(primeira) && !sobrou;
  };

  // 1) Evento de colar: o editor troca a seleção pelo texto e respeita as quebras de linha.
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", texto);
    caixa.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch {
    // navegador sem DataTransfer construível: segue para o plano 2
  }
  await esperar(150);
  if (trocou()) return { ok: true, metodo: "colar" };
  // Algo mudou, mas não é o nosso texto: não escrever de novo por cima.
  if (normalizar(caixa.textContent ?? "") !== antes) return { ok: false, motivo: "nao-entrou" };

  // 2) Apaga o trecho e digita linha a linha; quebra de linha sem Enter (Enter enviaria).
  caixa.focus();
  selecionar();
  doc.execCommand("delete");
  texto.split("\n").forEach((linha, i) => {
    if (i > 0) doc.execCommand("insertLineBreak");
    if (linha) doc.execCommand("insertText", false, linha);
  });
  await esperar(60);
  if (trocou()) return { ok: true, metodo: "digitar" };
  return { ok: false, motivo: "nao-entrou" };
}

export function mensagemDeFalha(motivo: "sem-conversa" | "layout" | "nao-entrou" | "sem-aba"): string {
  switch (motivo) {
    case "sem-conversa":
      return "Abra uma conversa no WhatsApp e tente de novo.";
    case "sem-aba":
      return "Abra o WhatsApp Web nesta janela e tente de novo.";
    case "layout":
      return "Não achei a caixa de mensagem. O WhatsApp pode ter mudado. Use Copiar e cole na conversa.";
    case "nao-entrou":
      return "O texto não entrou na caixa. Use Copiar e cole na conversa.";
  }
}
