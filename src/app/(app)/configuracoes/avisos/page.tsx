import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { lerPreferencias } from "@/lib/notificacoes";
import { NotificacoesConfig } from "../notificacoes-config";
import { NotificacoesPreferencias } from "../notificacoes-preferencias";

export const metadata: Metadata = { title: "Notificações" };

export default async function AvisosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Notificações" back={{ href: "/configuracoes", label: "Configurações" }} />
      <div className="flex flex-col gap-7">
        <NotificacoesConfig />
        <NotificacoesPreferencias atual={lerPreferencias(user?.user_metadata)} />
      </div>
    </div>
  );
}
