import type { Metadata } from "next";
import { PaginaBiblioteca } from "../pagina-biblioteca";

export const metadata: Metadata = { title: "Documentos" };

export default async function Page({ searchParams }: PageProps<"/zap/documentos">) {
  return <PaginaBiblioteca secao="documentos" sp={await searchParams} />;
}
