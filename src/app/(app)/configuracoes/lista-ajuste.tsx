"use client";

import { useState } from "react";
import { Grupo, Interruptor } from "@/components/ajustes";
import { ConfirmButton } from "@/components/confirm-button";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { Field, btnPrimary, btnSmallNeutro, inputClass } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import { criarCanal, criarFormaPagamento, excluirCanal, excluirFormaPagamento, salvarItem, salvarOrdemFormas } from "./actions";
import { vendasEmTexto } from "./cartoes";
import type { ItemComTotal } from "./dados";

const TIPOS = {
  formas: {
    criar: criarFormaPagamento,
    excluir: excluirFormaPagamento,
    nova: "Nova forma",
    adicionar: "Adicionar forma",
    exemplo: "Ex: Boleto",
    sugestoes: ["PIX", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto"],
  },
  canais: {
    criar: criarCanal,
    excluir: excluirCanal,
    nova: "Novo canal",
    adicionar: "Adicionar canal",
    exemplo: "Ex: Shopee",
    sugestoes: ["Facebook Marketplace", "WhatsApp", "OLX", "Instagram", "Mercado Livre", "Shopee"],
  },
};

const LINHA = "flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0";

// formas de pagamento (com ordem) e canais de venda (com canal padrão)
export function ListaAjuste({
  tipo,
  titulo,
  itens,
  padraoId = null,
}: {
  tipo: keyof typeof TIPOS;
  titulo: string;
  itens: ItemComTotal[];
  padraoId?: string | null;
}) {
  const cfg = TIPOS[tipo];
  const { isPending, run } = useAction();
  // null = janela fechada; "novo" = adicionando
  const [aberto, setAberto] = useState<ItemComTotal | "novo" | null>(null);
  const item = aberto && aberto !== "novo" ? aberto : null;
  const existentes = new Set(itens.map((i) => i.nome.toLowerCase()));
  const faltando = cfg.sugestoes.filter((s) => !existentes.has(s.toLowerCase()));
  const fechar = () => setAberto(null);

  function mover(indice: number, passo: -1 | 1) {
    const ids = itens.map((i) => i.id);
    [ids[indice], ids[indice + passo]] = [ids[indice + passo], ids[indice]];
    run(() => salvarOrdemFormas(ids));
  }

  function criar(nome: string) {
    const fd = new FormData();
    fd.set("nome", nome);
    run(() => cfg.criar(fd), { onSuccess: fechar });
  }

  return (
    <>
      <Grupo titulo={titulo} semPadding>
        {itens.map((i, n) => (
          <div key={i.id} className={LINHA}>
            {tipo === "formas" && (
              <span className="-my-2 -ml-2 flex shrink-0 flex-col">
                {([-1, 1] as const).map((passo) => (
                  <button
                    key={passo}
                    type="button"
                    disabled={isPending || (passo < 0 ? n === 0 : n === itens.length - 1)}
                    onClick={() => mover(n, passo)}
                    aria-label={`${passo < 0 ? "Subir" : "Descer"} ${i.nome}`}
                    className="flex h-7 w-9 items-center justify-center text-[11px] leading-none text-ink-muted transition hover:text-brand-text disabled:opacity-25"
                  >
                    {passo < 0 ? "▲" : "▼"}
                  </button>
                ))}
              </span>
            )}
            <button type="button" onClick={() => setAberto(i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] text-ink">{i.nome}</span>
                <span className="block text-[13px] text-ink-muted">
                  {i.qtd ? vendasEmTexto(i.qtd) : "Sem vendas"}
                  {padraoId === i.id && <b className="font-semibold text-positive"> · Padrão</b>}
                </span>
              </span>
              {i.total > 0 && <span className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{formatBRL(i.total)}</span>}
              <span aria-hidden="true" className="text-lg text-ink-faint">›</span>
            </button>
          </div>
        ))}
        <div className={LINHA}>
          <button type="button" onClick={() => setAberto("novo")} className="w-full text-left text-[17px] font-semibold text-brand-text">
            + {cfg.adicionar}
          </button>
        </div>
      </Grupo>

      <Modal open={aberto !== null} onClose={fechar} title={item ? item.nome : cfg.nova} folha>
        <form
          key={item?.id ?? "novo"}
          action={(fd) => run(() => (item ? salvarItem(tipo, item.id, fd) : cfg.criar(fd)), { onSuccess: fechar })}
          className="flex flex-col gap-4"
        >
          <Field label="Nome">
            <input name="nome" required maxLength={60} defaultValue={item?.nome ?? ""} placeholder={cfg.exemplo} className={inputClass} />
          </Field>
          {!item && faltando.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {faltando.map((s) => (
                <button key={s} type="button" disabled={isPending} onClick={() => criar(s)} className={btnSmallNeutro}>
                  + {s}
                </button>
              ))}
            </div>
          )}
          {item && tipo === "canais" && <Interruptor name="padrao" padrao={padraoId === item.id} titulo="Canal padrão" />}
          <button type="submit" disabled={isPending} className={`${btnPrimary} w-full`}>
            <RotuloAcao pendente={isPending} ocupado="Salvando...">
              {item ? "Salvar" : "Adicionar"}
            </RotuloAcao>
          </button>
        </form>
        {item && (
          <div className="mt-3 text-center">
            <ConfirmButton
              title={`Excluir “${item.nome}”?`}
              description="Vendas antigas mantêm o nome registrado."
              confirmLabel="Excluir"
              ariaLabel={`Excluir ${item.nome}`}
              onConfirm={async () => {
                const r = await cfg.excluir(item.id);
                if (r.ok) fechar();
                return r;
              }}
              className="text-[15px] font-medium text-danger hover:opacity-80"
            >
              Excluir
            </ConfirmButton>
          </div>
        )}
      </Modal>
    </>
  );
}
