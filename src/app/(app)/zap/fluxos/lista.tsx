"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Grupo, Segmentado } from "@/components/ajustes";
import { IconFluxo } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, btnGhost, btnPrimary, inputClass } from "@/components/ui";
import { LIMITE_FLUXOS, LIMITE_TITULO_FLUXO, lerGrafo, normalizarTexto, resumoDoIniciar, validarGrafo } from "@/lib/fluxos";
import { criarFluxo, favoritarFluxo, ligarFluxo } from "./actions";
import { BarraDaLista, LinhaItem, Quadro, plural, useEditorNaUrl } from "../pecas";

export interface FluxoDaLista {
  id: string;
  titulo: string;
  ativo: boolean;
  favorito: boolean;
  grafo: unknown;
  execucoes7d: number;
}

// Liga e desliga na linha da lista (como os interruptores do Ajustes), salvando na hora
function ChaveDoFluxo({ fluxo, valido }: { fluxo: FluxoDaLista; valido: boolean }) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [ligado, setLigado] = useState(fluxo.ativo);
  const [de, setDe] = useState(fluxo.ativo);
  if (de !== fluxo.ativo) {
    setDe(fluxo.ativo);
    setLigado(fluxo.ativo);
  }
  return (
    <label className="flex shrink-0 cursor-pointer items-center px-1" title={!valido && !ligado ? "Arrume o fluxo para ligar" : undefined}>
      <span className="sr-only">{ligado ? `Desligar ${fluxo.titulo}` : `Ligar ${fluxo.titulo}`}</span>
      <input
        type="checkbox"
        role="switch"
        checked={ligado}
        disabled={isPending}
        onChange={(e) => {
          const novo = e.currentTarget.checked;
          setLigado(novo);
          run(() => ligarFluxo(fluxo.id, novo), { onSuccess: () => router.refresh(), onError: () => setLigado(!novo) });
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition-colors after:absolute after:left-[2px] after:top-[2px] after:h-[27px] after:w-[27px] after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgba(0,0,0,0.2)] after:transition-transform peer-checked:bg-positive peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-brand/30 peer-disabled:opacity-50"
      />
    </label>
  );
}

