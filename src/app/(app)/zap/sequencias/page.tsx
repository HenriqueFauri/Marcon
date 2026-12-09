import { redirect } from "next/navigation";

// Sequências saíram na 0.8.1 por decisão do dono. Os dados ficam no banco (migration 0076).
// Link velho e favorito do navegador vão para a área WhatsApp.
export default function Page() {
  redirect("/zap");
}
