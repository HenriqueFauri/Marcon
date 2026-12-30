"use client";

import { useState, useTransition } from "react";
import type { ProdutoAnuncio } from "@/types/domain";
import type { DadosAnuncio } from "@/lib/anuncio";
import { limparCondicao, type VersaoNoMuse } from "@/lib/muse";
import { MAX_FOTOS_POR_ITEM } from "@/lib/imagem";
import { useAction } from "@/components/use-action";
import { useToast } from "@/components/toaster";
import { FotoProduto } from "@/components/foto-produto";
import { Modal } from "@/components/modal";
import { btnDanger, btnGhost } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { RotuloAcao } from "@/components/rotulo-acao";
import { AnunciosEditor } from "./anuncios-editor";
import { useFatos } from "./escrever";
import { FotosSection, type FotoComUrl } from "./fotos-section";
import { criarVersaoAnuncio, excluirVersaoAnuncio } from "../../anuncio-actions";

export const nomeDaVersao = (a: Pick<ProdutoAnuncio, "rotulo"> | null, indice: number) => a?.rotulo?.trim() || `Anúncio #${indice + 1}`;

// As versões de anúncio do produto: uma por conta ou por jeito de vender. Cada versão tem nome
// (padrão "Anúncio #n", editável), texto próprio e a escolha das fotos do produto, na ordem.
export function AnunciosVersoes({
  produtoId,
  anuncios,
  fotos,
  fotosPorVersao,
  limite,
  maxFotos = MAX_FOTOS_POR_ITEM,
  dados,
  iaDisponivel,
  iaRestante,
  muse,
  versaoInicial,
}: {
  produtoId: string;
  anuncios: ProdutoAnuncio[]; // do mais antigo ao mais novo
  fotos: FotoComUrl[];
  fotosPorVersao: Record<string, string[]>;
  limite: number | null; // null = sem limite
  maxFotos?: number;
  dados: DadosAnuncio;
  iaDisponivel: boolean;
  iaRestante: number | null; // escritas com IA que sobram no mês; null = sem limite
  muse: { versoes: VersaoNoMuse[]; conectado: boolean } | null; // null = não deu para ler: a tela segue sem ele
  versaoInicial: string | null; // versão pedida no link
}) {
  const toast = useToast();
  const [fatos, setFatos] = useFatos(produtoId);
  const [escolhida, setEscolhida] = useState<string | null>(versaoInicial ?? anuncios[0]?.id ?? null);
  const [organizando, setOrganizando] = useState(false);
  const [criando, startCriar] = useTransition();
  const indice = Math.max(
    anuncios.findIndex((a) => a.id === escolhida),
    0,
  );
  const atual = anuncios[indice] ?? null;
  const cheio = limite !== null && anuncios.length >= limite;

  // O primeiro anúncio nasce quando a pessoa escreve. O editor em branco vira o editor dele com a mesma
  // chave, senão a tela seria remontada no meio da digitação e o cursor (e o texto) se perderia.
  const [vazio, setVazio] = useState(anuncios.length === 0);
  const [nascido, setNascido] = useState<string | null>(null);
  if (vazio && anuncios.length > 0) {
    setVazio(false);
    setNascido(anuncios[0].id);
  } else if (!vazio && anuncios.length === 0) {
    setVazio(true);
    setNascido(null);
  }
  const chave = (a: ProdutoAnuncio | null) => (a === null || a.id === nascido ? "primeiro" : a.id);

  function nova() {
    startCriar(async () => {
      try {
        const r = await criarVersaoAnuncio(produtoId);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        if (r.id) setEscolhida(r.id);
      } catch {
        toast.error("Não foi possível criar a versão. Tente de novo.");
      }
    });
  }

  function museDa(a: ProdutoAnuncio | null) {
    const versao = muse?.versoes.find((v) => v.anuncioId === a?.id);
    return muse && versao ? { versao, conectado: muse.conectado } : null;
  }

  // sem condição própria, a versão começa com a que já se sabe do produto: a contada aqui ou a de outra versão
  const condicaoDoProduto = limparCondicao(fatos.estado) ?? limparCondicao(anuncios.find((a) => a.condicao)?.condicao);

  // a capa da versão: a primeira foto escolhida ou a primeira do produto
  const capaDa = (a: ProdutoAnuncio) => fotos.find((f) => f.id === fotosPorVersao[a.id]?.[0])?.url ?? fotos[0]?.url ?? null;

  return (
    <div className="flex flex-col gap-4 pb-32 lg:pb-0">
      {anuncios.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Versões do anúncio" className="contents">
            {anuncios.map((a, i) => {
              const ativa = a.id === atual?.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  onClick={() => setEscolhida(a.id)}
                  className={`flex min-w-0 max-w-full items-center gap-2 rounded-2xl bg-surface py-1.5 pl-1.5 pr-3.5 text-[15px] transition sm:max-w-[15rem] ${
                    ativa ? "font-semibold text-ink ring-2 ring-inset ring-brand" : "hairline text-ink-2 hover:text-ink"
                  }`}
                >
                  <span className="h-[34px] w-[34px] shrink-0 overflow-hidden rounded-[10px]">
                    <FotoProduto url={capaDa(a)} tamanho="cheia" />
                  </span>
                  <span className="truncate">{nomeDaVersao(a, i)}</span>
                </button>
              );
            })}
          </div>
          {cheio ? (
            <span className="px-1 text-[13px] text-ink-muted">
              {limite === 1 ? "Seu plano tem 1 versão por produto" : `${anuncios.length} de ${limite} versões`}
            </span>
          ) : (
            <button
              type="button"
              onClick={nova}
              disabled={criando}
              className="flex h-[46px] items-center gap-1.5 rounded-2xl px-3.5 text-[15px] font-medium text-ink-muted ring-1 ring-inset ring-line transition hover:bg-fill hover:text-ink disabled:opacity-50"
            >
              <IconPlus width={16} height={16} />
              <RotuloAcao pendente={criando} ocupado="Criando...">
                Nova versão
              </RotuloAcao>
            </button>
          )}
        </div>
      )}

      {/* todas as versões ficam montadas e só a escolhida aparece: trocar de aba não perde o que foi digitado */}
      {(anuncios.length ? anuncios : [null]).map((a, i) => (
        <div key={chave(a)} hidden={a !== atual}>
          <AnunciosEditor
            produtoId={produtoId}
            anuncio={a}
            padrao={nomeDaVersao(null, i)}
            dados={dados}
            fotos={fotos}
            escolhidasNoBanco={a ? (fotosPorVersao[a.id] ?? []) : []}
            maxFotos={maxFotos}
            iaDisponivel={iaDisponivel}
            iaRestante={iaRestante}
            fatos={fatos}
            setFatos={setFatos}
            condicaoDoProduto={condicaoDoProduto}
            muse={museDa(a)}
            aoOrganizar={() => setOrganizando(true)}
          />
        </div>
      ))}

      {atual && anuncios.length > 1 && <ApagarVersao produtoId={produtoId} anuncio={atual} nome={nomeDaVersao(atual, indice)} aoApagar={() => setEscolhida(null)} />}

      <Modal open={organizando} onClose={() => setOrganizando(false)} title="Fotos do produto" size="lg" folha>
        <div className="flex flex-col gap-6">
          <FotosSection produtoId={produtoId} nomeProduto={dados.nome} fotos={fotos} variacoes={dados.variacoes} maxFotos={maxFotos} />
        </div>
      </Modal>
    </div>
  );
}

function ApagarVersao({ produtoId, anuncio, nome, aoApagar }: { produtoId: string; anuncio: ProdutoAnuncio; nome: string; aoApagar: () => void }) {
  const { isPending, run } = useAction();
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex justify-center">
      <button type="button" onClick={() => setAberto(true)} className="rounded-full px-4 py-2 text-[15px] font-medium text-danger transition hover:bg-danger-tint">
        Apagar esta versão
      </button>
      <Modal open={aberto} onClose={() => setAberto(false)} title={`Apagar ${nome}?`} size="sm">
        <p className="mb-4 text-[15px] text-ink-2">O título, a descrição e a escolha de fotos desta versão somem. As fotos do produto ficam.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setAberto(false)} className={btnGhost}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              run(() => excluirVersaoAnuncio({ id: anuncio.id, produtoId }), {
                onSuccess: () => {
                  setAberto(false);
                  aoApagar();
                },
              })
            }
            className={btnDanger}
          >
            <RotuloAcao pendente={isPending} ocupado="Apagando...">
              Apagar
            </RotuloAcao>
          </button>
        </div>
      </Modal>
    </div>
  );
}
