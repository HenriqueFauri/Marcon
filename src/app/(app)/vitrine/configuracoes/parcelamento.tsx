"use client";

import { useState } from "react";
import { useAction } from "@/components/use-action";
import { RotuloAcao } from "@/components/rotulo-acao";
import { formatBRL } from "@/lib/format";
import { calcularParcela, type TaxaParcela } from "@/lib/vitrine";
import { Field, btnIconDanger, btnSecondary, inputClass } from "@/components/ui";
import { IconTrash } from "@/components/icons";
import { Grupo, Interruptor } from "../campos";
import { salvarParcelamento } from "../actions";

function formatarTaxa(taxa: number) {
  return taxa.toLocaleString("pt-BR", { minimumFractionDigits: taxa % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

function parseTaxa(bruto: string) {
  const limpo = bruto.replace(/\s+/g, "").replace("%", "").replace(",", ".");
  if (!limpo) return NaN;
  return Number(limpo);
}

// Simulação de parcelamento no cartão: o lojista informa as taxas do banco por parcela
// e a vitrine calcula e mostra as opções sobre o preço de cada produto.
export function ParcelamentoConfig({ inicial, mostrarInicial }: { inicial: TaxaParcela[]; mostrarInicial: boolean }) {
  const { isPending, run } = useAction();
  const [lista, setLista] = useState<TaxaParcela[]>(inicial);
  const [mostrar, setMostrar] = useState(mostrarInicial);
  const [parcelasInput, setParcelasInput] = useState(() => String((inicial.at(-1)?.parcelas ?? 1) + 1));
  const [taxaInput, setTaxaInput] = useState("");
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setErroLocal(null);
    const parcelas = Number(parcelasInput);
    const taxa = taxaInput.trim() === "" ? 0 : parseTaxa(taxaInput);
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 18) {
      setErroLocal("Informe uma quantidade de 1 a 18 parcelas.");
      return;
    }
    if (!Number.isFinite(taxa) || taxa < 0 || taxa >= 100) {
      setErroLocal("A taxa precisa ficar entre 0% e 99,99%.");
      return;
    }
    const taxaArredondada = Math.round(taxa * 100) / 100;
    const proxima = [...lista.filter((item) => item.parcelas !== parcelas), { parcelas, taxa: taxaArredondada }].sort(
      (a, b) => a.parcelas - b.parcelas,
    );
    setLista(proxima);
    setParcelasInput(String(Math.min(parcelas + 1, 18)));
    setTaxaInput("");
  }

  function preencherPadrao() {
    setErroLocal(null);
    setAviso("As parcelas novas entram sem juros. Ajuste as taxas antes de salvar.");
    const existentes = new Map(lista.map((i) => [i.parcelas, i.taxa]));
    const padrao: TaxaParcela[] = [];
    for (let p = 1; p <= 12; p += 1) {
      padrao.push({ parcelas: p, taxa: existentes.get(p) ?? 0 });
    }
    setLista([...padrao, ...lista.filter((item) => item.parcelas > 12)]);
  }

  function atualizarTaxa(parcelas: number, campo: HTMLInputElement, anterior: number) {
    const taxa = campo.value.trim() === "" ? 0 : parseTaxa(campo.value);
    if (!Number.isFinite(taxa) || taxa < 0 || taxa >= 100) {
      campo.value = formatarTaxa(anterior);
      setErroLocal(`A taxa de ${parcelas}x precisa ficar entre 0% e 99,99%.`);
      return;
    }
    setErroLocal(null);
    setLista((atual) =>
      atual.map((item) => (item.parcelas === parcelas ? { ...item, taxa: Math.round(taxa * 100) / 100 } : item)),
    );
  }

  function remover(parcelas: number) {
    setLista((atual) => atual.filter((item) => item.parcelas !== parcelas));
  }

  return (
    <Grupo
      titulo="Parcelamento com taxas"
      semPadding={lista.length > 0}
      rodape="Informe a taxa do banco em cada parcela (0% = sem juros). A vitrine exibe o valor da parcela e a taxa sobre o preço do produto."
    >
      <div className={lista.length > 0 ? "border-b border-line px-4 py-3" : ""}>
        <Interruptor
          name="mostrar_parcelamento"
          padrao={mostrar}
          onMudar={setMostrar}
          titulo="Mostrar na vitrine"
          ajuda="Desligado, as taxas ficam guardadas e o cliente vê só o preço à vista."
        />
      </div>
      {lista.length > 0 && (
        <ul className="divide-y divide-line">
          {lista.map((item) => {
            const exemplo = calcularParcela(100, item);
            return (
              <li key={item.parcelas} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-10 shrink-0 text-[17px] font-semibold tabular-nums text-ink">{item.parcelas}x</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-ink-muted tabular-nums">
                    Em R$ 100,00: {item.parcelas}x de {formatBRL(exemplo.valorParcela)}
                    {item.taxa > 0 ? ` (total ${formatBRL(exemplo.total)})` : " sem juros"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center rounded-xl bg-fill px-2.5 py-1.5 text-[14px] text-ink focus-within:ring-2 focus-within:ring-brand/30">
                    <span className="sr-only">Taxa para {item.parcelas}x</span>
                    <input
                      key={item.taxa}
                      type="text"
                      inputMode="decimal"
                      defaultValue={formatarTaxa(item.taxa)}
                      onBlur={(e) => atualizarTaxa(item.parcelas, e.target, item.taxa)}
                      className="w-14 bg-transparent text-right tabular-nums outline-none"
                    />
                    <span className="ml-1 text-ink-muted">%</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => remover(item.parcelas)}
                    aria-label={`Remover ${item.parcelas}x`}
                    className={btnIconDanger}
                  >
                    <IconTrash width={16} height={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form
        onSubmit={adicionar}
        className={`flex flex-col gap-3 ${lista.length > 0 ? "border-t border-line px-4 py-3" : ""}`}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[8rem_10rem_1fr]">
          <Field label="Parcelas">
            <input
              type="number"
              min={1}
              max={18}
              value={parcelasInput}
              onChange={(e) => setParcelasInput(e.target.value)}
              placeholder="2"
              className={inputClass}
            />
          </Field>
          <Field label="Taxa (%)">
            <input
              type="text"
              inputMode="decimal"
              value={taxaInput}
              onChange={(e) => setTaxaInput(e.target.value)}
              placeholder="4,50"
              className={inputClass}
            />
          </Field>
          <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
            <button type="submit" className={`${btnSecondary} w-full py-2.5 sm:w-auto`}>
              Adicionar parcela
            </button>
          </div>
        </div>

        {erroLocal && <p className="text-[13px] text-danger">{erroLocal}</p>}
        {aviso && <p className="text-[13px] text-ink-muted">{aviso}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isPending}
            onClick={() => run(() => salvarParcelamento(lista, mostrar))}
            className={`${btnSecondary} w-full py-3 sm:w-auto`}
          >
            <RotuloAcao pendente={isPending} ocupado="Salvando...">
              Salvar parcelamento
            </RotuloAcao>
          </button>
          {lista.length < 12 && (
            <button type="button" onClick={preencherPadrao} className="px-3 py-2 text-[14px] font-medium text-brand-text hover:underline">
              Preencher de 1x a 12x
            </button>
          )}
          {lista.length > 0 && (
            <button type="button" onClick={() => setLista([])} className="px-3 py-2 text-[14px] font-medium text-danger hover:underline">
              Limpar parcelas
            </button>
          )}
        </div>
      </form>
    </Grupo>
  );
}
