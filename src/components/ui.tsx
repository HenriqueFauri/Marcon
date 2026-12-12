import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

// Classes compartilhadas: mantêm o visual consistente entre telas sem precisar
// de uma biblioteca de componentes.
export const inputClass =
  "w-full rounded-xl border border-transparent bg-fill px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:ring-4 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-50";

// Botões de canto 9px (aprovado pelo dono no protótipo, 11/12): o principal é terracota cheia,
// sem degradê, com texto branco (o tom escuro .bg-botao passa em contraste).
const btnBase =
  "inline-flex items-center justify-center gap-1.5 rounded-[9px] text-[15px] font-semibold transition outline-none focus-visible:ring-4 focus-visible:ring-brand/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

export const btnPrimary = `${btnBase} bg-botao px-5 py-2.5`;
export const btnSecondary = `${btnBase} bg-fill px-5 py-2.5 text-ink hover:bg-fill-strong`;
export const btnGhost = `${btnBase} px-4 py-2.5 font-medium text-ink-2 hover:bg-fill hover:text-ink`;
export const btnDanger = `${btnBase} bg-danger px-5 py-2.5 text-on-danger hover:bg-danger/90`;
// Pílula pequena para ação dentro de uma linha de lista (Pagar, Receber, Copiar): não disputa
// com o btnPrimary da tela. Some a cor: `${btnSmall} bg-fill text-ink hover:bg-fill-strong` (neutra)
// ou `${btnSmall} bg-botao` (destaque, no máximo uma por linha).
export const btnSmall =
  "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition outline-none focus-visible:ring-4 focus-visible:ring-brand/40 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";
export const btnSmallNeutro = `${btnSmall} bg-fill text-ink hover:bg-fill-strong`;
export const btnIcon =
  "inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition hover:bg-fill hover:text-ink disabled:opacity-50";
export const btnIconDanger =
  "inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition hover:bg-danger-tint hover:text-danger disabled:opacity-50";

