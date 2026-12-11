"use client";

import { useState, useTransition } from "react";
import type { ProdutoAnuncio } from "@/types/domain";
import type { DadosAnuncio } from "@/lib/anuncio";
import { useAction } from "@/components/use-action";
import { useToast } from "@/components/toaster";
import { Grupo } from "@/components/ajustes";
import { Modal } from "@/components/modal";
import { btnDanger, btnGhost, btnSmallNeutro } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { RotuloAcao } from "@/components/rotulo-acao";
import { AnunciosEditor } from "./anuncios-editor";
import type { FotoComUrl } from "./fotos-section";
import { criarVersaoAnuncio, definirFotosVersao, excluirVersaoAnuncio, renomearVersaoAnuncio } from "../../anuncio-actions";

export const nomeDaVersao = (a: Pick<ProdutoAnuncio, "rotulo">, indice: number) => a.rotulo?.trim() || `Anúncio #${indice + 1}`;

// As versões de anúncio do produto: uma por conta ou por jeito de vender. Cada versão tem nome
// (padrão "Anúncio #n", editável), texto próprio e a escolha das fotos do produto, na ordem.
export function AnunciosVersoes({
  produtoId,
  anuncios,
  fotos,
  fotosPorVersao,
  limite,
  dados,
  iaDisponivel,
}: {
  produtoId: string;
  anuncios: ProdutoAnuncio[]; // do mais antigo ao mais novo
  fotos: FotoComUrl[];
  fotosPorVersao: Record<string, string[]>;
  limite: number | null; // null = sem limite
  dados: DadosAnuncio;
  iaDisponivel: boolean;
}) {
  const toast = useToast();
  const [escolhida, setEscolhida] = useState<string | null>(anuncios[0]?.id ?? null);
  const [criando, startCriar] = useTransition();
  const indice = Math.max(
    anuncios.findIndex((a) => a.id === escolhida),
    0,
  );
  const atual = anuncios[indice] ?? null;
  const cheio = limite !== null && anuncios.length >= limite;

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

  return (
    <>
      {anuncios.length > 0 && (
        <div className="flex flex-col gap-2">
          <div role="tablist" aria-label="Versões do anúncio" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
            {anuncios.map((a, i) => (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={a.id === atual?.id}
                onClick={() => setEscolhida(a.id)}
                className={`max-w-[12rem] shrink-0 truncate rounded-full px-4 py-2 text-[15px] transition ${
                  a.id === atual?.id ? "bg-fill-strong font-semibold text-ink" : "bg-fill text-ink-2 hover:text-ink"
                }`}
              >
                {nomeDaVersao(a, i)}
              </button>
            ))}
            {!cheio && (
              <button type="button" onClick={nova} disabled={criando} className={`${btnSmallNeutro} shrink-0 !px-3 !py-2 !text-[15px]`}>
                <IconPlus width={14} height={14} />
                <RotuloAcao pendente={criando} ocupado="Criando...">
                  Nova versão
                </RotuloAcao>
              </button>
            )}
          </div>
          {limite !== null && cheio && (
            <p className="px-1 text-[13px] text-ink-muted">
              Seu plano tem {limite} {limite === 1 ? "versão" : "versões"} de anúncio por produto.
            </p>
          )}
        </div>
      )}

      {atual && (
        <>
          <NomeDaVersao key={`nome-${atual.id}`} produtoId={produtoId} anuncio={atual} padrao={nomeDaVersao({ rotulo: null }, indice)} />
          {fotos.some((f) => f.url) && (
            <FotosDaVersao key={`fotos-${atual.id}`} produtoId={produtoId} anuncioId={atual.id} fotos={fotos} inicial={fotosPorVersao[atual.id] ?? []} />
          )}
        </>
      )}

      {/* todas as versões ficam montadas e só a escolhida aparece: trocar de aba não perde o que foi digitado */}
      {anuncios.length === 0 ? (
        <AnunciosEditor key="novo" produtoId={produtoId} anuncio={null} dados={dados} iaDisponivel={iaDisponivel} />
      ) : (
        anuncios.map((a) => (
          <div key={a.id} hidden={a.id !== atual?.id} className="flex flex-col gap-7">
            <AnunciosEditor produtoId={produtoId} anuncio={a} dados={dados} iaDisponivel={iaDisponivel} />
          </div>
        ))
      )}

      {atual && anuncios.length > 1 && <ApagarVersao produtoId={produtoId} anuncio={atual} nome={nomeDaVersao(atual, indice)} aoApagar={() => setEscolhida(null)} />}
    </>
  );
}

function NomeDaVersao({ produtoId, anuncio, padrao }: { produtoId: string; anuncio: ProdutoAnuncio; padrao: string }) {
  const { run } = useAction();
  const [nome, setNome] = useState(anuncio.rotulo ?? "");
  function salvar() {
    if (nome.trim() === (anuncio.rotulo ?? "")) return;
    run(() => renomearVersaoAnuncio({ id: anuncio.id, produtoId, rotulo: nome }));
  }
  return (
    <Grupo titulo="Nome da versão" semPadding>
      <label className="flex items-center gap-3 px-4 py-3 text-[17px]">
        <span className="shrink-0 text-ink">Nome</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={salvar}
          maxLength={40}
          placeholder={padrao}
          className="min-w-0 flex-1 bg-transparent text-right text-[17px] text-ink outline-none placeholder:text-ink-faint"
        />
      </label>
    </Grupo>
  );
}

// Toque numa foto para usar na versão; o número mostra a ordem. Sem nenhuma escolhida, vale todas.
function FotosDaVersao({ produtoId, anuncioId, fotos, inicial }: { produtoId: string; anuncioId: string; fotos: FotoComUrl[]; inicial: string[] }) {
  const { isPending, run } = useAction();
  const existentes = new Set(fotos.map((f) => f.id));
  const [escolhidas, setEscolhidas] = useState<string[]>(inicial.filter((id) => existentes.has(id)));

  function alternar(id: string) {
    if (isPending) return;
    const novas = escolhidas.includes(id) ? escolhidas.filter((x) => x !== id) : [...escolhidas, id];
    setEscolhidas(novas);
    run(() => definirFotosVersao({ id: anuncioId, produtoId, fotoIds: novas }), { onError: () => setEscolhidas(escolhidas) });
  }

  return (
    <Grupo
      titulo="Fotos desta versão"
      rodape={escolhidas.length > 0 ? `${escolhidas.length} ${escolhidas.length === 1 ? "foto escolhida" : "fotos escolhidas"}` : undefined}
    >
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {fotos
          .filter((f) => f.url)
          .map((f) => {
            const posicao = escolhidas.indexOf(f.id);
            const marcada = posicao >= 0;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => alternar(f.id)}
                  disabled={isPending}
                  aria-pressed={marcada}
                  aria-label={marcada ? `Foto ${posicao + 1}, tocar para tirar` : "Usar esta foto"}
                  className={`relative block aspect-square w-full overflow-hidden rounded-xl bg-fill ${marcada ? "ring-2 ring-brand" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url!} alt="" loading="lazy" className={`absolute inset-0 h-full w-full object-cover ${marcada || escolhidas.length === 0 ? "" : "opacity-50"}`} />
                  {marcada && (
                    <span className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-on-brand">
                      {posicao + 1}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
      </ul>
    </Grupo>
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
