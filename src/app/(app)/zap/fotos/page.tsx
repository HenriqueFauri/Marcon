import type { Metadata } from "next";
import { PaginaBiblioteca } from "../pagina-biblioteca";

export const metadata: Metadata = { title: "Fotos e vídeos" };

export default async function Page({ searchParams }: PageProps<"/zap/fotos">) {
  return <PaginaBiblioteca secao="fotos" sp={await searchParams} />;
}
