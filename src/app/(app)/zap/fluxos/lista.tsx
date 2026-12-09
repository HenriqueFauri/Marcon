"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Grupo, Segmentado } from "@/components/ajustes";
import { ConfirmButton } from "@/components/confirm-button";
import { IconDuplicar, IconEllipsis, IconFluxo } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, PageHeader, btnGhost, btnIcon, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { LIMITE_FLUXOS, LIMITE_TITULO_FLUXO, estadoDoInterruptor, lerGrafo, normalizarTexto, resumoDoIniciar, validarGrafo } from "@/lib/fluxos";
import { AbasZap } from "../abas";
import { apagarFluxo, criarFluxo, duplicarFluxo, favoritarFluxo, ligarFluxo } from "./actions";
import { TEXTO_LIMITE } from "@/lib/zap-plano";
import { AvisoDeLimite, BarraDaLista, LinhaItem, Quadro, plural, useEditorNaUrl } from "../pecas";

export interface FluxoDaLista {
  id: string;
  titulo: string;
  ativo: boolean;
  favorito: boolean;
  grafo: unknown;
  execucoes7d: number;
}

// Liga e desliga na linha da lista (como os interruptores do Ajustes), salvando na hora
function ChaveDoFluxo({ fluxo, valido, guardado }: { fluxo: FluxoDaLista; valido: boolean; guardado: boolean }) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [ligado, setLigado] = useState(fluxo.ativo);
  const [de, setDe] = useState(fluxo.ativo);
  if (de !== fluxo.ativo) {
    setDe(fluxo.ativo);
    setLigado(fluxo.ativo);
  }
  return (
    <label className="flex shrink-0 cursor-pointer items-center px-1" title={guardado && !ligado ? "Assine o Marcon para ligar este fluxo" : !valido && !ligado ? "Arrume o fluxo para ligar" : undefined}>
      <span className="sr-only">{ligado ? `Desligar ${fluxo.titulo}` : `Ligar ${fluxo.titulo}`}</span>
      <input
        type="checkbox"
        role="switch"
        checked={ligado}
        disabled={isPending || (guardado && !ligado)}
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

// Mais ações de um fluxo da lista: Duplicar e, no fim, Apagar com confirmação (nunca lixeira na linha)
function AcoesDoFluxo({ fluxo, fechar, favorito, alternarFavorito }: { fluxo: FluxoDaLista; fechar: () => void; favorito: boolean; alternarFavorito: () => void }) {
  const router = useRouter();
  const dup = useAction();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => router.push(`/zap/fluxos/${fluxo.id}`)} className={`${btnPrimary} w-full`}>
          Abrir e editar
        </button>
        <button
          type="button"
          disabled={dup.isPending}
          onClick={() => dup.run(() => duplicarFluxo(fluxo.id), { onSuccess: () => { fechar(); router.refresh(); } })}
          className={`${btnSecondary} w-full`}
        >
          <RotuloAcao pendente={dup.isPending} ocupado="Duplicando...">
            <IconDuplicar width={17} height={17} />
            Duplicar
          </RotuloAcao>
        </button>
        <button
          type="button"
          onClick={() => {
            alternarFavorito();
            fechar();
          }}
          className={`${btnSecondary} w-full`}
        >
          {favorito ? "Tirar dos favoritos" : "Pôr nos favoritos"}
        </button>
        <button type="button" onClick={fechar} className={`${btnGhost} w-full`}>
          Cancelar
        </button>
      </div>
      <div className="px-1">
        <ConfirmButton
          title={`Apagar ${fluxo.titulo}?`}
          description="O fluxo sai do app e para de responder; o que estava rodando com ele é interrompido. O histórico fica."
          confirmLabel="Apagar"
          successMessage="Fluxo apagado."
          onConfirm={() => apagarFluxo(fluxo.id)}
          onDone={() => {
            fechar();
            router.refresh();
          }}
          className="text-[15px] text-danger hover:opacity-80"
          ariaLabel={`Apagar ${fluxo.titulo}`}
        >
          Apagar fluxo
        </ConfirmButton>
      </div>
    </div>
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

const DIA_BR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

function quando(iso: string, agora: number) {
  const data = new Date(iso);
  if (DIA_BR.format(data) === DIA_BR.format(new Date(agora))) {
    return `às ${data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}`;
  }
  return data.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

export function ListaFluxos({
  fluxos,
  criar,
  extensao,
  agora,
  guardados = [],
  limiteGratis = null,
}: {
  fluxos: FluxoDaLista[];
  criar: boolean;
  extensao: { ligado: boolean; atualizadoEm: string }[];
  agora: number;
  // fluxos fora do plano grátis (0088) e o limite do grátis (null fora do plano grátis)
  guardados?: string[];
  limiteGratis?: number | null;
}) {
  const router = useRouter();
  const fav = useAction();
  const [busca, setBusca] = useState("");
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [favLocal, setFavLocal] = useState<Record<string, boolean>>({});
  const novo = useEditorNaUrl<true>(criar ? true : null);
  const [acoesDe, setAcoesDe] = useState<FluxoDaLista | null>(null);
  const cheio = fluxos.length >= LIMITE_FLUXOS;
  const noLimiteGratis = limiteGratis !== null && fluxos.length >= limiteGratis;

  const favorito = (f: FluxoDaLista) => favLocal[f.id] ?? f.favorito;
  const temFavorito = fluxos.some((f) => favorito(f));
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
    <>
      <Modal open={novo.aberto !== null} onClose={novo.fechar} title="Novo fluxo" folha>
        {novo.aberto !== null && (noLimiteGratis ? <AvisoDeLimite texto={TEXTO_LIMITE.fluxos} /> : <NovoFluxo fechar={novo.fechar} />)}
      </Modal>
      <Modal open={acoesDe !== null} onClose={() => setAcoesDe(null)} title={acoesDe?.titulo ?? "Fluxo"} folha>
        {acoesDe && <AcoesDoFluxo fluxo={acoesDe} fechar={() => setAcoesDe(null)} favorito={favorito(acoesDe)} alternarFavorito={() => alternarFavorito(acoesDe)} />}
      </Modal>
    </>
  );

  // o interruptor geral fica na extensão; aqui só aparece. Sem informação recente, "Não sei".
  const estadoExt = estadoDoInterruptor(extensao, agora);
  const naExtensao = (
    <Grupo
      titulo="Na extensão"
      semPadding
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-[17px] text-ink">Fluxos ligados</span>
        <span className={`text-right text-[15px] ${estadoExt.tipo === "sim" ? "font-medium text-positive" : "text-ink-muted"}`}>
          {estadoExt.tipo === "sim"
            ? `Sim, ${quando(estadoExt.desde!, agora)}`
            : estadoExt.tipo === "nao"
              ? `Não, ${quando(estadoExt.desde!, agora)}`
              : estadoExt.desde
                ? `Sem notícia recente (último: ${estadoExt.ultimo ? "Sim" : "Não"}, ${quando(estadoExt.desde, agora)})`
                : "Sem notícia recente"}
        </span>
      </div>
    </Grupo>
  );

  if (fluxos.length === 0) {
    return (
      <div className="flex flex-col gap-7">
        {modal}
        <PageHeader title="WhatsApp" />
        <AbasZap />
        <EmptyState
          ilustracao={
            <Quadro tom="bg-brand text-on-brand">
              <IconFluxo width={22} height={22} />
            </Quadro>
          }
          title="Nenhum fluxo ainda"
          description="Responde sozinho quando a mensagem bate numa palavra."
          action={
            <button type="button" onClick={() => novo.abrir(true)} className={btnPrimary}>
              Criar fluxo
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-7">
      {modal}
      <PageHeader title="WhatsApp" action={adicionar} />
      <AbasZap />
      <div className="flex flex-col gap-3">
        <BarraDaLista busca={busca} onBusca={setBusca} placeholder="Buscar fluxo" />
        {(temFavorito || soFavoritos) && (
          <Segmentado
            rotulo="Mostrar"
            valor={soFavoritos ? "favoritos" : "todos"}
            opcoes={[
              { valor: "todos", label: "Todos" },
              { valor: "favoritos", label: "Favoritos" },
            ]}
            onMudar={(v) => setSoFavoritos(v === "favoritos")}
          />
        )}
      </div>
      {visiveis.length === 0 ? (
        <EmptyState title="Nada encontrado" description={soFavoritos ? (termo ? "Nenhum fluxo favorito com esse nome." : "Toque no coração de um fluxo para ele aparecer aqui.") : "Nenhum fluxo com esse nome."} />
      ) : (
        <Grupo
          titulo={plural(visiveis.length, "fluxo", "fluxos")}
          semPadding
          rodape={cheio ? `Limite de ${LIMITE_FLUXOS} fluxos. Apague um para criar outro.` : undefined}
        >
          {visiveis.map((f) => {
            const grafo = lerGrafo(f.grafo);
            const valido = validarGrafo(grafo).ok;
            const ini = grafo.nos.find((n) => n.tipo === "iniciar");
            const gatilho = ini && ini.tipo === "iniciar" ? resumoDoIniciar(ini.dados) : "Sem Iniciar";
            const guardado = guardados.includes(f.id);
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
                guardado={guardado}
                detalhe={
                  guardado ? (
                    "Assine o Marcon para ligar este fluxo."
                  ) : (
                    <>
                      <span className={f.ativo ? "font-medium text-positive" : valido ? "" : "font-medium text-warning"}>{estado}</span>
                      {` · ${gatilho}${rodou}`}
                    </>
                  )
                }
                onAbrir={() => router.push(`/zap/fluxos/${f.id}`)}
                fim={
                  <>
                    <button type="button" onClick={() => setAcoesDe(f)} aria-label={`Mais ações de ${f.titulo}`} title="Favorito, duplicar ou apagar" className={`${btnIcon} h-11 w-11 shrink-0`}>
                      <IconEllipsis width={20} height={20} />
                    </button>
                    <ChaveDoFluxo fluxo={f} valido={valido} guardado={guardado} />
                  </>
                }
              />
            );
          })}
        </Grupo>
      )}
      {naExtensao}
    </div>
  );
}
