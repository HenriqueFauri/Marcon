"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_REF } from "@/lib/indicacao";
import { COOKIE_ORIGEM, lerCookieDeOrigem, marcasDoLink, type MarcasDoLink } from "@/lib/origem";
import { vincularIndicacao } from "@/lib/indicacao-servidor";
import { registrarOrigem } from "@/lib/origem-servidor";

// Chamada logo depois do cadastro com senha, quando a sessão já existe.
// (Google e link de confirmação passam por /auth/callback.)
export async function vincularIndicacaoDoCadastro() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await vincularIndicacao(user);
  await registrarOrigem(user);
}

// Marcas do anúncio e da indicação guardadas em cookie que o navegador não lê por script.
// Servem para montar o endereço que abre o cadastro em outro navegador.
export async function marcasParaOutroNavegador(): Promise<MarcasDoLink | null> {
  const jar = await cookies();
  const origem = lerCookieDeOrigem(jar.get(COOKIE_ORIGEM)?.value);
  const indicacao = jar.get(COOKIE_REF)?.value;
  return marcasDoLink((campo) => (campo === "ref" ? (indicacao ?? origem?.ref) : origem?.[campo]));
}
