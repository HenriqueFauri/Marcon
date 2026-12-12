import { redirect } from "next/navigation";

// Os Relatórios viraram a Análise do Caixa. A rota antiga segue valendo.
export default function RelatoriosPage() {
  redirect("/caixa?aba=analise");
}
