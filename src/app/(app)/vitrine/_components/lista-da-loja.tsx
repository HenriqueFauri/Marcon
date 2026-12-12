"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { FotoProduto } from "@/components/foto-produto";
import { BotaoMenu, MenuPopover } from "@/components/menu-popover";
import { SeloEstoque } from "@/components/selo-estoque";
import { useToast } from "@/components/toaster";
import { EmptyState, btnPrimary, inputClass } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import type { ProdutoComEstoque } from "@/types/domain";
import { SoInterruptor } from "../campos";
import { definirNaVitrine } from "../actions";

export interface ProdutoDaLoja {
  id: string;
  nome: string;
  preco: number;
  naVitrine: boolean;
  destaque: boolean;
  foto: string | null;
  semFoto: boolean;
  vistas: number;
  estoque: Pick<ProdutoComEstoque, "estoque_total" | "alerta_estoque_baixo" | "unidade_medida">;
}

export type Mostrar = "loja" | "fora" | "todos" | "zerados" | "sem-foto";

const FILTROS: { valor: Mostrar; rotulo: string; vale: (p: ProdutoDaLoja) => boolean }[] = [
  { valor: "loja", rotulo: "Na loja", vale: (p) => p.naVitrine },
  { valor: "fora", rotulo: "Fora da loja", vale: (p) => !p.naVitrine },
  { valor: "todos", rotulo: "Todos", vale: () => true },
  { valor: "zerados", rotulo: "Zerados", vale: (p) => p.naVitrine && p.estoque.estoque_total <= 0 },
  { valor: "sem-foto", rotulo: "Sem foto", vale: (p) => p.naVitrine && p.semFoto },
];

const itemDoMenu = "flex w-full items-center justify-between gap-3";

// Produtos da loja na mesma tela: liga e desliga na linha. Muda na hora e grava em seguida;
// se o banco recusar, volta como estava.
export function ListaDaLoja({ produtos: iniciais, mostrar }: { produtos: ProdutoDaLoja[]; mostrar: Mostrar }) {
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [produtos, setProdutos] = useState(iniciais);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Mostrar>(mostrar);
  const atual = FILTROS.find((f) => f.valor === filtro) ?? FILTROS[0];

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtos.filter((p) => atual.vale(p) && (!termo || p.nome.toLowerCase().includes(termo)));
  }, [produtos, busca, atual]);

  function aplicar(ids: string[], naVitrine: boolean) {
    const antes = produtos;
    setProdutos((lista) => lista.map((p) => (ids.includes(p.id) ? { ...p, naVitrine } : p)));
    startTransition(async () => {
      try {
        const r = await definirNaVitrine(ids, naVitrine);
        if (!r.ok) throw new Error(r.error);
      } catch (e) {
        setProdutos(antes);
        toast.error(e instanceof Error && e.message ? e.message : "Não consegui salvar. Tente de novo.");
      }
    });
  }

  function emMassa(valor: boolean) {
    const ids = visiveis.filter((p) => p.naVitrine !== valor).map((p) => p.id);
    if (ids.length === 0) return;
    aplicar(ids, valor);
    toast.success(`${ids.length} ${ids.length === 1 ? "produto" : "produtos"} ${valor ? "na loja" : "fora da loja"}.`, {
      desfazer: () => aplicar(ids, !valor),
    });
  }

  if (produtos.length === 0) {
    return (
      <EmptyState
        title="Nenhum produto ativo"
        description="Cadastre seus produtos e escolha aqui quais aparecem na loja."
        action={
          <Link href="/produtos/novo" className={btnPrimary}>
            Cadastrar produto
          </Link>
        }
      />
    );
  }

  const naLoja = produtos.filter((p) => p.naVitrine).length;

  return (
    <div id="produtos" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar produto na loja"
          aria-label="Buscar produto na loja"
          className={`${inputClass} min-w-0 flex-1`}
        />
        <MenuPopover rotulo={atual.rotulo} titulo="Mostrar" alinhar="direita" className="shrink-0">
          {FILTROS.map((f) => (
            <BotaoMenu key={f.valor} onClick={() => setFiltro(f.valor)}>
              <span className={itemDoMenu}>
                <span className={f.valor === filtro ? "font-semibold" : undefined}>{f.rotulo}</span>
                <span className="tabular-nums text-ink-muted">{produtos.filter(f.vale).length}</span>
              </span>
            </BotaoMenu>
          ))}
          {visiveis.some((p) => !p.naVitrine) && <BotaoMenu onClick={() => emMassa(true)}>Colocar estes na loja</BotaoMenu>}
          {visiveis.some((p) => p.naVitrine) && <BotaoMenu onClick={() => emMassa(false)}>Tirar estes da loja</BotaoMenu>}
        </MenuPopover>
      </div>

      {visiveis.length === 0 ? (
        <EmptyState
          title="Nenhum produto nesta lista"
          description={
            busca.trim() ? `Nada corresponde a “${busca.trim()}”.` : naLoja === 0 ? "Sua loja está sem produtos. Escolha Todos e ligue os que quiser vender." : "Troque o filtro para ver os outros produtos."
          }
        />
      ) : (
        <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface">
          {visiveis.map((p) => (
            <li key={p.id} className="relative flex items-center gap-3 px-3.5 py-3 transition hover:bg-fill/40 sm:gap-4 sm:px-4">
              <FotoProduto url={p.foto} tamanho="grande" />
              <div className="min-w-0 flex-1">
                {/* o link cobre a linha; o interruptor fica por cima dele */}
                <Link
                  href={`/vitrine/produtos/${p.id}`}
                  className="line-clamp-2 text-[16px] font-medium leading-snug text-ink after:absolute after:inset-0 sm:line-clamp-1 sm:text-[17px]"
                >
                  {p.nome}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted">
                  <SeloEstoque produto={p.estoque} />
                  {p.destaque && <span className="text-warning">★ Destaque</span>}
                  <span className="tabular-nums sm:hidden">{formatBRL(p.preco)}</span>
                </div>
              </div>
              <div className="hidden w-16 shrink-0 text-center tabular-nums sm:block">
                <p className="text-[17px] text-ink">{p.vistas}</p>
                <p className="text-[12px] text-ink-muted">{p.vistas === 1 ? "vista" : "vistas"}</p>
              </div>
              <p className="hidden w-28 shrink-0 text-right text-[17px] font-semibold tabular-nums tracking-tight text-ink sm:block">{formatBRL(p.preco)}</p>
              <div className="relative z-10">
                {/* a key muda com o valor: o switch acompanha a ação em massa e a volta quando o banco recusa */}
                <SoInterruptor
                  key={`${p.id}-${p.naVitrine}`}
                  name={`na_vitrine_${p.id}`}
                  ligado={p.naVitrine}
                  rotulo={`Mostrar ${p.nome} na loja`}
                  onMudar={(novo) => {
                    aplicar([p.id], novo);
                    if (!novo) toast.success(`${p.nome} saiu da loja.`, { desfazer: () => aplicar([p.id], true) });
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
