"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import Link from "next/link";
import { Grupo } from "@/components/ajustes";
import { IconDuplicar, IconHeart, IconSearch } from "@/components/icons";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { Badge, btnGhost, btnIcon, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { marcarFavorito } from "./actions";

// Peças das listas da área WhatsApp: busca com o botão Adicionar, linha com coração, favorito na
// hora (com volta se o banco recusar) e o rodapé do editor (Salvar, Duplicar, Cancelar e Apagar).

export function BarraDaLista({
  busca,
  onBusca,
  placeholder,
  acao,
}: {
  busca: string;
  onBusca: (v: string) => void;
  placeholder: string;
  acao?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" width={16} height={16} />
        <input type="search" value={busca} onChange={(e) => onBusca(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${inputClass} pl-9`} />
      </div>
      {acao}
    </div>
  );
}

export function BotaoFavorito({ ligado, nome, onMudar, desligado }: { ligado: boolean; nome: string; onMudar: () => void; desligado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onMudar}
      disabled={desligado}
      aria-pressed={ligado}
      aria-label={ligado ? `Tirar ${nome} dos favoritos` : `Pôr ${nome} nos favoritos`}
      title={ligado ? "Favorito" : "Pôr nos favoritos"}
      className={`${btnIcon} shrink-0 ${ligado ? "text-brand-text hover:text-brand-text" : ""}`}
    >
      <IconHeart width={20} height={20} fill={ligado ? "currentColor" : "none"} />
    </button>
  );
}

// Favorito que muda na tela na hora e volta se o banco recusar. O que veio do servidor manda: quando a
// lista muda (salvou, recarregou), as mudanças locais saem.
export function useFavoritos(qual: "mensagem" | "midia", lista: { id: string; favorito?: boolean | null }[]) {
  const assinatura = lista.map((i) => `${i.id}:${i.favorito ? 1 : 0}`).join(",");
  const [local, setLocal] = useState<{ de: string; mapa: Map<string, boolean> }>({ de: assinatura, mapa: new Map() });
  const mapa = local.de === assinatura ? local.mapa : new Map<string, boolean>();
  if (local.de !== assinatura) setLocal({ de: assinatura, mapa });
  const { run } = useAction();
  const router = useRouter();
  const doServidor = new Map(lista.map((i) => [i.id, !!i.favorito]));
  const favorito = (id: string) => (mapa.has(id) ? !!mapa.get(id) : !!doServidor.get(id));
  function alternar(id: string) {
    const novo = !favorito(id);
    setLocal((l) => ({ de: l.de, mapa: new Map(l.mapa).set(id, novo) }));
    run(() => marcarFavorito(qual, id, novo), {
      onSuccess: () => router.refresh(),
      onError: () => setLocal((l) => ({ de: l.de, mapa: new Map(l.mapa).set(id, !novo) })),
    });
  }
  return { favorito, alternar };
}

// Linha de lista: miniatura ou ícone, nome, detalhe, coração e "›". O toque no nome abre o editor.
export function LinhaItem({
  icone,
  titulo,
  detalhe,
  favorito,
  onFavorito,
  onAbrir,
  fim,
  guardado = false,
}: {
  icone: ReactNode;
  titulo: string;
  detalhe?: ReactNode;
  favorito?: boolean;
  onFavorito?: () => void;
  onAbrir: () => void;
  fim?: ReactNode;
  // item fora do plano grátis (0088): selo Guardado, coração desligado. Abrir, editar e apagar seguem livres.
  guardado?: boolean;
}) {
  if (guardado) detalhe = "Fora do plano grátis";
  return (
    <div className="flex items-center gap-1 border-t border-line pr-2 first:border-t-0">
      <button type="button" onClick={onAbrir} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill">
        {icone}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[17px] text-ink">{titulo}</span>
          {detalhe && <span className="line-clamp-2 text-[13px] leading-snug text-ink-muted">{detalhe}</span>}
        </span>
      </button>
      {guardado && <Badge tone="neutral">Guardado</Badge>}
      {onFavorito && <BotaoFavorito ligado={guardado ? false : !!favorito} nome={titulo} onMudar={onFavorito} desligado={guardado} />}
      {fim}
    </div>
  );
}

// Aviso de limite do plano grátis (no lugar do editor): o texto do tipo e o caminho para os planos
export function AvisoDeLimite({ texto }: { texto: string }) {
  return (
    <Grupo>
      <p className="text-[15px] text-ink-2">{texto}</p>
      <Link href="/assinatura" className={`${btnSecondary} w-full`}>
        Ver planos
      </Link>
    </Grupo>
  );
}

// Quadrado colorido do tipo (como os ícones do Ajustes)
export function Quadro({ tom, children }: { tom: string; children: ReactNode }) {
  return (
    <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl ${tom}`}>
      {children}
    </span>
  );
}

// Abre o editor pelo endereço (?novo=1, ?editar=<id>, vindo da extensão ou de um link antigo) e limpa
// o endereço ao fechar, sem empilhar histórico.
export function useEditorNaUrl<T>(inicial: T | null) {
  const router = useRouter();
  const pathname = usePathname();
  const [aberto, setAberto] = useState<T | null>(inicial);
  function abrir(v: T) {
    setAberto(v);
  }
  function fechar() {
    setAberto(null);
    if (typeof window !== "undefined" && window.location.search) router.replace(pathname, { scroll: false });
  }
  return { aberto, abrir, fechar };
}

// Rodapé do editor: Salvar (principal), Duplicar (quando já existe), Cancelar e, no fim, Apagar com
// confirmação, como texto vermelho discreto.
export function RodapeDoEditor({
  salvando,
  onCancelar,
  duplicar,
  apagar,
}: {
  salvando: boolean;
  onCancelar?: () => void;
  duplicar?: { onDuplicar: () => void; pendente: boolean };
  apagar?: { titulo: string; descricao: string; rotulo: string; sucesso: string; onConfirmar: () => Promise<ActionResult>; onFeito: () => void };
}) {
  return (
    <div className="flex flex-col gap-5 pt-1">
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={salvando} className={`${btnPrimary} w-full sm:w-auto`}>
          <RotuloAcao pendente={salvando} ocupado="Salvando...">
            Salvar
          </RotuloAcao>
        </button>
        {duplicar && (
          <button type="button" onClick={duplicar.onDuplicar} disabled={duplicar.pendente} className={`${btnSecondary} w-full sm:w-auto`}>
            <RotuloAcao pendente={duplicar.pendente} ocupado="Duplicando...">
              <IconDuplicar width={17} height={17} />
              Duplicar
            </RotuloAcao>
          </button>
        )}
        {onCancelar && (
          <button type="button" onClick={onCancelar} className={`${btnGhost} w-full sm:w-auto`}>
            Cancelar
          </button>
        )}
      </div>
      {apagar && (
        <div className="px-1">
          <ConfirmButton
            title={apagar.titulo}
            description={apagar.descricao}
            confirmLabel="Apagar"
            successMessage={apagar.sucesso}
            onConfirm={apagar.onConfirmar}
            onDone={apagar.onFeito}
            className="text-[15px] text-danger hover:opacity-80"
            ariaLabel={apagar.rotulo}
          >
            {apagar.rotulo}
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}

export function plural(n: number, um: string, varios: string) {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

export function SetaOrdem({ para }: { para: "cima" | "baixo" }) {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={para === "cima" ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

// subir e descer (Organizar), como nas listas de antes
export function Setas({ nome, i, total, desligado, mover }: { nome: string; i: number; total: number; desligado: boolean; mover: (i: number, d: -1 | 1) => void }) {
  return (
    <div className="flex shrink-0 flex-col sm:flex-row">
      <button type="button" onClick={() => mover(i, -1)} disabled={i === 0 || desligado} aria-label={`Subir ${nome}`} className={`${btnIcon} disabled:invisible`}>
        <SetaOrdem para="cima" />
      </button>
      <button type="button" onClick={() => mover(i, 1)} disabled={i === total - 1 || desligado} aria-label={`Descer ${nome}`} className={`${btnIcon} disabled:invisible`}>
        <SetaOrdem para="baixo" />
      </button>
    </div>
  );
}
