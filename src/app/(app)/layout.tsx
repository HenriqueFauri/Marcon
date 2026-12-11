import { Suspense } from "react";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { avisarContaNova } from "@/lib/push/contas-novas";
import { createClient } from "@/lib/supabase/server";
import { MobileNav, Sidebar } from "@/components/app-nav";
import { BarraDeProgresso } from "@/components/barra-de-progresso";
import { ToastProvider } from "@/components/toaster";
import { AvisoPlano } from "@/components/aviso-plano";
import { AvisoOffline } from "@/components/aviso-offline";
import { rotuloDaSituacao, situacaoDaAssinatura } from "@/lib/assinatura";
import { adminConfirmado } from "@/lib/admin";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }
  // conta nova abrindo o app pela primeira vez: avisa o admin (depois da resposta, sem atrasar a tela)
  after(() => avisarContaNova(user));

  // logo da loja no topo do menu (a mesma de Configurações, Empresa); sem logo, o menu mostra as iniciais
  const logoPath = user.user_metadata?.empresa_logo_path as string | undefined;
  const [{ count: parcelasAbertas }, { count: pedidosNovos }, { data: assinaturaRow }, { data: vitrineRow }, { data: logoAssinada }] = await Promise.all([
    supabase.from("parcelas_com_status").select("id", { count: "exact", head: true }).neq("status", "pago"),
    supabase.from("vitrine_pedidos").select("id", { count: "exact", head: true }).eq("status", "novo"),
    supabase.from("assinaturas").select("plano, status, proximo_vencimento, cortesia_ate, cortesia_em").maybeSingle(),
    // só para o aviso do fim do teste dizer que a vitrine sai do ar (RLS: só a do dono)
    supabase.from("vitrines").select("ativa").maybeSingle(),
    logoPath ? supabase.storage.from("logo-empresa").createSignedUrl(logoPath, 3600) : Promise.resolve({ data: null }),
  ]);
  const situacao = situacaoDaAssinatura(assinaturaRow, user.created_at);
  const plano = rotuloDaSituacao(situacao);
  // no cabeçalho do celular: quem tocou em Assinar e não pagou vê o teste (o que o banco aplica), não "Pagamento pendente"
  const planoCabecalho = situacao.tipo === "pendente" && situacao.contaComo ? rotuloDaSituacao({ ...situacao, tipo: situacao.contaComo }) : plano;
  const contagens = { "/contas-a-receber": parcelasAbertas ?? 0, "/vitrine": pedidosNovos ?? 0 };
  const admin = await adminConfirmado(user);
  // área WhatsApp aberta para toda conta: o plano limita a quantidade (0088)
  const whatsapp = true;

  const nomeNegocio = (user.user_metadata?.nome_negocio as string | undefined) || "Meu negócio";
  const logoUrl = logoAssinada?.signedUrl ?? null;
  const nome =
    (user.user_metadata?.nome as string | undefined) ??
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email ??
    "";

  return (
    <ToastProvider>
      <Suspense fallback={null}>
        <BarraDeProgresso />
      </Suspense>
      <AvisoOffline />
      <div data-clarity-mask="true" className="flex min-h-dvh">
        <Sidebar nomeNegocio={nomeNegocio} nome={nome} logoUrl={logoUrl} contagens={contagens} plano={plano} admin={admin} whatsapp={whatsapp} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileNav nomeNegocio={nomeNegocio} nome={nome} logoUrl={logoUrl} contagens={contagens} plano={plano} planoCabecalho={planoCabecalho} admin={admin} whatsapp={whatsapp} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8 2xl:max-w-[100rem] 2xl:px-8">
            <AvisoPlano situacao={situacao} vitrineNoAr={vitrineRow?.ativa === true} />
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
