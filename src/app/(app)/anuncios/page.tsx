import { redirect } from "next/navigation";

// Anúncios virou parte de Produtos: o que faltava anunciar agora é um filtro da lista.
export default function AnunciosPage() {
  redirect("/produtos?falta=anuncio");
}
