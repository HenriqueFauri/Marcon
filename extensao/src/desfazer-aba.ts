// Desfazer do último "Inserir" (script da aba): guarda o que havia na caixa, vale 5 s e some se o dono
// digitar, enviar ou trocar de conversa.
import { restaurarTexto, textoDaCaixa } from "./inserir.ts";
import { desfazerValendo, type Desfazivel } from "./regras-painel.ts";

export interface Guardado extends Desfazivel {
  caixa: HTMLElement;
  antes: string;
  // tira de "Você ofereceu agora" o que entrou só por este Inserir
  aoDesfazer?: () => void;
}

let atual: Guardado | null = null;
let timer: number | undefined;
let conversaAtual: () => string | null = () => null;
let aoMudar: (ativo: boolean) => void = () => {};

export function configurarDesfazer(conversa: () => string | null, mudou: (ativo: boolean) => void) {
  conversaAtual = conversa;
  aoMudar = mudou;
}

export function podeDesfazer(): boolean {
  return !!atual && desfazerValendo(atual, Date.now(), conversaAtual(), atual.caixa.isConnected ? textoDaCaixa(atual.caixa) : "");
}

export function esquecerDesfazer() {
  window.clearInterval(timer);
  if (!atual) return;
  atual = null;
  aoMudar(false);
}

export function guardarDesfazer(caixa: HTMLElement, antes: string, aoDesfazer?: () => void) {
  window.clearInterval(timer);
  atual = { caixa, antes, aoDesfazer, em: Date.now(), conversa: conversaAtual(), depois: textoDaCaixa(caixa) };
  aoMudar(true);
  timer = window.setInterval(() => {
    if (!podeDesfazer()) esquecerDesfazer();
  }, 200);
}

export async function desfazer(): Promise<boolean> {
  if (!atual || !podeDesfazer()) {
    esquecerDesfazer();
    return false;
  }
  const { caixa, antes, aoDesfazer } = atual;
  esquecerDesfazer();
  const voltou = await restaurarTexto(caixa, antes);
  if (voltou) aoDesfazer?.();
  return voltou;
}