// "‹ Anterior" na cor da marca (o PageHeader usa; telas com cabeçalho próprio, como o produto, usam solto)
export function LinkVoltar({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-1 mb-1 inline-flex max-w-full items-center gap-0.5 text-[15px] font-medium text-brand-text hover:opacity-80"
    >
      <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function PageHeader({
  title,
  description,
  action,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6">
      {back && <LinkVoltar href={back.href} label={back.label} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
          {description && <p className="mt-1 text-[15px] text-ink-muted">{description}</p>}
        </div>
        {action && <div className="flex min-w-0 max-w-full flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function Card({
  title,
  description,
  action,
  rodape,
  children,
  className = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  // explicação curta fora do cartão, embaixo (como o rodapé do Grupo); no lugar de frase sob o título
  rodape?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const cartao = (
    <section className={`hairline rounded-3xl bg-surface p-5 sm:p-6 ${rodape ? "" : className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[17px] font-semibold tracking-tight text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
  if (!rodape) return cartao;
  return (
    <div className={className}>
      {cartao}
      <p className="mt-1.5 px-4 text-[13px] leading-snug text-ink-muted">{rodape}</p>
    </div>
  );
}

const TONS = {
  neutral: "text-ink",
  positive: "text-positive",
  negative: "text-danger",
  warning: "text-warning",
} as const;

export type Tom = keyof typeof TONS;

export function StatCard({
  label,
  value,
  tone = "neutral",
  hint,
  href,
  className = "",
}: {
  label: string;
  value: ReactNode;
  tone?: Tom;
  hint?: ReactNode;
  href?: string;
  className?: string;
}) {
  const conteudo = (
    <>
      <p className="text-[13px] font-medium text-ink-muted">{label}</p>
      <p className={`mt-1 truncate text-[22px] font-bold tracking-tight tabular-nums ${TONS[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-muted">{hint}</p>}
    </>
  );
  const classe = `hairline block rounded-3xl bg-surface p-4 sm:p-5 ${className}`;
  return href ? (
    <Link href={href} className={`${classe} transition hover:bg-surface/70 active:scale-[0.99]`}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

// Números da tela numa faixa só (quatro): o primeiro é o principal e fica maior. No celular o
// primeiro ocupa a linha e os outros dividem duas colunas; a partir de sm, tudo numa fileira
// com divisórias. Use no lugar de uma grade de StatCard quando os números são de um mesmo período.
export function FaixaNumeros({
  itens,
  className = "",
}: {
  itens: { label: string; value: ReactNode; tone?: Tom; hint?: ReactNode }[];
  className?: string;
}) {
  // dois números do mesmo peso (ex.: Entrou e Saiu): sempre lado a lado
  if (itens.length === 2) {
    return (
      <div className={`hairline grid grid-cols-2 divide-x divide-line rounded-3xl bg-surface ${className}`}>
        {itens.map((i) => (
          <div key={i.label} className="min-w-0 px-3.5 py-3 sm:px-4 sm:py-4">
            <p className="text-[13px] font-medium text-ink-muted">{i.label}</p>
            <p className={`mt-0.5 truncate text-[20px] font-bold tracking-tight tabular-nums sm:text-[24px] xl:text-[20px] ${TONS[i.tone ?? "neutral"]}`}>{i.value}</p>
            {i.hint && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-muted">{i.hint}</p>}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={`hairline flex flex-wrap rounded-3xl bg-surface sm:grid sm:grid-cols-[1.3fr_1fr_1fr_1fr] ${className}`}>
      {itens.map((i, n) => (
        <div
          key={i.label}
          className={`min-w-0 sm:border-l sm:border-line sm:px-5 sm:py-4 sm:first:border-l-0 ${
            n === 0 ? "basis-full px-3.5 pb-3 pt-3" : `basis-1/3 px-2.5 border-t border-line py-3 sm:border-t-0 ${n > 1 ? "border-l" : ""}`
          }`}
        >
          <p className="text-[13px] font-medium text-ink-muted">{i.label}</p>
          <p
            className={`mt-0.5 truncate font-bold tracking-tight tabular-nums ${TONS[i.tone ?? "neutral"]} ${
              n === 0 ? "text-[30px]" : "text-[15px] min-[400px]:text-[17px] sm:text-[24px]"
            }`}
          >
            {i.value}
          </p>
          {i.hint && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-muted">{i.hint}</p>}
        </div>
      ))}
    </div>
  );
}

// Três números curtos do mesmo assunto, do mesmo tamanho, sempre numa fileira (também no celular).
export function TresNumeros({ itens }: { itens: { label: string; value: ReactNode; tone?: Tom; hint?: ReactNode }[] }) {
  return (
    <div className="hairline grid grid-cols-3 divide-x divide-line rounded-3xl bg-surface">
      {itens.map((i) => (
        <div key={i.label} className="min-w-0 px-3 py-3 sm:px-5 sm:py-4">
          <p className="truncate text-[13px] text-ink-muted">{i.label}</p>
          <p className={`mt-0.5 truncate text-[17px] font-bold tracking-tight tabular-nums sm:text-[22px] ${TONS[i.tone ?? "neutral"]}`}>{i.value}</p>
          {i.hint && <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-ink-muted sm:text-[13px]">{i.hint}</p>}
        </div>
      ))}
    </div>
  );
}

// gráfico fantasma dos relatórios: no lugar de uma tela em branco
function GraficoFantasma() {
  return (
    <svg viewBox="0 0 120 64" width={120} height={64} aria-hidden="true" className="mb-1 text-fill-strong">
      <rect x="6" y="38" width="14" height="22" rx="4" fill="currentColor" />
      <rect x="28" y="26" width="14" height="34" rx="4" fill="currentColor" />
      <rect x="50" y="42" width="14" height="18" rx="4" fill="currentColor" />
      <rect x="72" y="14" width="14" height="46" rx="4" fill="currentColor" />
      <rect x="94" y="30" width="14" height="30" rx="4" fill="currentColor" />
      <path d="M4 62h112" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Estado vazio de qualquer lista ou relatório: título, uma frase e o próximo passo.
// ilustracao="grafico" mostra o gráfico fantasma (relatórios); um ReactNode entra no lugar dele.
// As ações ocupam a largura toda no celular e ficam lado a lado no computador.
export function EmptyState({
  title,
  description,
  action,
  ilustracao,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  ilustracao?: "grafico" | ReactNode;
}) {
  return (
    <div className="hairline flex flex-col items-center gap-2 rounded-3xl bg-surface px-6 py-12 text-center">
      {ilustracao === "grafico" ? <GraficoFantasma /> : ilustracao}
      <p className="text-[17px] font-semibold tracking-tight text-ink">{title}</p>
      {description && <p className="max-w-sm text-[15px] text-ink-muted">{description}</p>}
      {action && <div className="mt-2 flex w-full max-w-xs flex-col gap-2 sm:w-auto sm:max-w-none sm:flex-row">{action}</div>}
    </div>
  );
}

const BADGES = {
  neutral: "bg-fill text-ink-2",
  positive: "bg-positive-tint text-positive",
  negative: "bg-danger-tint text-danger",
  warning: "bg-warning-tint text-warning",
  info: "bg-info-tint text-info",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGES[tone]}`}>
      {children}
    </span>
  );
}

// Valor da linha de formulário (LinhaCampo): à direita, sem caixa. Foco visível no teclado com sublinhado.
export const valorLinha =
  "w-full min-w-0 cursor-pointer bg-transparent text-right [text-align-last:right] text-[17px] text-ink-2 outline-none placeholder:text-ink-muted focus:text-ink focus-visible:underline decoration-brand underline-offset-4";

export function Field({
  label,
  hint,
  children,
  className = "",
  as = "label",
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  // "div" quando o bloco tem botões ou mais de um controle (rótulo não pode envolver botões)
  as?: "label" | "div";
}) {
  // <label> envolvendo o controle associa o rótulo sem precisar de ids
  const Tag = as;
  return (
    <Tag className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] leading-snug text-ink-muted">{hint}</span>}
    </Tag>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/30 bg-danger-tint px-4 py-3 text-sm text-danger">
      {children}
    </div>
  );
}

// Tabela que vira rolagem horizontal no celular em vez de estourar a página
export function Table({ children, compacta = false }: { children: ReactNode; compacta?: boolean }) {
  // compacta: a tabela esconde colunas secundárias no celular (hidden sm:table-cell)
  // e por isso não precisa de largura mínima
  return (
    <div className="hairline relative overflow-x-auto rounded-3xl bg-surface">
      <table className={`w-full text-sm ${compacta ? "" : "min-w-[560px]"}`}>{children}</table>
    </div>
  );
}

export const thClass = "px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-ink-muted";
export const theadClass = "border-b border-line";
export const tbodyClass = "divide-y divide-line";
export const tdClass = "px-4 py-3.5";

// Controle segmentado do iOS feito de links (filtros que mudam a URL). As opções dividem a
// largura, então nada rola de lado nem corta no celular.
export function Segmentos({
  itens,
  rotulo,
  className = "",
  substituir = true,
  colunasCelular,
}: {
  itens: { href: string; label: ReactNode; ativo: boolean }[];
  rotulo: string;
  className?: string;
  // filtros trocam a URL sem empilhar histórico; abas de seção empilham (o Voltar volta para a aba anterior)
  substituir?: boolean;
  // mais de 4 opções: no celular quebra em fileiras com esse número de colunas (ex.: 6 opções, 3 colunas)
  // e volta a uma fileira só a partir de sm. Sem ele, sempre uma fileira.
  colunasCelular?: number;
}) {
  const quebra = !!colunasCelular && colunasCelular < itens.length;
  const estilo = (quebra
    ? { "--cols": colunasCelular, "--cols-sm": itens.length }
    : { gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }) as CSSProperties;
  return (
    <nav
      aria-label={rotulo}
      className={`grid gap-0.5 bg-fill p-[3px] ${
        quebra
          ? "grid-cols-[repeat(var(--cols),minmax(0,1fr))] rounded-2xl sm:grid-cols-[repeat(var(--cols-sm),minmax(0,1fr))] sm:rounded-full"
          : "rounded-full"
      } ${className}`}
      style={estilo}
    >
      {itens.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          replace={substituir}
          aria-current={i.ativo ? "page" : undefined}
          className={`flex min-w-0 items-center justify-center gap-1 px-2 py-2 text-[13px] transition ${quebra ? "rounded-xl sm:rounded-full" : "rounded-full"} ${
            i.ativo ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink"
          }`}
        >
          <span className="truncate">{i.label}</span>
        </Link>
      ))}
    </nav>
  );
}
