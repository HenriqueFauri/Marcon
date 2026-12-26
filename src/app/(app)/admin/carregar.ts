import "server-only";
import type { User } from "@supabase/supabase-js";
import type { createAdminClient } from "@/lib/supabase/admin";
import { ehAdmin } from "@/lib/admin";
import { rotuloDaSituacao, situacaoDaAssinatura, type Situacao } from "@/lib/assinatura";
import { rotuloDoMotivo } from "@/lib/cortesia";
import { bloqueada, contaGerenciavel, etapaDoFunil, type FunilConta, type ResumoConta } from "./dados";
import { passosDaAssinatura } from "./funil";
import { contaParada } from "./paradas";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export type GrupoDeConta = "pagantes" | "cortesia" | "teste" | "gratis" | "outras";

// pagantes = assinatura ativa ou atrasada; cortesia = plano dado pelo admin; teste e grátis = o que o banco aplica
function grupoDaSituacao(s: Situacao): GrupoDeConta {
  if (s.tipo === "ativa" || s.tipo === "atrasada") return "pagantes";
  if (s.tipo === "cortesia") return "cortesia";
  if (s.tipo === "teste" || s.contaComo === "teste") return "teste";
  if (s.tipo === "gratis" || s.contaComo === "gratis") return "gratis";
  return "outras";
}

// o Supabase devolve as contas em páginas; junta todas
async function todasAsContas(admin: Admin) {
  const contas: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    contas.push(...data.users);
    if (data.users.length < 1000) return contas;
  }
}

// saques esperando o PIX: o número da aba Indicações
export async function saquesPendentes(admin: Admin) {
  const { data, error } = await admin.from("saques").select("valor").eq("status", "pedido");
  return { erro: !!error, qtd: data?.length ?? 0, valor: (data ?? []).reduce((s, x) => s + Number(x.valor), 0) };
}

// as contas já cruzadas com assinatura, números do mês e funil; a mais nova primeiro
export async function carregarContas(admin: Admin) {
  const [contas, { data: assinaturas, error: erroAssinaturas }, { data: resumos, error: erroResumo }, { data: funis, error: erroFunil }] = await Promise.all([
    todasAsContas(admin),
    admin.from("assinaturas").select("owner_id, plano, ciclo, status, asaas_subscription_id, proximo_vencimento, cortesia_ate, cortesia_em, cortesia_motivo"),
    admin.rpc("admin_resumo_por_conta"),
    admin.rpc("admin_funil_por_conta"),
  ]);
  const funilPorConta = new Map(((funis ?? []) as FunilConta[]).map((f) => [f.owner_id, f]));
  const assinaturaPorConta = new Map((assinaturas ?? []).map((a) => [a.owner_id as string, a]));
  const resumoPorConta = new Map(((resumos ?? []) as ResumoConta[]).map((r) => [r.owner_id, r]));

  const linhas = contas
    .map((u) => {
      const situacao = situacaoDaAssinatura(assinaturaPorConta.get(u.id) ?? null, u.created_at);
      const negocio = (u.user_metadata?.nome_negocio as string | undefined) || null;
      const nome = (u.user_metadata?.nome as string | undefined) ?? (u.user_metadata?.full_name as string | undefined) ?? null;
      const titulo = negocio ?? nome ?? u.email ?? "Sem nome";
      const eAdmin = ehAdmin(u);
      const resumo = resumoPorConta.get(u.id);
      const eBloqueada = bloqueada(u);
      return {
        u,
        situacao,
        rotulo: rotuloDaSituacao(situacao),
        grupo: grupoDaSituacao(situacao),
        resumo,
        // sem a função (erro ou migration 0069 não aplicada) não inventa "Sem produto"
        funil: erroFunil ? null : etapaDoFunil(u, funilPorConta.get(u.id)),
        dias: Number(funilPorConta.get(u.id)?.dias_ativos ?? 0),
        ...passosDaAssinatura(assinaturaPorConta.get(u.id)),
        titulo,
        negocio,
        nome,
        eAdmin,
        bloqueada: eBloqueada,
        // sem os números das contas a última venda some e todo mundo pareceria parado
        diasParada:
          erroResumo || eAdmin || eBloqueada
            ? null
            : contaParada({ criadaEm: u.created_at, ultimoLogin: u.last_sign_in_at, ultimaVenda: resumo?.ultima_venda }),
        motivo: situacao.tipo === "cortesia" ? rotuloDoMotivo(assinaturaPorConta.get(u.id)?.cortesia_motivo) : null,
        // a lista marca o admin pelo primeiro fator; as ações no servidor conferem os dois
        gerenciavel: contaGerenciavel(u, {
          titulo,
          situacao,
          motivo: assinaturaPorConta.get(u.id)?.cortesia_motivo,
          admin: eAdmin,
          resumo,
        }),
      };
    })
    .sort((a, b) => b.u.created_at.localeCompare(a.u.created_at));

  return { linhas, erroResumo, erroFunil, erroAssinaturas };
}

export type LinhaConta = Awaited<ReturnType<typeof carregarContas>>["linhas"][number];
