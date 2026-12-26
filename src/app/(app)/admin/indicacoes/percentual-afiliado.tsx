"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { Grupo, LinhaCampo } from "@/components/ajustes";
import { IconChevronRight } from "@/components/icons";
import { btnPrimary, valorLinha } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import { COMISSAO_MAXIMA, COMISSAO_PERCENTUAL } from "@/lib/indicacao";
import { definirPercentualAfiliado } from "../actions";
import { Avatar } from "../pecas";

// Linha de um afiliado: o toque abre a folha do percentual.
export function LinhaAfiliado({
  id,
  nome,
  email,
  codigo,
  indicados,
  ganho,
  atual,
}: {
  id: string;
  nome: string;
  email: string;
  codigo: string;
  indicados: number;
  ganho: number;
  atual: number | null;
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState("");

  const digitado = valor.trim() === "" ? null : Number(valor.replace("%", "").replace(",", "."));
  const pct = atual ?? COMISSAO_PERCENTUAL;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setValor(atual === null ? "" : String(atual));
          setAberto(true);
        }}
        className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition first:rounded-t-3xl first:border-t-0 last:rounded-b-3xl hover:bg-fill/60 active:bg-fill"
      >
        <Avatar nome={nome} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] text-ink">{nome}</span>
          <span className="block truncate text-[13px] text-ink-muted">
            {codigo} · {indicados === 1 ? "1 indicado" : `${indicados} indicados`}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[17px] tabular-nums text-ink">{formatBRL(ganho)}</span>
          <span className={`block text-[13px] tabular-nums ${pct !== COMISSAO_PERCENTUAL ? "font-semibold text-brand-text" : "text-ink-muted"}`}>{pct}%</span>
        </span>
        <IconChevronRight width={16} height={16} className="shrink-0 text-ink-muted" />
      </button>

      <Modal open={aberto} onClose={() => setAberto(false)} title={nome} description={email} folha size="sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => definirPercentualAfiliado(id, digitado), {
              onSuccess: () => {
                setAberto(false);
                router.refresh();
              },
            });
          }}
        >
          <Grupo semPadding rodape={`Vazio é o padrão de ${COMISSAO_PERCENTUAL}%. Máximo ${COMISSAO_MAXIMA}%.`}>
            <div className="px-4">
              <LinhaCampo rotulo="Percentual (%)">
                <input
                  type="text"
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder={String(COMISSAO_PERCENTUAL)}
                  aria-label="Percentual de comissão"
                  className={valorLinha}
                />
              </LinhaCampo>
            </div>
          </Grupo>
          <button type="submit" className={`${btnPrimary} w-full`} disabled={isPending || digitado === atual}>
            Salvar
          </button>
        </form>
      </Modal>
    </>
  );
}
