import { redirect } from "next/navigation";

// links antigos: o anúncio do produto agora é uma aba da tela do produto
export default async function AnunciosProdutoPage({ params }: PageProps<"/anuncios/[id]">) {
  const { id } = await params;
  redirect(`/produtos/${id}?aba=anuncio`);
}
