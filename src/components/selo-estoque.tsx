import type { ProdutoComEstoque } from "@/types/domain";
import { situacaoEstoque } from "@/lib/estoque";
import { Badge } from "./ui";

// Selo do estoque, igual na lista, na galeria e na tela do produto. Estoque negativo (vendeu além do
// que havia) aparece como o que falta, nunca como "−5 un".
export function SeloEstoque({ produto }: { produto: Pick<ProdutoComEstoque, "estoque_total" | "alerta_estoque_baixo" | "unidade_medida"> }) {
  const n = produto.estoque_total;
  const un = produto.unidade_medida;
  if (n < 0) return <Badge tone="negative">{n === -1 ? `Falta 1 ${un}` : `Faltam ${-n} ${un}`}</Badge>;
  if (n === 0) return <Badge tone="negative">Zerado</Badge>;
  if (situacaoEstoque(produto) === "baixo") return <Badge tone="warning">{`Acabando, ${n} ${un}`}</Badge>;
  return <Badge tone="positive">{`${n} ${un}`}</Badge>;
}
