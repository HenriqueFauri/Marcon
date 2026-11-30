"use client";

import "@xyflow/react/dist/style.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useUpdateNodeInternals,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import { Grupo, Interruptor } from "@/components/ajustes";
import { ConfirmButton } from "@/components/confirm-button";
import { IconChevronLeft, IconDuplicar, IconPlus } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { Badge, btnGhost, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import {
  LIMITE_NOS,
  LIMITE_TITULO_FLUXO,
  REINICIAR_MAX_H,
  ROTULO_ESTADO,
  ROTULO_NO,
  idNovo,
  novoNo,
  resumoDoNo,
  saidasDoNo,
  validarGrafo,
  type EstadoExecucao,
  type Grafo,
  type No,
  type TipoNo,
} from "@/lib/fluxos";
import { apagarFluxo, duplicarFluxo, ligarFluxo, salvarFluxo } from "../actions";
import { GRUPOS_DE_PASSOS, VISUAL_NO } from "../tipos";
import { FormularioDoPasso, type Catalogo } from "./formulario";

export interface ExecucaoDoFluxo {
  id: string;
  contato: string | null;
  estado: EstadoExecucao;
  motivo: string | null;
  passo: string | null;
  iniciadaEm: string;
  enviados: number;
}

type DadosDoNo = { no: No };
type NoDoCanvas = Node<DadosDoNo, "passo">;

// O que os nós do canvas precisam ler sem passar pelos dados de cada um
const Contexto = createContext<{ erros: Map<string, string[]>; nomes: Parameters<typeof resumoDoNo>[1] }>({ erros: new Map(), nomes: {} });

function paraCanvas(g: Grafo): { nodes: NoDoCanvas[]; edges: Edge[] } {
  return {
    nodes: g.nos.map((n) => ({ id: n.id, type: "passo", position: { x: n.x, y: n.y }, data: { no: n }, deletable: n.tipo !== "iniciar" })),
    edges: g.ligacoes.map((l) => ({ id: l.id, source: l.de, sourceHandle: l.saida, target: l.para })),
  };
}

function paraGrafo(nodes: NoDoCanvas[], edges: Edge[]): Grafo {
  return {
    versao: 1,
    nos: nodes.map((n) => ({ ...n.data.no, x: Math.round(n.position.x), y: Math.round(n.position.y) })),
    ligacoes: edges.map((e) => ({ id: e.id, de: e.source, saida: e.sourceHandle ?? "proximo", para: e.target })),
  };
}

// Cartão do passo no canvas: ícone, nome, resumo e as saídas (uma bolinha para ligar em cada)
function Passo({ id, data, selected }: NodeProps<NoDoCanvas>) {
  const { erros, nomes } = useContext(Contexto);
  const no = data.no;
  const saidas = saidasDoNo(no);
  const atualizar = useUpdateNodeInternals();
  const assinatura = saidas.map((s) => s.id).join("|");
  useEffect(() => atualizar(id), [assinatura, id, atualizar]);
  const comErro = (erros.get(id)?.length ?? 0) > 0;
  const v = VISUAL_NO[no.tipo];
  const uma = saidas.length === 1;
  return (
    <div
      className={`w-[220px] rounded-2xl bg-surface text-left shadow-[0_1px_3px_rgba(0,0,0,0.08)] ${
        selected ? "ring-2 ring-brand" : comErro ? "ring-2 ring-warning" : "ring-1 ring-line"
      }`}
    >
      {no.tipo !== "iniciar" && <Handle type="target" position={Position.Top} className="!h-3 !w-3 !border-2 !border-surface !bg-ink-muted" />}
      <div className="flex items-start gap-2.5 px-3 py-2.5">
        <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${v.tom}`}>
          {v.icone(17)}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold leading-tight text-ink">{ROTULO_NO[no.tipo]}</span>
          <span className="line-clamp-2 text-[13px] leading-snug text-ink-muted">{resumoDoNo(no, nomes)}</span>
        </span>
      </div>
      {uma ? (
        <Handle type="source" id={saidas[0].id} position={Position.Bottom} className="!h-3.5 !w-3.5 !border-2 !border-surface !bg-brand" />
      ) : (
        <div className="flex flex-col border-t border-line">
          {saidas.map((s) => (
            <div key={s.id} className="relative border-t border-line px-3 py-1.5 pr-6 text-right text-[12px] leading-tight text-ink-2 first:border-t-0">
              <span className="line-clamp-1">{s.rotulo}</span>
              <Handle type="source" id={s.id} position={Position.Right} className="!h-3.5 !w-3.5 !border-2 !border-surface !bg-brand" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TIPOS_DE_NO = { passo: Passo };

function hora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

const TOM_ESTADO: Record<EstadoExecucao, "positive" | "warning" | "negative" | "info" | "neutral"> = {
  rodando: "info",
  esperando: "info",
  aguardando: "info",
  pausada: "warning",
  concluida: "positive",
  interrompida: "warning",
  erro: "negative",
};

function Editor({
  fluxo,
  grafoInicial,
  catalogo,
  execucoes,
}: {
  fluxo: { id: string; titulo: string; ativo: boolean; reiniciarHoras: number };
  grafoInicial: Grafo;
  catalogo: Catalogo;
  execucoes: ExecucaoDoFluxo[];
}) {
  const router = useRouter();
  const salvar = useAction();
  const ligar = useAction();
  const duplicar = useAction();
  const inicio = useMemo(() => paraCanvas(grafoInicial), [grafoInicial]);
  const [nodes, setNodes] = useState<NoDoCanvas[]>(inicio.nodes);
  const [edges, setEdges] = useState<Edge[]>(inicio.edges);
  const [titulo, setTitulo] = useState(fluxo.titulo);
  const [horas, setHoras] = useState(String(fluxo.reiniciarHoras));
  const [ativo, setAtivo] = useState(fluxo.ativo);
  // o servidor manda (salvou e desligou, ou recusou ligar): a tela acompanha
  const [ativoDoServidor, setAtivoDoServidor] = useState(fluxo.ativo);
  if (ativoDoServidor !== fluxo.ativo) {
    setAtivoDoServidor(fluxo.ativo);
    setAtivo(fluxo.ativo);
  }
  const [mudou, setMudou] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();

  const grafo = useMemo(() => paraGrafo(nodes, edges), [nodes, edges]);
  const validacao = useMemo(() => validarGrafo(grafo), [grafo]);
  const erros = useMemo(() => {
    const m = new Map<string, string[]>();
    if (!validacao.ok) for (const e of validacao.erros) if (e.noId) m.set(e.noId, [...(m.get(e.noId) ?? []), e.mensagem]);
    return m;
  }, [validacao]);
  const nomes = useMemo(
    () => ({
      respostas: Object.fromEntries(catalogo.mensagens.map((m) => [m.id, m.titulo])),
      midias: Object.fromEntries(catalogo.midias.map((m) => [m.id, m.titulo])),
      produtos: Object.fromEntries(catalogo.produtos.map((p) => [p.id, p.nome])),
    }),
    [catalogo],
  );
  const contexto = useMemo(() => ({ erros, nomes }), [erros, nomes]);
  const noEscolhido = nodes.find((n) => n.id === escolhido)?.data.no ?? null;

  // aviso ao sair com mudança sem salvar
  useEffect(() => {
    if (!mudou) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [mudou]);

  // mudança de verdade (arrastar, apagar) marca o 'Salvar'; a medida do canvas ao abrir não
  const aoMudarNos = useCallback((changes: NodeChangeset<NoDoCanvas>) => setNodes((atual) => changes.applyTo(atual)), []);
  const aoMudarLigacoes = useCallback((changes: EdgeChangeset<Edge>) => setEdges((atual) => changes.applyTo(atual)), []);

  const ligarPassos = useCallback((c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return;
    setEdges((atual) => [
      // cada saída liga a um passo só: a ligação nova troca a antiga
      ...atual.filter((e) => !(e.source === c.source && (e.sourceHandle ?? "proximo") === (c.sourceHandle ?? "proximo"))),
      { id: idNovo("l"), source: c.source, sourceHandle: c.sourceHandle ?? "proximo", target: c.target },
    ]);
    setMudou(true);
  }, []);

  function mudarNo(no: No) {
    const validas = new Set(saidasDoNo(no).map((s) => s.id));
    setNodes((atual) => atual.map((n) => (n.id === no.id ? { ...n, data: { no } } : n)));
    // saída que sumiu (caminho tirado) leva a ligação junto
    setEdges((atual) => atual.filter((e) => e.source !== no.id || validas.has(e.sourceHandle ?? "proximo")));
    setMudou(true);
  }

  function apagarNo(id: string) {
    setNodes((atual) => atual.filter((n) => n.id !== id || n.data.no.tipo === "iniciar"));
    setEdges((atual) => atual.filter((e) => e.source !== id && e.target !== id));
    setEscolhido(null);
    setMudou(true);
  }

  function adicionar(tipo: TipoNo) {
    setAdicionando(false);
    if (nodes.length >= LIMITE_NOS) return;
    const r = caixa.current?.getBoundingClientRect();
    const centro = r ? screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 };
    const de = nodes.find((n) => n.id === escolhido);
    // Com um passo escolhido, o novo entra logo embaixo dele, já ligado: na primeira saída livre ou, se
    // todas estão ligadas, no meio da primeira ligação (o que vinha depois passa a vir depois do novo).
    // Os passos de baixo descem para abrir espaço.
    const posicao = de ? { x: de.position.x, y: de.position.y + 200 } : { x: centro.x - 110, y: centro.y - 40 };
    const no = novoNo(tipo, Math.round(posicao.x), Math.round(posicao.y));
    const saidaNova = saidasDoNo(no)[0].id;
    setNodes((atual) => [
      ...atual.map((n) => ({
        ...n,
        selected: false,
        position: de && n.position.y >= posicao.y - 40 && Math.abs(n.position.x - posicao.x) < 600 ? { x: n.position.x, y: n.position.y + 200 } : n.position,
      })),
      { id: no.id, type: "passo", position: posicao, data: { no }, selected: true },
    ]);
    if (de) {
      const saidas = saidasDoNo(de.data.no);
      const livre = saidas.find((s) => !edges.some((e) => e.source === de.id && (e.sourceHandle ?? "proximo") === s.id));
      if (livre) setEdges((atual) => [...atual, { id: idNovo("l"), source: de.id, sourceHandle: livre.id, target: no.id }]);
      else {
        const antiga = edges.find((e) => e.source === de.id && (e.sourceHandle ?? "proximo") === saidas[0].id);
        setEdges((atual) => [
          ...atual.filter((e) => e !== antiga),
          { id: idNovo("l"), source: de.id, sourceHandle: saidas[0].id, target: no.id },
          ...(antiga ? [{ id: idNovo("l"), source: no.id, sourceHandle: saidaNova, target: antiga.target }] : []),
        ]);
      }
    }
    setEscolhido(no.id);
    setMudou(true);
    // mostra o passo novo no canvas
    setTimeout(() => void fitView({ nodes: [{ id: no.id }], duration: 300, maxZoom: 1 }), 60);
  }

  // no celular o formulário fica embaixo do canvas: leva a tela até ele
  function mostrarPainel() {
    if (window.innerWidth >= 1024) return;
    setTimeout(() => document.getElementById("painel-do-passo")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function escolher(id: string) {
    setEscolhido(id);
    setNodes((atual) => atual.map((n) => ({ ...n, selected: n.id === id })));
    if (nodes.some((x) => x.id === id)) void fitView({ nodes: [{ id }], duration: 300, maxZoom: 1.1 });
    mostrarPainel();
  }

  function gravar(depois?: () => void, seFalhar?: () => void) {
    salvar.run(() => salvarFluxo(fluxo.id, { titulo, grafo, reiniciarHoras: Number(horas) }), {
      onSuccess: () => {
        setMudou(false);
        router.refresh();
        depois?.();
      },
      onError: () => seFalhar?.(),
    });
  }

  function mudarLigado(v: boolean) {
    setAtivo(v);
    const fazer = () =>
      ligar.run(() => ligarFluxo(fluxo.id, v), {
        onSuccess: () => router.refresh(),
        onError: () => setAtivo(!v),
      });
    // ligado confere o que está salvo: salva antes
    // salvar falhou: o interruptor volta (nunca fica "Ligado" sem ter ligado)
    if (v && mudou) gravar(fazer, () => setAtivo(!v));
    else fazer();
  }

  const ligacoesComSeta = useMemo(
    () => edges.map((e) => ({ ...e, type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 } })),
    [edges],
  );

  return (
    <Contexto.Provider value={contexto}>
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-1">
          <Link href="/zap/fluxos" className="-ml-1 inline-flex items-center gap-0.5 self-start text-[15px] font-medium text-brand-text">
            <IconChevronLeft width={18} height={18} />
            Fluxos
          </Link>
          <h1 className="truncate text-[28px] font-bold leading-tight tracking-tight text-ink">{titulo || "Fluxo"}</h1>
        </div>

        <Grupo titulo="Fluxo">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink-2">Nome</span>
            <input
              value={titulo}
              maxLength={LIMITE_TITULO_FLUXO}
              onChange={(e) => {
                setTitulo(e.target.value);
                setMudou(true);
              }}
              className={inputClass}
            />
          </label>
          <Interruptor
            key={String(ativo)}
            name="ativo"
            padrao={ativo}
            titulo="Ligado"
            ajuda={ativo ? "Responde sozinho com os Fluxos ligados no painel da extensão." : validacao.ok ? "Desligado: não responde." : "Arrume os avisos abaixo para ligar."}
            desabilitado={ligar.isPending || (!ativo && !validacao.ok)}
            onMudar={mudarLigado}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink-2">Não recomeçar para o mesmo contato antes de (horas)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={REINICIAR_MAX_H}
              value={horas}
              onChange={(e) => {
                setHoras(e.target.value);
                setMudou(true);
              }}
              className={inputClass}
            />
          </label>
        </Grupo>

        {!validacao.ok && (
          <Grupo titulo={ativo ? "Avisos" : "Para ligar, falta"} semPadding>
            {validacao.erros.slice(0, 8).map((e, i) => (
              <button
                key={i}
                type="button"
                disabled={!e.noId}
                onClick={() => e.noId && escolher(e.noId)}
                className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left text-[15px] text-ink first:border-t-0 enabled:hover:bg-fill/60"
              >
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-warning" />
                <span className="min-w-0 flex-1">{e.mensagem}</span>
                {e.noId && <span className="text-lg text-ink-faint">›</span>}
              </button>
            ))}
          </Grupo>
        )}

        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 px-4">
              <h2 className="text-[13px] uppercase text-ink-muted">{nodes.length === 1 ? "1 passo" : `${nodes.length} passos`}</h2>
              <button type="button" onClick={() => setAdicionando(true)} disabled={nodes.length >= LIMITE_NOS} className={`${btnSecondary} !px-4 !py-2`}>
                <IconPlus width={17} height={17} />
                Adicionar passo
              </button>
            </div>
            <div ref={caixa} className="editor-fluxo hairline h-[60dvh] min-h-[380px] overflow-hidden rounded-3xl bg-canvas lg:h-[640px]">
              <ReactFlow<NoDoCanvas, Edge>
                nodes={nodes}
                edges={ligacoesComSeta}
                nodeTypes={TIPOS_DE_NO}
                onNodesChange={aoMudarNos}
                onEdgesChange={aoMudarLigacoes}
                onConnect={ligarPassos}
                onNodeClick={(_, n) => {
                  setEscolhido(n.id);
                  mostrarPainel();
                }}
                onPaneClick={() => setEscolhido(null)}
                onNodeDragStop={() => setMudou(true)}
                onNodesDelete={() => {
                  setEscolhido(null);
                  setMudou(true);
                }}
                onEdgesDelete={() => setMudou(true)}
                isValidConnection={(c) => c.source !== c.target && nodes.find((n) => n.id === c.target)?.data.no.tipo !== "iniciar"}
                deleteKeyCode={["Backspace", "Delete"]}
                fitView
                fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
                minZoom={0.25}
                maxZoom={1.5}
                proOptions={{ hideAttribution: true }}
              >
                <Background gap={20} size={1.2} />
                <Controls showInteractive={false} position="bottom-right" />
              </ReactFlow>
            </div>
            <p className="px-4 text-[13px] leading-snug text-ink-muted">
              Para ligar, arraste da bolinha de baixo de um passo até a bolinha de cima de outro (no celular, toque numa e depois na outra). Ou escolha um passo e toque em Adicionar passo: o novo já entra ligado embaixo dele. Toque num passo para editar.
            </p>
          </section>

          <section id="painel-do-passo" className="flex scroll-mt-4 flex-col gap-2">
            <h2 className="px-4 text-[13px] uppercase text-ink-muted">{noEscolhido ? ROTULO_NO[noEscolhido.tipo] : "Passo"}</h2>
            <div className="hairline rounded-3xl bg-surface p-4 sm:p-5">
              {noEscolhido ? (
                <div className="flex flex-col gap-5">
                  {(erros.get(noEscolhido.id) ?? []).map((m, i) => (
                    <p key={i} className="rounded-2xl bg-warning-tint px-3 py-2 text-[13px] text-warning">
                      {m}
                    </p>
                  ))}
                  <FormularioDoPasso key={noEscolhido.id} no={noEscolhido} catalogo={catalogo} onMudar={mudarNo} />
                  {noEscolhido.tipo !== "iniciar" && (
                    <button type="button" onClick={() => apagarNo(noEscolhido.id)} className="self-start text-[15px] text-danger hover:opacity-80">
                      Apagar passo
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[15px] text-ink-muted">Toque num passo do fluxo para editar. Comece pelo Iniciar: as palavras que fazem o fluxo começar.</p>
              )}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => gravar()} disabled={salvar.isPending || !mudou} className={`${btnPrimary} w-full sm:w-auto`}>
            <RotuloAcao pendente={salvar.isPending} ocupado="Salvando...">
              {mudou ? "Salvar" : "Salvo"}
            </RotuloAcao>
          </button>
          <button
            type="button"
            disabled={duplicar.isPending}
            onClick={() => {
              let id: string | undefined;
              duplicar.run(
                async () => {
                  const r = await duplicarFluxo(fluxo.id);
                  if (r.ok) id = r.id;
                  return r;
                },
                { onSuccess: () => id && router.push(`/zap/fluxos/${id}`) },
              );
            }}
            className={`${btnSecondary} w-full sm:w-auto`}
          >
            <RotuloAcao pendente={duplicar.isPending} ocupado="Duplicando...">
              <IconDuplicar width={17} height={17} />
              Duplicar
            </RotuloAcao>
          </button>
          <Link href="/zap/fluxos" className={`${btnGhost} w-full sm:w-auto`}>
            Voltar
          </Link>
        </div>

        <Grupo titulo="Últimas execuções" semPadding rodape="Cada vez que o fluxo começou numa conversa. Parar e retomar ficam no painel da extensão.">
          {execucoes.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-muted">Nada ainda.</p>
          ) : (
            execucoes.map((x) => (
              <div key={x.id} className="flex items-start justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[17px] text-ink">{x.contato || "Conversa"}</span>
                  <span className="text-[13px] leading-snug text-ink-muted">
                    {hora(x.iniciadaEm)} · {x.enviados === 1 ? "1 mensagem" : `${x.enviados} mensagens`}
                    {x.estado !== "concluida" && x.motivo ? ` · ${x.motivo}` : x.passo && x.estado !== "concluida" ? ` · ${x.passo}` : ""}
                  </span>
                </span>
                <Badge tone={TOM_ESTADO[x.estado]}>{ROTULO_ESTADO[x.estado]}</Badge>
              </div>
            ))
          )}
        </Grupo>

        <div className="px-1">
          <ConfirmButton
            title={`Apagar ${fluxo.titulo}?`}
            description="O fluxo sai do app e para de responder. O histórico das execuções fica."
            confirmLabel="Apagar"
            successMessage="Fluxo apagado."
            onConfirm={() => apagarFluxo(fluxo.id)}
            onDone={() => router.push("/zap/fluxos")}
            className="text-[15px] text-danger hover:opacity-80"
            ariaLabel="Apagar fluxo"
          >
            Apagar fluxo
          </ConfirmButton>
        </div>
      </div>

      <Modal open={adicionando} onClose={() => setAdicionando(false)} title="Adicionar passo" folha>
        <div className="flex flex-col gap-5">
          {GRUPOS_DE_PASSOS.map((g) => (
            <section key={g.titulo}>
              <h3 className="mb-1.5 px-1 text-[13px] uppercase text-ink-muted">{g.titulo}</h3>
              <div className="hairline overflow-hidden rounded-2xl">
                {g.tipos.map(({ tipo, ajuda }) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => adicionar(tipo)}
                    className="flex w-full items-center gap-3 border-t border-line px-3 py-2.5 text-left first:border-t-0 hover:bg-fill/60"
                  >
                    <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${VISUAL_NO[tipo].tom}`}>
                      {VISUAL_NO[tipo].icone(17)}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[15px] font-medium text-ink">{ROTULO_NO[tipo]}</span>
                      <span className="text-[13px] text-ink-muted">{ajuda}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {escolhido && <p className="px-1 text-[13px] text-ink-muted">O passo novo entra embaixo do escolhido, já ligado nele.</p>}
        </div>
      </Modal>
    </Contexto.Provider>
  );
}

export function EditorFluxo(props: {
  fluxo: { id: string; titulo: string; ativo: boolean; reiniciarHoras: number };
  grafoInicial: Grafo;
  mensagens: Catalogo["mensagens"];
  midias: Catalogo["midias"];
  produtos: Catalogo["produtos"];
  execucoes: ExecucaoDoFluxo[];
}) {
  const catalogo = useMemo(() => ({ mensagens: props.mensagens, midias: props.midias, produtos: props.produtos }), [props.mensagens, props.midias, props.produtos]);
  return (
    <ReactFlowProvider>
      <Editor fluxo={props.fluxo} grafoInicial={props.grafoInicial} catalogo={catalogo} execucoes={props.execucoes} />
    </ReactFlowProvider>
  );
}
