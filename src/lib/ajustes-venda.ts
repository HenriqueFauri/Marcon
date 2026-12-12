// Ordem das formas de pagamento e canal padrão da Nova venda. São preferências da conta
// (user_metadata), sem coluna no banco; quem não escolheu segue em ordem alfabética.

type Meta = Record<string, unknown> | undefined;

export function ordenarFormas<T extends { id: string }>(lista: T[], meta: Meta): T[] {
  const ordem = Array.isArray(meta?.ordem_formas) ? (meta.ordem_formas as unknown[]) : [];
  const posicao = (id: string) => {
    const i = ordem.indexOf(id);
    return i < 0 ? ordem.length : i;
  };
  return [...lista].sort((a, b) => posicao(a.id) - posicao(b.id));
}

export function canalPadrao(meta: Meta): string | null {
  return typeof meta?.canal_padrao === "string" ? meta.canal_padrao : null;
}
