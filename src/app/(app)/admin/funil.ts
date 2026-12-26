// Funil das contas: do cadastro à assinatura paga, por data de cadastro. Só conta com o que o banco já guarda.

export type PeriodoFunil = "7" | "30" | "tudo";

export interface EtapaFunil {
  rotulo: string;
  qtd: number;
  fracao: number; // parte das contas cadastradas no período
  destaque: boolean;
}

export interface ContaNoFunil {
  criadaEm: string; // yyyy-mm-dd no fuso do negócio
  etapa: number; // etapaDoFunil: 0 cadastro, 1 produto, 2 venda
  dias: number; // dias ativos
  foiAssinar: boolean;
  jaPagou: boolean;
}

interface LinhaCobranca {
  status: string;
  proximo_vencimento: string | null;
  asaas_subscription_id: string | null;
}

// "atrasada" sozinha não prova pagamento: a primeira cobrança pode vencer sem nunca ter sido paga.
// proximo_vencimento só nasce de pagamento confirmado (webhook do Asaas). A linha guarda só o estado de hoje:
// quem pagou, deixou o período acabar e voltou a pendente deixa de contar em Assinou; quem ganhou cortesia
// depois de gerar a cobrança ou de pagar deixa de contar nas duas etapas.
export function passosDaAssinatura(a: LinhaCobranca | undefined) {
  const jaPagou = !!a && (a.status === "ativa" || !!a.proximo_vencimento);
  return { jaPagou, foiAssinar: jaPagou || !!a?.asaas_subscription_id };
}

// desde: primeiro dia de cadastro que entra (yyyy-mm-dd); nulo = todas as contas
export function montarFunil(contas: ContaNoFunil[], desde: string | null, comAssinatura: boolean): EtapaFunil[] {
  const base = desde ? contas.filter((c) => c.criadaEm >= desde) : contas;
  const etapa = (rotulo: string, conta: (c: ContaNoFunil) => boolean, destaque = false): EtapaFunil => {
    const qtd = base.filter(conta).length;
    return { rotulo, qtd, fracao: base.length ? qtd / base.length : 0, destaque };
  };
  return [
    etapa("Cadastro", () => true),
    etapa("1º produto", (c) => c.etapa >= 1),
    etapa("1ª venda", (c) => c.etapa === 2, true),
    etapa("3 dias ativos ou mais", (c) => c.dias >= 3),
    ...(comAssinatura ? [etapa("Foi assinar", (c) => c.foiAssinar), etapa("Assinou", (c) => c.jaPagou, true)] : []),
  ];
}
