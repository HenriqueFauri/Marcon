"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mensagemDeErro } from "@/lib/action";
import { formatBRL } from "@/lib/format";
import { CONDICOES_MUSE, type CondicaoMuse } from "@/lib/muse";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { ErrorMessage, btnGhost, btnPrimary } from "@/components/ui";
import { ItemEscolha, ListaEscolha } from "@/components/ajustes";
import { CampoBusca } from "@/components/search-input";
import { FotoProduto } from "@/components/foto-produto";
import { RotuloAcao } from "@/components/rotulo-acao";
import { linkPendente, SetaLink, Spinner } from "@/components/seta-link";
import { adicionarAoMuse, anunciosParaEscolher, tirarDoMuse, type AnuncioParaEscolher } from "./escolher-actions";

type Pronto = AnuncioParaEscolher & { anuncioId: string };

const nome = (a: AnuncioParaEscolher) => a.titulo ?? a.produtoNome;
const curto = (c: CondicaoMuse | null) => CONDICOES_MUSE.find((x) => x.id === c)?.curto;
// o que não vai marcado de saída: publicar sem estoque ou o mesmo produto duas vezes dá problema
const conferir = (a: AnuncioParaEscolher) => a.zerado || a.jaPublicado || a.repetido;
const comBusca = 8; // a partir daqui a lista passa de uma tela

const paraCompletar = (a: AnuncioParaEscolher) =>
  `/produtos/${a.produtoId}?aba=anuncio${a.anuncioId ? `&versao=${a.anuncioId}` : ""}${a.falta.join() === "a condição" ? `#condicao-${a.anuncioId}` : ""}`;
const listar = new Intl.ListFormat("pt-BR", { type: "conjunction" });

