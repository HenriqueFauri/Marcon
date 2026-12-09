import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminConfirmado } from "@/lib/admin";
import { LarguraZap } from "./abas";

// Área WhatsApp: uso exclusivo do admin até o lançamento público da extensão.
export default async function ZapLayout({ children }: LayoutProps<"/zap">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await adminConfirmado(user))) {
    redirect("/");
  }
  return <LarguraZap>{children}</LarguraZap>;
}
