import { redirect } from "next/navigation";

// Endereço antigo: as sequências agora ficam na área WhatsApp
export default async function Page({ searchParams }: PageProps<"/configuracoes/sequencias">) {
  const sp = await searchParams;
  if (typeof sp.editar === "string") redirect(`/zap/sequencias?id=${encodeURIComponent(sp.editar)}`);
  redirect(sp.nova ? "/zap/sequencias?novo=1" : "/zap/sequencias");
}
