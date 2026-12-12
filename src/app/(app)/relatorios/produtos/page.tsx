import { redirect } from "next/navigation";

// A lista de produtos dos Relatórios foi para a Análise do Caixa.
export default function RelatorioProdutosPage() {
  redirect("/caixa?aba=analise");
}
