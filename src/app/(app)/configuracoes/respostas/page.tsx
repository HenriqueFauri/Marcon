import { redirect } from "next/navigation";

// Endereço antigo: as respostas prontas agora são as Mensagens da área WhatsApp
export default async function Page({ searchParams }: PageProps<"/configuracoes/respostas">) {
  const sp = await searchParams;
  if (typeof sp.editar === "string") redirect(`/zap/mensagens?editar=${encodeURIComponent(sp.editar)}`);
  redirect(sp.nova ? "/zap/mensagens?novo=1" : "/zap/mensagens");
}
