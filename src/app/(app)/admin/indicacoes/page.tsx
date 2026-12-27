import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminConfirmado } from "@/lib/admin";
import { dataISONoFuso, formatBRL } from "@/lib/format";
import { COMISSAO_MAXIMA, COMISSAO_PERCENTUAL, resumoDoAfiliado } from "@/lib/indicacao";
import { ErrorMessage, FaixaNumeros, PageHeader } from "@/components/ui";
import { Grupo } from "@/components/ajustes";
import { AbasAdmin, Avatar } from "../pecas";
import { diaMes } from "../formato";
import { AcoesSaque } from "./acoes-saque";
import { LinhaAfiliado } from "./percentual-afiliado";

export const metadata: Metadata = { title: "Indicações" };

interface Saque {
  id: string;
  afiliado_id: string;
  valor: number;
  chave_pix: string;
  status: "pedido" | "pago" | "recusado";
  pedido_em: string;
  resolvido_em: string | null;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const dia = (quando: string) => diaMes(dataISONoFuso(new Date(quando)));

// linha vazia dentro de um Grupo sem padding
function Vazio({ children }: { children: string }) {
  return <p className="px-4 py-3 text-[15px] text-ink-muted">{children}</p>;
}

export default async function IndicacoesAdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await adminConfirmado(user))) notFound();

  const admin = createAdminClient();
  if (!admin) {
    return (
      <div>
        <PageHeader title="Administração" />
        <ErrorMessage>Defina SUPABASE_SERVICE_ROLE_KEY no servidor para ver os saques.</ErrorMessage>
      </div>
    );
  }

  const [{ data: saquesData, error }, { data: comissoes }, { data: indicacoes }, { data: afiliadosData }] = await Promise.all([
    admin.from("saques").select("id, afiliado_id, valor, chave_pix, status, pedido_em, resolvido_em").order("pedido_em", { ascending: false }).limit(200),
    admin.from("comissoes").select("afiliado_id, valor, liberada_em, estornada_em"),
    admin.from("indicacoes").select("afiliado_id"),
    admin.from("afiliados").select("owner_id, codigo, percentual"),
  ]);

  if (error) {
    return (
      <div>
        <PageHeader title="Administração" />
        <AbasAdmin atual="indicacoes" saques={0} />
        <ErrorMessage>Não consegui ler os saques. Rode a migration 0023_indicacoes.sql.</ErrorMessage>
      </div>
    );
  }

  const saques = (saquesData ?? []) as Saque[];
  const pendentes = saques.filter((s) => s.status === "pedido").reverse(); // o mais antigo primeiro
  const resolvidos = saques.filter((s) => s.status !== "pedido").slice(0, 20);

  // total que o Marcon ainda deve aos afiliados, separado em "pode sacar já" e "ainda em carência"
  const resumo = resumoDoAfiliado(comissoes ?? [], saques);

  const indicados = indicacoes?.length ?? 0;

  // afiliados com indicados ou percentual negociado primeiro; os que só abriram a tela ficam no fim
  const indicadosPor = new Map<string, number>();
  for (const i of indicacoes ?? []) indicadosPor.set(i.afiliado_id, (indicadosPor.get(i.afiliado_id) ?? 0) + 1);
  const ganhoPor = new Map<string, number>();
  for (const c of comissoes ?? []) {
    if (!c.estornada_em) ganhoPor.set(c.afiliado_id, (ganhoPor.get(c.afiliado_id) ?? 0) + Number(c.valor));
  }
  const afiliados = [...(afiliadosData ?? [])]
    .sort(
      (a, b) =>
        (indicadosPor.get(b.owner_id) ?? 0) - (indicadosPor.get(a.owner_id) ?? 0) ||
        Number(b.percentual !== null) - Number(a.percentual !== null),
    )
    .slice(0, 50);

  // nome de cada afiliado nas listas
  const ids = [...new Set([...pendentes, ...resolvidos].map((s) => s.afiliado_id).concat(afiliados.map((a) => a.owner_id)))];
  const contas = await Promise.all(ids.map((id) => admin.auth.admin.getUserById(id)));
  const rotuloDe = new Map(
    ids.map((id, i) => {
      const u = contas[i].data.user;
      const nome = (u?.user_metadata?.nome as string | undefined) ?? (u?.user_metadata?.full_name as string | undefined) ?? (u?.user_metadata?.nome_negocio as string | undefined) ?? u?.email ?? "Sem nome";
      return [id, { nome, email: u?.email ?? "" }];
    }),
  );

  return (
    <div>
      <PageHeader title="Administração" />
      <AbasAdmin atual="indicacoes" saques={pendentes.length} />

      <FaixaNumeros
        className="mb-7"
        itens={[
          {
            label: "Para pagar",
            value: formatBRL(pendentes.reduce((s, p) => s + Number(p.valor), 0)),
            tone: pendentes.length > 0 ? "warning" : "neutral",
            hint: plural(pendentes.length, "pedido", "pedidos"),
          },
          { label: "Já pode sacar", value: formatBRL(resumo.disponivel), hint: "ainda não pedido" },
          { label: "Em carência", value: formatBRL(resumo.aLiberar), hint: "não liberado" },
          { label: "Indicados", value: indicados, hint: `${formatBRL(resumo.sacado)} já pagos` },
        ]}
      />

      <div className="flex flex-col gap-7">
        {/* primeiro o que pede ação: os saques para pagar. O menu de cada linha abre por cima do cartão. */}
        <Grupo titulo="Para pagar" semPadding className="[&>div]:overflow-visible">
          {pendentes.length === 0 ? (
            <Vazio>Nenhum saque pendente.</Vazio>
          ) : (
            pendentes.map((s) => {
              const nome = rotuloDe.get(s.afiliado_id)?.nome ?? "Sem nome";
              return (
                <div key={s.id} className="flex flex-col gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar nome={nome} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-[17px] text-ink">{nome}</span>
                        <span className="shrink-0 text-[17px] font-semibold tabular-nums text-ink sm:hidden">{formatBRL(Number(s.valor))}</span>
                      </span>
                      <span className="block break-all text-[13px] text-ink-muted">PIX {s.chave_pix}</span>
                      <span className="block text-[13px] text-ink-muted">pediu em {dia(s.pedido_em)}</span>
                    </span>
                    <span className="hidden shrink-0 text-[17px] font-semibold tabular-nums text-ink sm:block">{formatBRL(Number(s.valor))}</span>
                  </div>
                  <AcoesSaque id={s.id} valor={Number(s.valor)} chavePix={s.chave_pix} />
                </div>
              );
            })
          )}
        </Grupo>

        <div className="grid items-start gap-7 lg:grid-cols-2">
          <Grupo titulo="Afiliados" semPadding rodape={`Padrão ${COMISSAO_PERCENTUAL}%, máximo ${COMISSAO_MAXIMA}%. Vale para as próximas comissões.`}>
            {afiliados.length === 0 ? (
              <Vazio>Nenhum afiliado ainda.</Vazio>
            ) : (
              afiliados.map((a) => (
                <LinhaAfiliado
                  key={a.owner_id}
                  id={a.owner_id}
                  nome={rotuloDe.get(a.owner_id)?.nome ?? "Sem nome"}
                  email={rotuloDe.get(a.owner_id)?.email ?? ""}
                  codigo={a.codigo}
                  indicados={indicadosPor.get(a.owner_id) ?? 0}
                  ganho={ganhoPor.get(a.owner_id) ?? 0}
                  atual={a.percentual === null ? null : Number(a.percentual)}
                />
              ))
            )}
          </Grupo>

          {resolvidos.length > 0 && (
            <Grupo titulo="Resolvidos" semPadding>
              {resolvidos.map((s) => (
                <div key={s.id} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] text-ink">{rotuloDe.get(s.afiliado_id)?.nome}</span>
                    <span className={`block text-[13px] ${s.status === "pago" ? "text-positive" : "text-danger"}`}>
                      {s.status === "pago" ? "Pago" : "Recusado"}
                      {s.resolvido_em && ` em ${dia(s.resolvido_em)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[17px] tabular-nums text-ink">{formatBRL(Number(s.valor))}</span>
                </div>
              ))}
            </Grupo>
          )}
        </div>
      </div>
    </div>
  );
}
