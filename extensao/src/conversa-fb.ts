// Conversa do Facebook (chat flutuante, Mensagens e conversas do Marketplace), só com o clique do dono:
// coloca texto na caixa ou um arquivo na prévia de anexo. NUNCA envia: não aperta Enter e não clica em
// botão nenhum. Não lê mensagens: só olha a caixa de escrever, o rótulo dela e a lista de anexos.
//
// Onde escrever (teste real de 30/11/2026): cada conversa tem uma região própria, "Compositor do
// Threads". As caixas de comentário e de publicação usam o mesmo editor, mas ficam fora dela. Sem a
// região, nada é escrito. Com mais de uma conversa aberta, vale a última caixa em que o dono clicou ou
// digitou; sem isso, ou se ela fechou, nada é escrito (na dúvida, a extensão não faz nada).

export const REGIOES = [
  '[role="region"][aria-label="Compositor do Threads"]',
  '[role="region"][aria-label="Thread composer"]',
  "[data-marcon-fb]", // página de simulação local
];
const SELETOR_REGIAO = REGIOES.join(",");
const SELETOR_CAIXA = '[contenteditable="true"][role="textbox"]';

export type MotivoFb = "sem-conversa" | "varias" | "layout" | "nao-entrou" | "nao-abriu" | "mudou" | "ocupado";

export const TEXTO_INCERTO = "O texto pode não ter entrado. Confira a caixa.";

export type Falha = { ok: false; motivo: MotivoFb };
export type ResultadoFb = { ok: true; nome: string; semLegenda?: boolean } | Falha;
export type ConversaFb = { ok: true; conversa: { id: string; nome: string } } | Falha;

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

// Regra do destino, separada do DOM para ser testada. Se a caixa em que o dono clicou não está mais
// aberta, não cai em outra, mesmo que só reste uma.
export function escolherCaixa<T>(caixas: T[], ultima: T | null): { ok: true; caixa: T } | { ok: false; motivo: "sem-conversa" | "varias" } {
  if (caixas.length === 0) return { ok: false, motivo: "sem-conversa" };
  if (ultima !== null) return caixas.includes(ultima) ? { ok: true, caixa: ultima } : { ok: false, motivo: "varias" };
  return caixas.length === 1 ? { ok: true, caixa: caixas[0] } : { ok: false, motivo: "varias" };
}

export function caixasDeConversa(doc: Document = document): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>(SELETOR_REGIAO)]
    .flatMap((r) => [...r.querySelectorAll<HTMLElement>(SELETOR_CAIXA)])
    .filter((c) => c.getClientRects().length > 0);
}

let ultimaCaixa: HTMLElement | null = null;

// Guarda a última caixa de conversa que o dono clicou ou em que digitou (só o elemento, nada do que
// está escrito). Foco dado por código, da página ou da própria extensão, não conta.
export function acompanharCaixa(doc: Document = document) {
  const marcar = (ev: Event) => {
    if (!ev.isTrusted) return;
    const caixa = (ev.target as Element | null)?.closest?.<HTMLElement>(SELETOR_CAIXA);
    if (caixa?.closest(SELETOR_REGIAO)) ultimaCaixa = caixa;
  };
  doc.addEventListener("pointerdown", marcar, true);
  doc.addEventListener("keydown", marcar, true);
}

function destino(doc: Document) {
  return escolherCaixa(caixasDeConversa(doc), ultimaCaixa);
}

// Identidade da conversa no momento do clique: o elemento, o rótulo (que leva o nome) e o endereço.
// O Facebook pode reaproveitar a mesma caixa ao trocar de conversa; o rótulo e o endereço mudam.
const idsDasCaixas = new WeakMap<Element, string>();
function idDaCaixa(caixa: Element, doc: Document): string {
  let id = idsDasCaixas.get(caixa);
  if (!id) {
    id = crypto.randomUUID();
    idsDasCaixas.set(caixa, id);
  }
  return `${id}|${caixa.getAttribute("aria-label") ?? ""}|${doc.location?.pathname ?? ""}`;
}

export function conversaDoFacebook(doc: Document = document): ConversaFb {
  const d = destino(doc);
  if (!d.ok) return d;
  return { ok: true, conversa: { id: idDaCaixa(d.caixa, doc), nome: nomeDaConversa(d.caixa.getAttribute("aria-label")) } };
}

