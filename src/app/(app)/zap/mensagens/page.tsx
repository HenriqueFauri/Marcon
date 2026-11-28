import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { dadosDaConta } from "@/lib/respostas-servidor";
import { Mensagens, type Mensagem } from "./mensagens";

export const metadata: Metadata = { title: "Mensagens" };

// Lista em /zap/mensagens; ?novo=1 abre o editor vazio e ?editar=<id> a mensagem.
export default async function MensagensPage({ searchParams }: PageProps<"/zap/mensagens">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data }, dados] = await Promise.all([
    supabase.from("respostas_prontas").select("id, titulo, texto, atalho, ordem, favorito").order("ordem").order("created_at"),
    enderecoDoApp().then((base) => dadosDaConta(supabase, user, base)),
  ]);
  const mensagens = (data ?? []) as Mensagem[];
  const editar = typeof sp.editar === "string" ? sp.editar : null;
  const inicial = editar ? (mensagens.find((m) => m.id === editar) ?? null) : null;

  return (
    <Mensagens
      mensagens={mensagens}
      dados={dados}
      inicial={inicial ? inicial : sp.novo ? "nova" : null}
    />
  );
}