function NovoFluxo({ fechar }: { fechar: () => void }) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [titulo, setTitulo] = useState("");
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        let id: string | undefined;
        run(
          async () => {
            const r = await criarFluxo(titulo);
            if (r.ok) id = r.id;
            return r;
          },
          { onSuccess: () => id && router.push(`/zap/fluxos/${id}`) },
        );
      }}
    >
      <Field label="Nome do fluxo" hint="Ex.: Preço, Catálogo, Fora do horário">
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={LIMITE_TITULO_FLUXO} autoFocus required className={inputClass} />
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={isPending || !titulo.trim()} className={`${btnPrimary} w-full sm:w-auto`}>
          <RotuloAcao pendente={isPending} ocupado="Criando...">
            Criar e editar
          </RotuloAcao>
        </button>
        <button type="button" onClick={fechar} className={`${btnGhost} w-full sm:w-auto`}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function ListaFluxos({ fluxos, criar }: { fluxos: FluxoDaLista[]; criar: boolean }) {
  const router = useRouter();
  const fav = useAction();
  const [busca, setBusca] = useState("");
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [favLocal, setFavLocal] = useState<Record<string, boolean>>({});
  const novo = useEditorNaUrl<true>(criar ? true : null);
  const cheio = fluxos.length >= LIMITE_FLUXOS;

  const favorito = (f: FluxoDaLista) => favLocal[f.id] ?? f.favorito;
  const termo = normalizarTexto(busca);
  const visiveis = fluxos.filter((f) => (!soFavoritos || favorito(f)) && (!termo || normalizarTexto(f.titulo).includes(termo)));

  function alternarFavorito(f: FluxoDaLista) {
    const novoValor = !favorito(f);
    setFavLocal((m) => ({ ...m, [f.id]: novoValor }));
    fav.run(() => favoritarFluxo(f.id, novoValor), {
      onSuccess: () => router.refresh(),
      onError: () => setFavLocal((m) => ({ ...m, [f.id]: !novoValor })),
    });
  }

  const adicionar = (
    <button type="button" onClick={() => novo.abrir(true)} disabled={cheio} className={btnPrimary} title={cheio ? `Limite de ${LIMITE_FLUXOS} fluxos` : undefined}>
      Adicionar
    </button>
  );

  const modal = (
    <Modal open={novo.aberto !== null} onClose={novo.fechar} title="Novo fluxo" folha>
      {novo.aberto !== null && <NovoFluxo fechar={novo.fechar} />}
    </Modal>
  );

  if (fluxos.length === 0) {
    return (
      <>
        {modal}
        <EmptyState
          ilustracao={
            <Quadro tom="bg-brand text-on-brand">
              <IconFluxo width={22} height={22} />
            </Quadro>
          }
          title="Nenhum fluxo ainda"
          description="O fluxo responde sozinho quando a mensagem do cliente bate numa palavra, com esperas entre os passos. Roda com o WhatsApp Web aberto e a extensão do Marcon."
          action={
            <button type="button" onClick={() => novo.abrir(true)} className={btnPrimary}>
              Criar fluxo
            </button>
          }
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-7">
      {modal}
      <div className="flex flex-col gap-3">
        <BarraDaLista busca={busca} onBusca={setBusca} placeholder="Buscar fluxo" acao={adicionar} />
        <Segmentado
          rotulo="Mostrar"
          valor={soFavoritos ? "favoritos" : "todos"}
          opcoes={[
            { valor: "todos", label: "Todos" },
            { valor: "favoritos", label: "Favoritos" },
          ]}
          onMudar={(v) => setSoFavoritos(v === "favoritos")}
        />
      </div>
      {visiveis.length === 0 ? (
        <EmptyState title="Nada encontrado" description={soFavoritos ? (termo ? "Nenhum fluxo favorito com esse nome." : "Toque no coração de um fluxo para ele aparecer aqui.") : "Nenhum fluxo com esse nome."} />
      ) : (
        <Grupo
          titulo={plural(visiveis.length, "fluxo", "fluxos")}
          semPadding
          rodape={
            cheio
              ? `Limite de ${LIMITE_FLUXOS} fluxos. Apague um para criar outro.`
              : "Ligado aqui e com os Fluxos ligados no painel da extensão, o fluxo responde sozinho com o WhatsApp Web aberto. Se você escrever na conversa, ele pausa."
          }
        >
          {visiveis.map((f) => {
            const grafo = lerGrafo(f.grafo);
            const valido = validarGrafo(grafo).ok;
            const ini = grafo.nos.find((n) => n.tipo === "iniciar");
            const gatilho = ini && ini.tipo === "iniciar" ? resumoDoIniciar(ini.dados) : "Sem Iniciar";
            const estado = f.ativo ? "Ligado" : valido ? "Desligado" : "Para arrumar";
            const rodou = f.execucoes7d ? ` · ${plural(f.execucoes7d, "vez", "vezes")} em 7 dias` : "";
            return (
              <LinhaItem
                key={f.id}
                icone={
                  <Quadro tom={f.ativo ? "bg-brand text-on-brand" : "bg-fill-strong text-ink-2"}>
                    <IconFluxo width={20} height={20} />
                  </Quadro>
                }
                titulo={f.titulo}
                detalhe={
                  <>
                    <span className={f.ativo ? "font-medium text-positive" : valido ? "" : "font-medium text-warning"}>{estado}</span>
                    {` · ${gatilho}${rodou}`}
                  </>
                }
                favorito={favorito(f)}
                onFavorito={() => alternarFavorito(f)}
                onAbrir={() => router.push(`/zap/fluxos/${f.id}`)}
                fim={<ChaveDoFluxo fluxo={f} valido={valido} />}
              />
            );
          })}
        </Grupo>
      )}
    </div>
  );
}
