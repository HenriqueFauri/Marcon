import { redirect } from "next/navigation";

// O Resumo e as abas de Relatórios viraram a aba Resultado do Caixa. A rota antiga segue valendo.
export default function RelatoriosPage() {
  redirect("/relatorios/fechamento");
}
