import { redirect } from "next/navigation";

// os ajustes agora ficam em Editar loja
export default function VitrineConfiguracoesPage() {
  redirect("/vitrine/editar?aba=loja");
}
