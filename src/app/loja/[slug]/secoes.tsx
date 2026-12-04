import type { Diferencial, SobreALoja as Sobre } from "@/lib/vitrine-pagina";

// Seções da página completa. Sem conteúdo, não aparecem.

export function SobreALoja({ sobre, pagamentos }: { sobre: Sobre; pagamentos: string[] }) {
  const itens = [
    { rotulo: "Região atendida", valor: sobre.regiao },
    { rotulo: "Envio", valor: sobre.envio },
    { rotulo: "Garantia e troca", valor: sobre.trocas },
  ].filter((i) => i.valor);
  if (!sobre.texto && itens.length === 0) return null;
  // as formas de pagamento completam o cartão, mas sozinhas não criam a seção
  if (pagamentos.length > 0) itens.push({ rotulo: "Formas de pagamento", valor: pagamentos.join(", ") });
  return (
    <section className="revela mt-10" aria-label="Sobre a loja">
      <h2 className="mb-2.5 text-[15px] font-semibold">Sobre a loja</h2>
      <div className={`hairline rounded-3xl bg-surface p-5 sm:p-6 ${sobre.texto && itens.length > 0 ? "lg:grid lg:grid-cols-2 lg:gap-10 lg:p-8" : ""}`}>
        {sobre.texto && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-2">{sobre.texto}</p>}
        {itens.length > 0 && (
          <dl className={`divide-y divide-line ${sobre.texto ? "mt-4 border-t border-line lg:mt-0 lg:border-t-0 lg:[&>div:first-child]:pt-0" : ""}`}>
            {itens.map((i) => (
              <div key={i.rotulo} className="py-3 last:pb-0">
                <dt className="text-[13px] text-ink-muted">{i.rotulo}</dt>
                <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{i.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

export function Diferenciais({ itens }: { itens: Diferencial[] }) {
  if (itens.length === 0) return null;
  const colunas = itens.length === 1 ? "" : itens.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3";
  return (
    <section className="revela mt-10" aria-label="Por que comprar aqui">
      <h2 className="mb-2.5 text-[15px] font-semibold">Por que comprar aqui</h2>
      <ul className={`grid gap-3 ${colunas}`}>
        {itens.map((d, i) => (
          <li key={i} className="hairline rounded-2xl bg-surface p-4 transition duration-300 motion-reduce:transition-none sm:p-5 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-lg">
            <span aria-hidden="true" className="mb-2 block h-1 w-8 rounded-full bg-[var(--loja)]" />
            <p className="break-words text-[15px] font-semibold">{d.titulo}</p>
            {d.texto && <p className="mt-1 break-words text-[13px] leading-snug text-ink-muted">{d.texto}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
