import { redirect } from "next/navigation";

// a lista de produtos agora fica na própria tela da Vitrine
export default function VitrineProdutosPage() {
  redirect("/vitrine?mostrar=todos#produtos");
}
