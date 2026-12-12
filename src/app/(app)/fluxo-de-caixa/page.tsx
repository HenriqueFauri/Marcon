import { redirect } from "next/navigation";

// O extrato mora no Caixa. A rota antiga segue valendo, com o mesmo período e filtro.
export default async function FluxoDeCaixaPage({ searchParams }: PageProps<"/fluxo-de-caixa">) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") qs.set(k, v);
  const s = qs.toString();
  redirect(s ? `/caixa?${s}` : "/caixa");
}
