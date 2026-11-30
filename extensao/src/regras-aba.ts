// Regras puras da ponte com o WhatsApp (pagina.ts) e da aba (fluxos-aba.ts), separadas para dar para
// testar sem navegador (teste/regras-aba.test.ts). Toda dúvida falha fechada: na dúvida, não envia.

import { AVISOS_DO_SISTEMA as AVISOS, TIPOS_DE_CONTEUDO } from "../../src/lib/fluxos.ts";

// Só mensagem de conteúdo do cliente começa um fluxo ou responde um Aguardar
export const CONTEUDO = new Set(TIPOS_DE_CONTEUDO);
// Avisos do sistema: os únicos tipos de mensagem minha que NÃO pausam o fluxo (qualquer outro pausa:
// vídeo redondo, enquete, produto, tipo novo que o WhatsApp inventar...)
export const AVISOS_DO_SISTEMA = new Set(AVISOS);

export function passaAdiante(tipo: unknown, deMim: boolean): boolean {
  const t = typeof tipo === "string" ? tipo : "";
  return deMim ? !AVISOS_DO_SISTEMA.has(t) : CONTEUDO.has(t);
}

const CONTATO_PN = /^[0-9]{5,20}@c\.us$/;

export interface EntradaLid {
  phoneNumber?: { _serialized?: string };
  lid?: { _serialized?: string };
  contact?: { name?: string; syncToAddressbook?: boolean };
}

// O @lid de um número (para achar a execução que começou no número quando a pessoa aparece como @lid)
export function lidDoNumero(e: EntradaLid | undefined): string | null {
  const lid = e?.lid?._serialized;
  return typeof lid === "string" && /^[0-9]{5,20}@lid$/.test(lid) ? lid : null;
}

// O número de um @lid, só quando o WhatsApp deu um número válido
export function numeroDoLid(e: EntradaLid | undefined): string | null {
  const pn = e?.phoneNumber?._serialized;
  return typeof pn === "string" && CONTATO_PN.test(pn) ? pn : null;
}

// Contato salvo? true, false ou null (não dá para saber). No @lid o "isMyContact" do modelo não é
// confiável e o "name" pode ser o do perfil: vale só o campo de agenda explícito (syncToAddressbook) da
// entrada do getPnLidEntry, e nunca "não salvo" com certeza.
export function salvoDoContato(conversa: string, modelo: { isMyContact?: unknown } | undefined, entradaLid: EntradaLid | undefined): boolean | null {
  if (conversa.endsWith("@lid")) {
    const c = entradaLid?.contact;
    if (c?.syncToAddressbook === true) return true;
    return null;
  }
  return typeof modelo?.isMyContact === "boolean" ? modelo.isMyContact : null;
}

interface MsgLida {
  id?: { _serialized?: string; fromMe?: boolean };
  type?: string;
  t?: number;
}

// O que aconteceu na conversa depois de "desde": a primeira mensagem de conteúdo do cliente e se o dono
// escreveu (qualquer coisa que não seja aviso do sistema nem mensagem do próprio motor). Sem lista
// (erro ao ler): null, e quem chama trata como "o dono escreveu".
export function lerMensagensDesde(lista: unknown, desde: number, ignorar: Iterable<string>): { cliente: MsgLida | null; dono: boolean } | null {
  if (!Array.isArray(lista)) return null;
  const doMotor = new Set(ignorar);
  const depois = (lista as MsgLida[]).filter((m) => m?.id && (Number(m.t) || 0) * 1000 > desde);
  const cliente = depois.find((m) => !m.id!.fromMe && CONTEUDO.has(String(m.type ?? ""))) ?? null;
  const dono = depois.some((m) => m.id!.fromMe && !AVISOS_DO_SISTEMA.has(String(m.type ?? "")) && !doMotor.has(String(m.id!._serialized)));
  return { cliente, dono };
}

// Resposta da página para o motor: sem resposta certa, o dono escreveu (pausa, nunca manda por cima)
export function vistoDaPagina(r: { ok: boolean; texto?: string | null; dono?: boolean }): { cliente: string | null; dono: boolean } {
  return r.ok ? { cliente: r.texto ?? null, dono: r.dono === true } : { cliente: null, dono: true };
}

// Espera crescente sem desistir: 2 s, 4 s, 8 s... até 1 minuto
export function proximaEspera(atual: number): number {
  return Math.min(60_000, Math.max(2_000, atual * 2));
}

export async function tentarSemDesistir(tentar: () => Promise<boolean>, dormir: (ms: number) => Promise<void>, continuar: () => boolean = () => true): Promise<boolean> {
  let espera = 2_000;
  for (;;) {
    if (!continuar()) return false;
    if (await tentar()) return true;
    await dormir(espera);
    espera = proximaEspera(espera);
  }
}

