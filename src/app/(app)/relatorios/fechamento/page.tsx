import { redirect } from "next/navigation";
import { mesValido } from "@/lib/format";

// O fechamento virou a página Relatórios. O PDF segue em /relatorios/fechamento/pdf.
export default async function FechamentoPage({ searchParams }: PageProps<"/relatorios/fechamento">) {
  const { mes } = await searchParams;
  const valido = mesValido(typeof mes === "string" ? mes : undefined);
  redirect(valido ? `/relatorios?mes=${valido}` : "/relatorios");
}
