import { redirect } from "next/navigation";

// A lista de produtos dos Relatórios foi removida; a rota redireciona para Produtos.
export default function RelatorioProdutosPage() {
  redirect("/produtos");
}
