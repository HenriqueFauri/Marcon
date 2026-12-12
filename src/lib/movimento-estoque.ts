import type { MovimentoEstoque } from "@/types/domain";
import { somarDias } from "@/lib/format";

// Junta vendas, compras, saídas e contagens de um produto numa linha do tempo só, com o saldo depois
// de cada uma. O banco não guarda o saldo: ele é refeito de trás para a frente, a partir do estoque de hoje.
// Limite conhecido: devolução que não volta ao estoque e venda importada cancelada mudam a conta sem
// deixar movimento, então o saldo de antes delas pode diferir por essas unidades.

export interface VendaDoProduto {
  id: string;
  quantidade: number;
  preco_unitario: number;
  custo_unitario: number;
  produto_nome: string;
  variacao_id: string | null;
  vendas: { id: string; data: string; cliente_nome: string | null; created_at: string; importado_ref: string | null };
}

export interface LinhaMovimento {
  id: string;
  tipo: "venda" | "compra" | "saida" | "contagem" | "ajuste";
  titulo: string;
  detalhe: string | null;
  data: string;
  quantidade: number; // com sinal: negativo saiu, positivo entrou
  saldo: number | null; // nulo: não entra na conta (variação que foi excluída)
  valor: number; // total da linha, a preço de venda ou de custo
  href: string | null;
}

export interface SerieEstoque {
  dias: { data: string; saldo: number }[];
  compras: { dia: number; quantidade: number }[]; // dia = posição em dias
}

// "Produto — Variação" vira só a variação (a venda e o movimento gravam os dois juntos)
const variacaoDe = (nome: string, produto: string) => (nome.startsWith(`${produto} — `) ? nome.slice(produto.length + 3).replace(/ — /g, ", ") : null);

function lerMovimento(m: MovimentoEstoque): Pick<LinhaMovimento, "tipo" | "titulo"> & { nota: string | null } {
  const obs = m.observacoes?.trim() || null;
  if (m.tipo === "compra") return { tipo: "compra", titulo: "Compra", nota: [m.fornecedor_nome, obs].filter(Boolean).join(", ") || null };
  if (m.tipo === "devolucao") return { tipo: "ajuste", titulo: "Devolução", nota: obs };
  if (obs?.startsWith("Ajuste de contagem")) return { tipo: "contagem", titulo: "Contagem", nota: obs.replace(/^Ajuste de contagem:?\s*/, "").replace(/ · /g, ", ") || null };
  if (m.quantidade < 0) return { tipo: "saida", titulo: "Saída", nota: obs };
  return { tipo: "ajuste", titulo: "Ajuste", nota: obs };
}

export function montarMovimento({
  estoque,
  vendas,
  movimentos,
  movimentosCortados,
  comVariacoes,
  produto,
  hoje,
  dias = 30,
}: {
  estoque: number;
  vendas: VendaDoProduto[];
  movimentos: MovimentoEstoque[]; // do mais novo ao mais antigo
  // a leitura parou no limite: antes do último movimento lido o saldo não fecha, então a lista para ali
  movimentosCortados: boolean;
  // variação excluída leva o estoque dela junto, e as linhas dela ficam sem variacao_id: fora do saldo
  comVariacoes: boolean;
  produto: string;
  hoje: string;
  dias?: number;
}): { linhas: LinhaMovimento[]; serie: SerieEstoque | null } {
  // o ajuste grava a data em UTC: depois das 21h ele sai com a data de amanhã
  const ateHoje = (data: string) => (data > hoje ? hoje : data);

  const itens = [
    // venda importada é histórico e não mexeu no estoque: fora do saldo
    ...vendas
      .filter((v) => !v.vendas.importado_ref)
      .map((v) => ({
        id: v.id,
        tipo: "venda" as const,
        titulo: "Venda",
        detalhe: [v.vendas.cliente_nome || "Avulsa", variacaoDe(v.produto_nome, produto)].filter(Boolean).join(", "),
        data: ateHoje(v.vendas.data),
        criado: v.vendas.created_at,
        quantidade: -Number(v.quantidade),
        valor: Number(v.quantidade) * Number(v.preco_unitario),
        conta: !comVariacoes || v.variacao_id !== null,
        href: `/vendas/${v.vendas.id}`,
      })),
    ...movimentos.map((m) => {
      const { nota, ...resto } = lerMovimento(m);
      return {
        id: m.id,
        ...resto,
        detalhe: [variacaoDe(m.produto_nome, produto), nota].filter(Boolean).join(", ") || null,
        data: ateHoje(m.data),
        criado: m.created_at,
        quantidade: Number(m.quantidade),
        valor: Math.abs(Number(m.quantidade) * Number(m.valor_unitario)),
        conta: !comVariacoes || m.variacao_id !== null,
        href: null,
      };
    }),
  ].sort((a, b) => b.data.localeCompare(a.data) || b.criado.localeCompare(a.criado));

  const limite = movimentosCortados ? ateHoje(movimentos[movimentos.length - 1]?.data ?? hoje) : null;
  let saldo = estoque;
  const linhas: LinhaMovimento[] = [];
  for (const i of itens) {
    if (limite && i.data < limite) break;
    linhas.push({ id: i.id, tipo: i.tipo, titulo: i.titulo, detalhe: i.detalhe, data: i.data, quantidade: i.quantidade, valor: i.valor, href: i.href, saldo: i.conta ? saldo : null });
    if (i.conta) saldo -= i.quantidade;
  }

  // saldo no fim de cada dia da janela
  const inicio = somarDias(hoje, -dias);
  const contadas = linhas.filter((l) => l.saldo !== null);
  if (!contadas.some((l) => l.data > inicio)) return { linhas, serie: null };
  const doDia = new Map<string, { total: number; comprado: number }>();
  for (const l of contadas) {
    const d = doDia.get(l.data) ?? { total: 0, comprado: 0 };
    d.total += l.quantidade;
    if (l.tipo === "compra") d.comprado += l.quantidade;
    doDia.set(l.data, d);
  }
  const serie: SerieEstoque = { dias: [], compras: [] };
  let fim = estoque;
  for (let i = dias; i >= 0; i--) {
    const data = somarDias(hoje, i - dias);
    serie.dias[i] = { data, saldo: fim };
    const d = doDia.get(data);
    if (d?.comprado && i > 0) serie.compras.push({ dia: i, quantidade: d.comprado });
    fim -= d?.total ?? 0;
  }
  return { linhas, serie };
}
