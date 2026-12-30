"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { IconCheck } from "./icons";
import { SetaLink, linkPendente } from "./seta-link";

// Peças no padrão do Início (Ajustes do iPhone): grupos com título pequeno em cima, linhas que
// navegam e interruptores. Vieram da vitrine (src/app/(app)/vitrine/campos.tsx, que reexporta daqui).

export function Grupo({
  titulo,
  rodape,
  children,
  semPadding = false,
  className = "",
  id,
}: {
  titulo?: ReactNode;
  rodape?: ReactNode;
  children: ReactNode;
  // semPadding: o conteúdo são linhas (LinhaLink, LinhaInfo) que já trazem o próprio px-4 py-3
  semPadding?: boolean;
  // classe da seção inteira (ex.: "lg:hidden" para um grupo só do celular)
  className?: string;
  // âncora da seção
  id?: string;
}) {
  return (
    <section id={id} className={className || undefined}>
      {titulo && <h2 className="mb-1.5 px-4 text-[13px] uppercase text-ink-muted">{titulo}</h2>}
      <div className={`hairline overflow-hidden rounded-3xl bg-surface ${semPadding ? "" : "flex flex-col gap-4 p-4 sm:p-5"}`}>
        {children}
      </div>
      {rodape && <p className="mt-1.5 px-4 text-[13px] leading-snug text-ink-muted">{rodape}</p>}
    </section>
  );
}

// interruptor do iOS; o checkbox de verdade continua no formulário (name/defaultChecked).
// Com onMudar ele salva na hora, sem formulário (ex.: notificações neste aparelho).
export function Interruptor({
  name,
  padrao,
  titulo,
  ajuda,
  icone,
  onMudar,
  desabilitado,
}: {
  name: string;
  padrao: boolean;
  titulo: string;
  ajuda?: ReactNode;
  // quadro de 30px antes do título, como o da LinhaLink
  icone?: ReactNode;
  onMudar?: (ligado: boolean) => void;
  desabilitado?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      {icone && <span className="-mr-1 shrink-0">{icone}</span>}
      <span className={icone ? "min-w-0 flex-1" : "min-w-0"}>
        <span className="block text-[17px] text-ink">{titulo}</span>
        {ajuda && <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{ajuda}</span>}
      </span>
      <input
        type="checkbox"
        name={name}
        defaultChecked={padrao}
        disabled={desabilitado}
        onChange={onMudar ? (e) => onMudar(e.currentTarget.checked) : undefined}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition-colors after:absolute after:left-[2px] after:top-[2px] after:h-[27px] after:w-[27px] after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgba(0,0,0,0.2)] after:transition-transform peer-checked:bg-positive peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-brand/30 peer-disabled:opacity-50"
      />
    </label>
  );
}

