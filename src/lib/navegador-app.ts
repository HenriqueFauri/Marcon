// Navegador interno do Instagram e do Facebook: é onde o anúncio abre, e ali a conta Google do
// aparelho não está conectada. Sem imports de servidor: a tela de login usa no navegador.

import type { MarcasDoLink } from "@/lib/origem";

const INSTAGRAM = /Instagram/i;
const FACEBOOK = /FBAN|FBAV|FB_IAB/i;

export function dentroDeApp(ua: string) {
  return INSTAGRAM.test(ua) || FACEBOOK.test(ua);
}

// o outro navegador não tem os cookies daqui: as marcas do anúncio vão no endereço
export function enderecoDoCadastro(origem: string, modo: "signin" | "signup", marcas: MarcasDoLink | null) {
  const url = new URL("/login", origem);
  url.searchParams.set("modo", modo);
  for (const [campo, valor] of Object.entries(marcas ?? {})) {
    if (valor) url.searchParams.set(campo, valor);
  }
  return url.toString();
}

// Endereço que tira a pessoa do navegador do app, ou null quando não há um caminho conhecido.
// Nenhum dos dois é garantido: quem usa precisa ter o que fazer se nada acontecer.
export function atalhoParaSair(ua: string, endereco: string) {
  if (!dentroDeApp(ua) || !endereco.startsWith("https://")) return null;
  if (/Android/i.test(ua)) {
    return `intent://${endereco.slice("https://".length)}#Intent;scheme=https;package=com.android.chrome;end`;
  }
  if (INSTAGRAM.test(ua)) return `instagram://extbrowser/?url=${encodeURIComponent(endereco)}`;
  return null;
}

export type BotaoGoogle =
  | { tipo: "esperar" }
  | { tipo: "sair"; href: string }
  | { tipo: "normal"; aviso: "menu" | "repetir" | null };

// marcas undefined = ainda carregando: sair antes perderia a origem e a indicação
export function botaoDoGoogle({
  ua,
  origem,
  modo,
  marcas,
  tentouSair,
}: {
  ua: string;
  origem: string;
  modo: "signin" | "signup";
  marcas: MarcasDoLink | null | undefined;
  tentouSair: boolean;
}): BotaoGoogle {
  if (!dentroDeApp(ua)) return { tipo: "normal", aviso: null };
  if (tentouSair) return { tipo: "normal", aviso: "repetir" };
  const href = atalhoParaSair(ua, enderecoDoCadastro(origem, modo, marcas ?? null));
  if (!href) return { tipo: "normal", aviso: "menu" };
  return marcas === undefined ? { tipo: "esperar" } : { tipo: "sair", href };
}
