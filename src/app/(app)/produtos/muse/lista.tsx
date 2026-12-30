"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { CONDICOES_MUSE, type VersaoNoMuse } from "@/lib/muse";
import { useAction } from "@/components/use-action";
import { btnSmallNeutro } from "@/components/ui";
import { Grupo } from "@/components/ajustes";
import { FotoProduto } from "@/components/foto-produto";
import { linkPendente } from "@/components/seta-link";
import { desmarcarDoMuse, marcarParaMuse } from "../muse-actions";

export interface LinhaDoMuse {
  versao: VersaoNoMuse;
  foto: string | null;
}

// Quem foi ao Muse e voltou já vê o que mudou, sem puxar a tela.
export function RelerAoVoltar() {
  const router = useRouter();
  useEffect(() => {
    const voltou = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [router]);
  return null;
}

// acao: última linha do grupo (adicionar mais anúncios)
export function ListaDoMuse({ titulo, linhas, acao }: { titulo: string; linhas: LinhaDoMuse[]; acao?: ReactNode }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [tirando, setTirando] = useState<string | null>(null);
  if (linhas.length === 0) return null;

  // as ações atualizam a tela do produto; esta relê a si mesma
  const reler = () => router.refresh();

  function tirar({ anuncioId, produtoId, condicao, problemas }: VersaoNoMuse) {
    setTirando(anuncioId);
    run(() => desmarcarDoMuse({ anuncioId, produtoId }), {
      onSuccess: reler,
      onError: reler,
      // com algo faltando ele não voltaria para a fila
      desfazer: () => (condicao && problemas.length === 0 ? () => run(() => marcarParaMuse({ anuncioId, produtoId, condicao }), { onSuccess: reler }) : undefined),
    });
  }

  return (
    <Grupo titulo={titulo} semPadding>
      <ul className="divide-y divide-line">
        {linhas.map(({ versao: v, foto }) => (
          <li key={v.anuncioId} className={`relative flex items-center gap-3 px-4 py-3 transition hover:bg-fill/40 ${linkPendente}`}>
            <FotoProduto url={foto} />
            <div className="min-w-0 flex-1">
              <Link href={`/produtos/${v.produtoId}?aba=anuncio&versao=${v.anuncioId}`} className="line-clamp-2 text-[16px] font-medium leading-snug text-ink after:absolute after:inset-0 sm:text-[17px]">
                {v.titulo ?? v.produtoNome}
              </Link>
              <p className="mt-0.5 text-[13px] text-ink-muted">
                {[v.rotulo, formatBRL(v.preco), CONDICOES_MUSE.find((c) => c.id === v.condicao)?.curto].filter(Boolean).join(" · ")}
              </p>
              {v.status === "pendente" && v.problemas.length > 0 ? (
                <p className="mt-0.5 text-[13px] text-warning">{v.problemas.join(" ")}</p>
              ) : (
                v.status === "pendente" && v.entregueEm && <p className="mt-0.5 text-[13px] text-ink-muted">O Muse já pegou</p>
              )}
            </div>
            <div className="relative shrink-0">
              {v.status === "pendente" ? (
                <button type="button" disabled={isPending && tirando === v.anuncioId} onClick={() => tirar(v)} aria-label={`Tirar da fila: ${v.titulo ?? v.produtoNome}`} className={btnSmallNeutro}>
                  Tirar
                </button>
              ) : (
                v.link && (
                  <a href={v.link} target="_blank" rel="noopener noreferrer" aria-label={`Ver no Marketplace: ${v.titulo ?? v.produtoNome}`} className={btnSmallNeutro}>
                    Ver
                  </a>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
      {acao}
    </Grupo>
  );
}