function esperar(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// só letras e números: o editor pode trocar emoji por imagem e mudar espaços
const comparavel = (t: string) => t.replace(/[^\p{L}\p{N}]/gu, "");

// A caixa da conversa escolhida agora (para o Desfazer)
export function caixaEscolhida(doc: Document = document): HTMLElement | null {
  const d = destino(doc);
  return d.ok ? d.caixa : null;
}

// Uma colagem só, sem segunda tentativa: se o editor demorar, tentar de novo escreveria em dobro.
export async function inserirNoFacebook(texto: string, doc: Document = document, prazo = 1500): Promise<ResultadoFb> {
  const d = destino(doc);
  if (!d.ok) return d;
  const caixa = d.caixa;
  const limpo = semMarcasDoWhatsApp(texto);
  caixa.focus();
  const sel = doc.getSelection();
  if (sel) {
    const r = doc.createRange();
    r.selectNodeContents(caixa);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  const antes = caixa.textContent ?? "";
  try {
    const dt = new DataTransfer();
    // já tem rascunho: começa em linha nova
    dt.setData("text/plain", antes.trim() ? `\n${limpo}` : limpo);
    caixa.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch {
    return { ok: false, motivo: "nao-entrou" };
  }
  const esperado = comparavel(limpo.split("\n").find((l) => comparavel(l)) ?? "");
  const fim = Date.now() + prazo;
  while (Date.now() < fim) {
    await esperar(50);
    const agora = caixa.textContent ?? "";
    if (agora !== antes && comparavel(agora).includes(esperado)) return { ok: true, nome: nomeDaConversa(caixa.getAttribute("aria-label")) };
  }
  return { ok: false, motivo: "nao-entrou" };
}

const SELETOR_ITEM = '[role="listitem"]';

// o que apareceu de novo na prévia: para arquivo, um item com o nome dele (visto no teste real);
// para foto, um item ou uma miniatura nova
function anexoNovo(regiao: Element, antes: Set<Element>, nome: string, foto: boolean): boolean {
  return [...regiao.querySelectorAll(foto ? `${SELETOR_ITEM}, img[src^="blob:"]` : SELETOR_ITEM)].some(
    (el) => !antes.has(el) && (foto || el.getAttribute("aria-label") === nome),
  );
}

let anexando = false;

// Uma tentativa por clique e um anexo por vez. Foto: colar na caixa (como Ctrl+V). O resto (áudio,
// vídeo e documento): pelo seletor de arquivo da própria conversa, porque o Facebook ignora áudio
// colado, sem avisar. `esperada` é a conversa que estava escolhida no clique; se mudou, não anexa.
export async function anexarNoFacebook(arquivo: File, esperada: string, doc: Document = document, prazo = 6000): Promise<ResultadoFb> {
  if (anexando) return { ok: false, motivo: "ocupado" };
  const d = destino(doc);
  if (!d.ok) return d;
  if (!esperada || idDaCaixa(d.caixa, doc) !== esperada) return { ok: false, motivo: "mudou" };
  const regiao = d.caixa.closest(SELETOR_REGIAO);
  if (!regiao) return { ok: false, motivo: "layout" };
  const foto = arquivo.type.startsWith("image/");
  const entrada = regiao.querySelector<HTMLInputElement>('input[type="file"][accept="*/*"]');
  if (!foto && !entrada) return { ok: false, motivo: "layout" };

  anexando = true;
  try {
    const antes = new Set(regiao.querySelectorAll(`${SELETOR_ITEM}, img[src^="blob:"]`));
    const dt = new DataTransfer();
    dt.items.add(arquivo);
    if (foto) {
      d.caixa.focus();
      d.caixa.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    } else {
      entrada!.files = dt.files;
      entrada!.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const fim = Date.now() + prazo;
    while (Date.now() < fim) {
      await esperar(150);
      if (anexoNovo(regiao, antes, arquivo.name, foto)) return { ok: true, nome: nomeDaConversa(d.caixa.getAttribute("aria-label")) };
    }
    return { ok: false, motivo: "nao-abriu" };
  } catch {
    return { ok: false, motivo: "nao-abriu" };
  } finally {
    anexando = false;
  }
}

export function mensagemDeFalhaFb(motivo: MotivoFb, anexo: boolean): string {
  switch (motivo) {
    case "sem-conversa":
      return "Abra a conversa no Facebook e tente de novo.";
    case "varias":
      return "Clique na caixa da conversa certa no Facebook e tente de novo.";
    case "layout":
      return anexo
        ? "Não achei o anexo da conversa. O Facebook pode ter mudado. Use Baixar e anexe pelo Facebook."
        : "Não achei a caixa da conversa. O Facebook pode ter mudado. Use Copiar e cole.";
    case "nao-entrou":
      return TEXTO_INCERTO;
    case "nao-abriu":
      return "O anexo não apareceu na conversa. Confira antes de tentar de novo ou use Baixar e anexe pelo Facebook.";
    case "mudou":
      return "A conversa mudou. Nada foi anexado. Confira e clique de novo.";
    case "ocupado":
      return "Ainda anexando o arquivo anterior. Espere terminar.";
  }
}
