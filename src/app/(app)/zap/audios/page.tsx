import type { Metadata } from "next";
import { PaginaBiblioteca } from "../pagina-biblioteca";

export const metadata: Metadata = { title: "Áudios" };

export default async function Page({ searchParams }: PageProps<"/zap/audios">) {
  return <PaginaBiblioteca secao="audios" sp={await searchParams} />;
}
