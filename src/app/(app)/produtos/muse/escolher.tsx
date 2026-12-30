"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mensagemDeErro } from "@/lib/action";
import { formatBRL } from "@/lib/format";
import { limparPerguntas, PERGUNTAS_VAZIAS } from "@/lib/ia-perguntas";
import { CONDICOES_MUSE, type CondicaoMuse } from "@/lib/muse";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { ErrorMessage, btnGhost, btnPrimary } from "@/components/ui";
import { ItemEscolha, ListaEscolha } from "@/components/ajustes";
import { CampoBusca } from "@/components/search-input";
import { FotoProduto } from "@/components/foto-produto";
import { RotuloAcao } from "@/components/rotulo-acao";
import { linkPendente, SetaLink, Spinner } from "@/components/seta-link";
import { adicionarAoMuse, anunciosParaEscolher, type AnuncioParaEscolher } from "./escolher-actions";

type Pronto = AnuncioParaEscolher & { anuncioId: string };

const nome = (a: AnuncioParaEscolher) => a.titulo ?? a.produtoNome;
const curto = (c: CondicaoMuse | null) => CONDICOES_MUSE.find((x) => x.id === c)?.curto;
const comBusca = 8; // a partir daqui a lista passa de uma tela

// A condição que a pessoa já contou na aba Anúncio fica guardada neste aparelho (useFatos).
const chaveFatos = (produtoId: string) => `marcon-anuncio-fatos:${produtoId}`;
function lerFatos(produtoId: string) {
  try {
    return limparPerguntas({ ...PERGUNTAS_VAZIAS, ...JSON.parse(localStorage.getItem(chaveFatos(produtoId)) ?? "{}") });
  } catch {
    return PERGUNTAS_VAZIAS;
  }
}
function guardarCondicao(produtoId: string, estado: CondicaoMuse) {
  try {
    localStorage.setItem(chaveFatos(produtoId), JSON.stringify({ ...lerFatos(produtoId), estado }));
  } catch {}
}

function citar(nomes: string[]) {
  if (nomes.length === 1) return nomes[0];
  if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]}`;
  return `${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
}