// linha que navega; com externo abre em outra aba (ex.: link do WhatsApp com a pergunta pronta)
export function LinhaLink({
  href,
  icone,
  tom,
  rotulo,
  detalhe,
  externo = false,
}: {
  href: string;
  icone?: ReactNode;
  tom?: string;
  rotulo: ReactNode;
  detalhe?: ReactNode;
  externo?: boolean;
}) {
  const classe =
    "flex items-center gap-3 border-t border-line px-4 py-3 text-[17px] text-ink transition first:border-t-0 hover:bg-fill/60 active:bg-fill";
  const classeInterna = `${classe} ${linkPendente}`;
  const conteudo = (
    <>
      {icone && <span className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg ${tom ?? ""}`}>{icone}</span>}
      <span className="min-w-0 flex-1 truncate">{rotulo}</span>
      {detalhe && <span className="max-w-[45%] truncate text-ink-muted">{detalhe}</span>}
      {externo ? (
        <span aria-hidden="true" className="text-lg text-ink-faint">
          ›
        </span>
      ) : (
        <SetaLink />
      )}
    </>
  );
  return externo ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={classe}>
      {conteudo}
    </a>
  ) : (
    <Link href={href} className={classeInterna}>
      {conteudo}
    </Link>
  );
}

// controle segmentado (como o Hoje / Semana / Mês do Início); grava num input escondido
export function Segmentado<T extends string>({
  name,
  valor,
  opcoes,
  onMudar,
  rotulo,
}: {
  name?: string;
  valor: T;
  opcoes: { valor: T; label: ReactNode }[];
  onMudar: (v: T) => void;
  rotulo: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      className="grid gap-0.5 rounded-full bg-fill p-[3px]"
      style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}
    >
      {name && <input type="hidden" name={name} value={valor} />}
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          onClick={() => onMudar(o.valor)}
          className={`truncate rounded-full px-2 py-2 text-[13px] transition ${
            valor === o.valor ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Opção que liga e desliga com um toque (ex.: contexto do anúncio). Várias quebram em linhas, nunca rolam de lado.
export function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`min-h-9 rounded-full px-3.5 text-[14px] transition active:scale-[0.97] ${
        ativo ? "bg-brand-tint font-semibold text-brand-text" : "text-ink-2 ring-1 ring-inset ring-line hover:bg-fill"
      }`}
    >
      {children}
    </button>
  );
}

// linha só de leitura (rótulo e valor), no mesmo ritmo das linhas que navegam
export function LinhaInfo({ rotulo, valor }: { rotulo: ReactNode; valor: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-3 text-[17px] first:border-t-0">
      <span className="min-w-0 flex-1 truncate text-ink">{rotulo}</span>
      <span className="max-w-[55%] truncate text-ink-muted">{valor}</span>
    </div>
  );
}

// Linha de formulário no estilo iOS: rótulo à esquerda, valor à direita (use com valorLinha, de ui.tsx).
export function LinhaCampo({ rotulo, children, extra }: { rotulo: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="border-t border-line first:border-t-0">
      <label className="flex items-center justify-between gap-4 py-3">
        <span className="shrink-0 text-[17px] text-ink">{rotulo}</span>
        <span className="min-w-0 flex-1">{children}</span>
      </label>
      {extra && <div className="pb-3">{extra}</div>}
    </div>
  );
}

// Lista para escolher um item (produto, passo, saída), dentro de cartão, folha ou Modal. Nunca cinza por dentro.
export function ListaEscolha({
  children,
  as = "div",
  rolagem = false,
  className = "",
  rotulo,
}: {
  children: ReactNode;
  as?: "div" | "ul";
  rolagem?: boolean;
  className?: string;
  rotulo?: string;
}) {
  const Tag = as;
  return (
    <Tag
      aria-label={rotulo}
      className={`hairline flex flex-col divide-y divide-line overflow-hidden rounded-2xl ${rolagem ? "max-h-[312px] overflow-y-auto" : ""} ${className}`.trim()}
    >
      {children}
    </Tag>
  );
}

// Com marcado (true ou false) o item liga e desliga, e o círculo à direita mostra: dá para escolher vários.
export function ItemEscolha({
  onEscolher,
  atual = false,
  marcado,
  children,
  disabled = false,
}: {
  onEscolher: () => void;
  atual?: boolean;
  marcado?: boolean;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-current={atual ? "true" : undefined}
      aria-pressed={marcado}
      // o toque no Safari não rouba o foco do campo: a lista não fecha antes do clique
      onMouseDown={(e) => e.preventDefault()}
      onClick={onEscolher}
      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[15px] text-ink transition enabled:hover:bg-fill/60 active:bg-fill disabled:opacity-50 ${atual ? "font-medium" : ""}`.trim()}
    >
      {children}
      {marcado !== undefined && (
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${marcado ? "bg-brand text-on-brand" : "border-2 border-fill-strong"}`}
        >
          {marcado && <IconCheck width={14} height={14} strokeWidth={3} />}
        </span>
      )}
    </button>
  );
}

// Escolha visual em grade (letra, formato do cartão, colunas, parcelas): o botão mostra como fica.
export function Opcao({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-[14px] text-ink transition active:scale-[0.98] ${
        ativo ? "border-brand bg-brand/10 font-semibold ring-1 ring-brand" : "border-line hover:bg-fill/60"
      }`}
    >
      {children}
    </button>
  );
}
