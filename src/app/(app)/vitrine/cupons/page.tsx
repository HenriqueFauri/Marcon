import { redirect } from "next/navigation";

// os cupons agora ficam em Editar loja, aba Vendas
export default function VitrineCuponsPage() {
  redirect("/vitrine/editar?aba=vendas");
}
