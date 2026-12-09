import { redirect } from "next/navigation";

// Endereço antigo: Sequências saíram na 0.8.1. Vai para a área WhatsApp.
export default function Page() {
  redirect("/zap");
}
