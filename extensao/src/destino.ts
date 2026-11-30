// Para qual aba vai o clique do dono: WhatsApp Web ou Facebook. Regra pura, testada em
// teste/facebook.test.ts. Na dúvida (as duas abertas e nenhuma à vista), não escolhe.

export type Onde = "whatsapp" | "facebook";

export const URL_WHATSAPP = "https://web.whatsapp.com/";
export const URL_FACEBOOK = "https://www.facebook.com/";

export function ondeFica(url: string | undefined | null): Onde | null {
  if (url?.startsWith(URL_WHATSAPP)) return "whatsapp";
  if (url?.startsWith(URL_FACEBOOK)) return "facebook";
  return null;
}

export interface AbaVista {
  id?: number;
  url?: string;
}

export type Destino = { ok: true; id: number; onde: Onde } | { ok: false; motivo: "sem-aba" | "duas" };

// ativa: a aba à vista na janela em uso. daJanela: as abas de conversa abertas nessa janela.
export function escolherAba(ativa: AbaVista | null | undefined, daJanela: AbaVista[]): Destino {
  const naFrente = ondeFica(ativa?.url);
  if (ativa?.id && naFrente) return { ok: true, id: ativa.id, onde: naFrente };
  const abertas = daJanela.flatMap((a) => {
    const onde = ondeFica(a.url);
    return a.id && onde ? [{ id: a.id, onde }] : [];
  });
  if (abertas.length === 0) return { ok: false, motivo: "sem-aba" };
  if (new Set(abertas.map((a) => a.onde)).size > 1) return { ok: false, motivo: "duas" };
  return { ok: true, id: abertas[0].id, onde: abertas[0].onde };
}
