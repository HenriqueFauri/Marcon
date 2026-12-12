import { redirect } from "next/navigation";

// a aparência agora fica em Editar loja
export default function VitrinePersonalizarPage() {
  redirect("/vitrine/editar");
}
