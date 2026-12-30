import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconBell, IconDocumento, IconMegaphone, IconReceipt, IconWallet } from "@/components/icons";
import { LogoMuse } from "@/components/logo-muse";
import { btnSmallNeutro } from "@/components/ui";
import { lerPreferencias, GRUPOS } from "@/lib/notificacoes";
import { BuscaAjustes } from "./busca";
import { conexaoMuse } from "../produtos/muse-actions";
import { CartaoConta } from "./conta";

export const metadata: Metadata = { title: "Configurações" };

const BAIXAR = [
  { rotulo: "Produtos", href: "/api/exportar/produtos" },
  { rotulo: "Vendas", href: "/api/exportar/vendas" },
  { rotulo: "Clientes", href: "/api/exportar/clientes" },
  { rotulo: "Caixa", href: "/api/exportar/caixa" },
];

export default async function ConfiguracoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const meta = user.user_metadata ?? {};
  const texto = (chave: string) => (meta[chave] as string | undefined) ?? "";
  const nome = texto("nome") || texto("full_name") || texto("name");
  const negocio = texto("nome_negocio") || "Sua loja";
  const logoPath = texto("empresa_logo_path");
  const [{ data: logo }, muse] = await Promise.all([
    logoPath ? supabase.storage.from("logo-empresa").createSignedUrl(logoPath, 3600) : { data: null },
    conexaoMuse(),
  ]);

  // o que vai no recibo: quantos dados ainda faltam
  const faltam = [
    texto("nome_negocio"),
    logoPath,
    texto("empresa_telefone"),
    texto("empresa_email"),
    texto("empresa_endereco"),
    texto("empresa_documento"),
    texto("empresa_pix"),
  ].filter((v) => !v).length;

  const avisos = GRUPOS.length - lerPreferencias(meta).desativados.length;

  return (
    // mesma largura das telas de cada ajuste, para nada esticar no monitor grande
    <div className="mx-auto max-w-4xl">
      <BuscaAjustes>
        {/* uma coluna só: mesma largura, lida de cima para baixo */}
        <div className="flex flex-col gap-6">
          <CartaoConta
            nome={nome}
            email={user.email ?? ""}
            negocio={negocio}
            logoUrl={logo?.signedUrl ?? null}
            recibo={faltam === 0 ? "Completo" : faltam === 1 ? "Falta 1" : `Faltam ${faltam}`}
          />

          <Grupo titulo="Vendas" semPadding>
            <LinhaLink href="/configuracoes/pagamentos" icone={<IconWallet width={17} height={17} />} tom="bg-tile-positive text-on-tile-positive" rotulo="Pagamentos" />
            <LinhaLink href="/configuracoes/canais" icone={<IconMegaphone width={17} height={17} />} tom="bg-tile-warning text-on-tile-warning" rotulo="Canais de venda" />
            {muse.ok && (
              <LinhaLink href="/configuracoes/muse" icone={<LogoMuse />} rotulo="Muse" detalhe={muse.chave ? (muse.chave.ultimoUsoEm ? "Ligado" : "Falta conectar") : undefined} />
            )}
            <LinhaLink href="/configuracoes/avisos" icone={<IconBell width={17} height={17} />} tom="bg-tile-danger text-on-tile-danger" rotulo="Notificações" detalhe={avisos === 1 ? "1 ligada" : `${avisos} ligadas`} />
          </Grupo>

          <Grupo titulo="Seus dados" semPadding>
            <LinhaLink href="/importar" icone={<IconDocumento width={17} height={17} />} tom="bg-fill-strong text-ink" rotulo="Importar" detalhe="Planilha ou PDF" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <p className="flex items-center gap-3 text-[17px] text-ink">
                <span aria-hidden="true" className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-fill-strong text-ink">
                  <IconReceipt width={17} height={17} />
                </span>
                Baixar planilhas
              </p>
              <div className="flex flex-wrap gap-2">
                {BAIXAR.map((b) => (
                  <a key={b.href} href={b.href} target="_blank" rel="noopener noreferrer" className={btnSmallNeutro}>
                    {b.rotulo}
                  </a>
                ))}
              </div>
            </div>
          </Grupo>
        </div>
      </BuscaAjustes>
    </div>
  );
}