// Botão que abre, na própria tela do Muse, a lista de anúncios fora da fila. Os prontos já vêm marcados:
// a pessoa só tira o que não quer. Anúncio incompleto não entra: aparece embaixo, com o que falta.
export function EscolherAnuncios({ className, children }: { className: string; children: ReactNode }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<AnuncioParaEscolher[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");

  // marcar: deixa os prontos marcados. Depois de uma falha não: vale o que a pessoa escolheu.
  async function carregar(marcar: boolean) {
    setErro(null);
    setLista(null);
    try {
      const r = await anunciosParaEscolher();
      if (!r.ok) return setErro(r.error);
      if (marcar) setMarcados(new Set(r.anuncios.flatMap((a) => (a.anuncioId && a.falta.length === 0 && !conferir(a) ? [a.anuncioId] : []))));
      setLista(r.anuncios);
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  function abrir() {
    setMarcados(new Set());
    setBusca("");
    setAberto(true);
    void carregar(true);
  }

  const termo = busca.trim().toLowerCase();
  const passa = (a: AnuncioParaEscolher) => !termo || [a.titulo, a.produtoNome, a.rotulo].some((t) => t?.toLowerCase().includes(termo));
  const prontos = (lista ?? []).filter((a): a is Pronto => !!a.anuncioId && a.falta.length === 0);
  const incompletos = (lista ?? []).filter((a) => a.falta.length > 0);
  const escolhidos = prontos.filter((a) => marcados.has(a.anuncioId));
  const prontosNaTela = prontos.filter((a) => passa(a) && !conferir(a));
  const conferirNaTela = prontos.filter((a) => passa(a) && conferir(a));
  const todosMarcados = prontosNaTela.every((a) => marcados.has(a.anuncioId));
  const incompletosNaTela = incompletos.filter(passa);

  function alternar(id: string) {
    setMarcados((m) => {
      const novo = new Set(m);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }

  function alternarTodos() {
    setMarcados((m) => {
      const novo = new Set(m);
      for (const a of prontosNaTela) if (todosMarcados) novo.delete(a.anuncioId); else novo.add(a.anuncioId);
      return novo;
    });
  }

  function adicionar() {
    const itens = escolhidos.map(({ anuncioId, produtoId }) => ({ anuncioId, produtoId }));
    run(() => adicionarAoMuse(itens), {
      onSuccess: () => {
        setAberto(false);
        router.refresh();
      },
      desfazer: () => () => run(() => tirarDoMuse(itens), { onSuccess: () => router.refresh(), onError: () => router.refresh() }),
      // parte pode ter entrado: relê a lista e a tela. Quem ficou de fora continua marcado.
      onError: () => {
        void carregar(false);
        router.refresh();
      },
    });
  }

  const linha = (a: AnuncioParaEscolher, detalhe: ReactNode) => (
    <>
      <FotoProduto url={a.foto} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-medium leading-snug text-ink">{nome(a)}</span>
        <span className="mt-0.5 block text-[13px] font-normal text-ink-muted">{detalhe}</span>
      </span>
    </>
  );

  const paraMarcar = (rotulo: string, itens: Pronto[]) => (
    <ListaEscolha rotulo={rotulo}>
      {itens.map((a) => (
        <ItemEscolha key={a.anuncioId} marcado={marcados.has(a.anuncioId)} disabled={isPending} onEscolher={() => alternar(a.anuncioId)}>
          {linha(
            a,
            [a.rotulo, formatBRL(a.preco), curto(a.condicao), a.zerado && "Zerado", a.jaPublicado && "Já publicado", a.repetido && "Produto repetido"].filter(Boolean).join(" · "),
          )}
        </ItemEscolha>
      ))}
    </ListaEscolha>
  );

  let conteudo: ReactNode;
  if (erro) {
    conteudo = (
      <div className="flex flex-col gap-3">
        <ErrorMessage>{erro}</ErrorMessage>
        <button type="button" onClick={() => void carregar(marcados.size === 0)} className={btnGhost}>
          Tentar de novo
        </button>
      </div>
    );
  } else if (!lista) {
    conteudo = (
      <p role="status" className="flex items-center justify-center gap-2 py-16 text-[15px] text-ink-muted">
        <Spinner /> Carregando...
      </p>
    );
  } else if (lista.length === 0) {
    conteudo = <p className="py-12 text-center text-[15px] text-ink-muted">Nada novo pra adicionar.</p>;
  } else {
    conteudo = (
      <div className="flex flex-col gap-5">
        {lista.length > comBusca && <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar anúncio" />}
        {prontos.length === 0 && !termo && <p className="text-[15px] text-ink-2">Nenhum anúncio completo ainda. Toque em um pra completar.</p>}
        {prontosNaTela.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3 px-3">
              <h3 className="text-[13px] uppercase text-ink-muted">Completos</h3>
              {prontosNaTela.length > 1 && (
                <button type="button" disabled={isPending} onClick={alternarTodos} className="-my-2 -mr-2 px-2 py-2 text-[15px] text-brand-text disabled:opacity-50">
                  {todosMarcados ? "Desmarcar todos" : "Marcar todos"}
                </button>
              )}
            </div>
            {paraMarcar("Completos", prontosNaTela)}
          </div>
        )}
        {conferirNaTela.length > 0 && (
          <div>
            <h3 className="mb-1.5 px-3 text-[13px] uppercase text-ink-muted">Confira antes</h3>
            {paraMarcar("Confira antes", conferirNaTela)}
          </div>
        )}
        {incompletosNaTela.length > 0 && (
          <div>
            <h3 className="mb-1.5 px-3 text-[13px] uppercase text-ink-muted">Falta completar</h3>
            <ListaEscolha rotulo="Falta completar">
              {incompletosNaTela.map((a) => (
                <Link
                  key={a.anuncioId ?? a.produtoId}
                  href={paraCompletar(a)}
                  className={`flex items-center gap-3 px-3 py-2.5 transition hover:bg-fill/60 active:bg-fill ${linkPendente}`}
                >
                  {linha(a, <span className="text-warning">{[a.rotulo, `Falta ${listar.format(a.falta)}`].filter(Boolean).join(" · ")}</span>)}
                  <SetaLink />
                </Link>
              ))}
            </ListaEscolha>
          </div>
        )}
        {prontosNaTela.length + conferirNaTela.length + incompletosNaTela.length === 0 && <p className="py-8 text-center text-[15px] text-ink-muted">Nada com esse nome.</p>}
        {escolhidos.length > 0 && (
          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-line bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" disabled={isPending} onClick={adicionar} className={`${btnPrimary} w-full`}>
              <RotuloAcao pendente={isPending} ocupado="Adicionando...">
                {escolhidos.length === 1 ? "Adicionar 1 anúncio" : `Adicionar ${escolhidos.length} anúncios`}
              </RotuloAcao>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <button type="button" onClick={abrir} className={className}>
        {children}
      </button>
      {/* o cartão centraliza o texto, a folha não */}
      <div className="contents text-left">
        <Modal
          open={aberto}
          onClose={() => setAberto(false)}
          title="Escolher anúncios"
          description="Só anúncio completo vai pro Muse: título, descrição, preço, foto e condição."
          folha
        >
          {conteudo}
        </Modal>
      </div>
    </>
  );
}