// Botão que abre, na própria tela do Muse, a lista de anúncios fora da fila: tocar marca, um botão coloca todos.
// A condição só é perguntada para quem ainda não tem, uma vez para todos.
export function EscolherAnuncios({ className, children }: { className: string; children: ReactNode }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<AnuncioParaEscolher[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const [perguntando, setPerguntando] = useState(false);
  const [respondida, setRespondida] = useState<CondicaoMuse | null>(null);

  async function carregar() {
    setErro(null);
    setLista(null);
    try {
      const r = await anunciosParaEscolher();
      if (!r.ok) return setErro(r.error);
      setLista(
        r.anuncios.map((a) => ({
          ...a,
          condicao: CONDICOES_MUSE.find((c) => c.id === lerFatos(a.produtoId).estado)?.id ?? a.condicao,
        })),
      );
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  function abrir() {
    setMarcados(new Set());
    setBusca("");
    setPerguntando(false);
    setAberto(true);
    void carregar();
  }

  const termo = busca.trim().toLowerCase();
  const passa = (a: AnuncioParaEscolher) => !termo || [a.titulo, a.produtoNome, a.rotulo].some((t) => t?.toLowerCase().includes(termo));
  const prontos = (lista ?? []).filter((a): a is Pronto => !!a.anuncioId && a.falta.length === 0);
  const incompletos = (lista ?? []).filter((a) => a.falta.length > 0);
  const escolhidos = prontos.filter((a) => marcados.has(a.anuncioId));
  const semCondicao = escolhidos.filter((a) => !a.condicao);
  const prontosNaTela = prontos.filter(passa);
  const incompletosNaTela = incompletos.filter(passa);

  function alternar(id: string) {
    setMarcados((m) => {
      const novo = new Set(m);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }

  function adicionar(resposta?: CondicaoMuse) {
    const itens = escolhidos.flatMap(({ anuncioId, produtoId, condicao }) => {
      const c = condicao ?? resposta;
      return c ? [{ anuncioId, produtoId, condicao: c }] : [];
    });
    setRespondida(resposta ?? null);
    if (resposta) for (const a of semCondicao) guardarCondicao(a.produtoId, resposta);
    run(() => adicionarAoMuse(itens), {
      onSuccess: () => {
        setAberto(false);
        router.refresh();
      },
      // parte pode ter entrado: relê a lista e a tela
      onError: () => {
        setPerguntando(false);
        setMarcados(new Set());
        void carregar();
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

  let conteudo: ReactNode;
  if (erro) {
    conteudo = (
      <div className="flex flex-col gap-3">
        <ErrorMessage>{erro}</ErrorMessage>
        <button type="button" onClick={() => void carregar()} className={btnGhost}>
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
  } else if (perguntando) {
    conteudo = (
      <div className="flex flex-col gap-3">
        <ListaEscolha rotulo="Condição do produto">
          {CONDICOES_MUSE.map((c) => (
            <ItemEscolha key={c.id} disabled={isPending} onEscolher={() => adicionar(c.id)}>
              <span className="min-w-0 flex-1">{c.rotulo}</span>
              {isPending && respondida === c.id && (
                <span role="status" className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                  <Spinner /> Adicionando...
                </span>
              )}
            </ItemEscolha>
          ))}
        </ListaEscolha>
        <button type="button" disabled={isPending} onClick={() => setPerguntando(false)} className={btnGhost}>
          Voltar
        </button>
      </div>
    );
  } else if (lista.length === 0) {
    conteudo = <p className="py-12 text-center text-[15px] text-ink-muted">Nada novo pra adicionar.</p>;
  } else {
    conteudo = (
      <div className="flex flex-col gap-5">
        {lista.length > comBusca && <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar anúncio" />}
        {prontosNaTela.length > 0 && (
          <ListaEscolha rotulo="Anúncios prontos">
            {prontosNaTela.map((a) => (
              <ItemEscolha key={a.anuncioId} marcado={marcados.has(a.anuncioId)} disabled={isPending} onEscolher={() => alternar(a.anuncioId)}>
                {linha(a, [a.rotulo, formatBRL(a.preco), curto(a.condicao), a.zerado && "Zerado", a.jaPublicado && "Já publicado"].filter(Boolean).join(" · "))}
              </ItemEscolha>
            ))}
          </ListaEscolha>
        )}
        {incompletosNaTela.length > 0 && (
          <div>
            <h3 className="mb-1.5 px-3 text-[13px] uppercase text-ink-muted">Falta completar</h3>
            <ListaEscolha rotulo="Falta completar">
              {incompletosNaTela.map((a) => (
                <Link
                  key={a.anuncioId ?? a.produtoId}
                  href={`/produtos/${a.produtoId}?aba=anuncio${a.anuncioId ? `&versao=${a.anuncioId}` : ""}`}
                  className={`flex items-center gap-3 px-3 py-2.5 transition hover:bg-fill/60 active:bg-fill ${linkPendente}`}
                >
                  {linha(a, <span className="text-warning">{[a.rotulo, a.falta.join(" ")].filter(Boolean).join(" · ")}</span>)}
                  <SetaLink />
                </Link>
              ))}
            </ListaEscolha>
          </div>
        )}
        {prontosNaTela.length + incompletosNaTela.length === 0 && <p className="py-8 text-center text-[15px] text-ink-muted">Nada com esse nome.</p>}
        {escolhidos.length > 0 && (
          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-line bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" disabled={isPending} onClick={() => (semCondicao.length > 0 ? setPerguntando(true) : adicionar())} className={`${btnPrimary} w-full`}>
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
          title={perguntando ? "Qual a condição?" : "Escolher anúncios"}
          description={perguntando ? `Vale pra ${citar(semCondicao.map(nome))}.` : undefined}
          folha
        >
          {conteudo}
        </Modal>
      </div>
    </>
  );
}
