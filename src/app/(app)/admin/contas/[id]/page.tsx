import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminConfirmado, registrarAdmin } from "@/lib/admin";
import { rotuloDaSituacao, situacaoDaAssinatura } from "@/lib/assinatura";
import { dataISONoFuso, formatData, formatDataCurta } from "@/lib/format";
import { ErrorMessage, LinkVoltar, PageHeader, TresNumeros } from "@/components/ui";
import { Grupo, LinhaInfo } from "@/components/ajustes";
import { AcoesConta } from "../../acoes-conta";
import { GerenciarConta } from "../../gerenciar-conta";
import { bloqueada, contaGerenciavel, type DetalheConta } from "../../dados";
import { VendasDaConta } from "./vendas-da-conta";
import { LucroDoMes } from "./lucro-do-mes";
import { Avatar } from "../../pecas";
import { brlSemCentavos } from "../../formato";

export const metadata: Metadata = { title: "Conta" };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// a lista de produtos vai inteira para o navegador; acima disso, corta
const PRODUTOS_NO_MAXIMO = 300;

// Detalhe de uma conta para o admin, na ordem: o lucro do mês, os números, a conta e a cortesia,
// as listas de venda e, no fim, bloquear. Não mostra nome de cliente de ninguém: o admin não precisa
// disso. Cada abertura fica no admin_registro.
export default async function ContaAdminPage({ params }: PageProps<"/admin/contas/[id]">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await adminConfirmado(user))) notFound();

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Conta" back={{ href: "/admin/contas", label: "Contas" }} />
        <ErrorMessage>Defina SUPABASE_SERVICE_ROLE_KEY no servidor.</ErrorMessage>
      </div>
    );
  }

  const [{ data: alvo }, { data: assinatura }, { data, error }] = await Promise.all([
    admin.auth.admin.getUserById(id),
    admin.from("assinaturas").select("plano, status, proximo_vencimento, cortesia_ate, cortesia_em, cortesia_motivo").eq("owner_id", id).maybeSingle(),
    admin.rpc("admin_conta_detalhe", { p_owner: id }),
  ]);
  const conta = alvo?.user;
  if (!conta) notFound();
  await registrarAdmin(user!.id, "ver_conta", id);

  const detalhe = data as DetalheConta | null;
  const situacao = situacaoDaAssinatura(assinatura ?? null, conta.created_at);
  const rotulo = rotuloDaSituacao(situacao);
  const titulo =
    (conta.user_metadata?.nome_negocio as string | undefined) ||
    (conta.user_metadata?.nome as string | undefined) ||
    (conta.user_metadata?.full_name as string | undefined) ||
    conta.email ||
    "Sem nome";
  const r = detalhe?.resumo;
  const gerenciavel = contaGerenciavel(conta, {
    titulo,
    situacao,
    motivo: assinatura?.cortesia_motivo,
    // admin do Marcon nos dois fatores não se bloqueia
    admin: await adminConfirmado(conta),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <LinkVoltar href="/admin/contas" label="Contas" />
      <div className="mb-6 flex items-center gap-3">
        <Avatar nome={titulo} grande />
        <div className="min-w-0">
          <h1 className="truncate text-[28px] font-bold leading-tight tracking-tight text-ink">{titulo}</h1>
          <p className="truncate text-[15px] text-ink-muted">{conta.email}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {error || !detalhe ? (
          <ErrorMessage>Não consegui ler as vendas desta conta. Rode a migration 0048_admin_seguro.sql.</ErrorMessage>
        ) : (
          <>
            <LucroDoMes vendido={Number(r?.valor_mes ?? 0)} lucro={Number(r?.lucro_mes ?? 0)} vendas={r?.vendas_mes ?? 0} />
            <TresNumeros
              itens={[
                { label: "Desde o início", value: brlSemCentavos(Number(r?.valor_total ?? 0)), hint: plural(r?.vendas_total ?? 0, "venda", "vendas") },
                {
                  label: "Estoque parado",
                  value: brlSemCentavos(Number(detalhe.estoque.valor_custo)),
                  hint: `${detalhe.estoque.unidades} un. em ${plural(detalhe.estoque.produtos_ativos, "produto", "produtos")}`,
                },
                { label: "Clientes", value: detalhe.clientes, hint: "cadastrados" },
              ]}
            />
          </>
        )}

        <div className="mt-3 grid items-start gap-7 lg:grid-cols-2">
          <Grupo titulo="Conta" semPadding>
            <LinhaInfo rotulo="Plano" valor={bloqueada(conta) ? "Bloqueada" : rotulo.texto} />
            <LinhaInfo rotulo="Desde" valor={formatData(dataISONoFuso(new Date(conta.created_at)))} />
            <LinhaInfo rotulo="Último acesso" valor={conta.last_sign_in_at ? formatDataCurta(dataISONoFuso(new Date(conta.last_sign_in_at))) : "Nunca"} />
            {detalhe && <LinhaInfo rotulo="Última venda" valor={r?.ultima_venda ? formatDataCurta(r.ultima_venda) : "Nenhuma"} />}
          </Grupo>
          <GerenciarConta conta={gerenciavel} />
        </div>

        {detalhe && (
          <div className="mt-3">
            <VendasDaConta
              detalhe={{
                mais_vendidos: detalhe.mais_vendidos,
                ultimas_vendas: detalhe.ultimas_vendas,
                produtos: detalhe.produtos.slice(0, PRODUTOS_NO_MAXIMO),
                estoque: detalhe.estoque,
              }}
            />
          </div>
        )}

        {/* bloquear no fim da tela, como manda o padrão */}
        {gerenciavel.podeBloquear && (
          <div className="mt-3 self-center">
            <AcoesConta id={conta.id} email={conta.email ?? ""} bloqueada={gerenciavel.bloqueada} />
          </div>
        )}
      </div>
    </div>
  );
}
