"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Grupo, Interruptor } from "@/components/ajustes";
import { ConfirmButton } from "@/components/confirm-button";
import { IconDuplicar, IconList, IconMensagem, IconPencil, IconPlus } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, PageHeader, btnGhost, btnPrimary, btnSecondary, btnSmallNeutro, inputClass } from "@/components/ui";
import { assinaturaDaOrdem, ordemVisivel, type OrdemLocal } from "@/lib/itens-whatsapp";
import { filtrarMidias, rotuloDaMidia, type TipoMidia } from "@/lib/midias";
import { VARIAVEIS, filtrarRespostas, preencherVariaveis, type DadosDaConta } from "@/lib/respostas";
import {
  LIMITE_PASSOS,
  LIMITE_SEQUENCIAS,
  LIMITE_TEXTO_PASSO,
  LIMITE_TITULO_SEQUENCIA,
  detalheDoPasso,
  passoVazio,
  textoDoPasso,
  tituloDoPasso,
  type PassoSequencia,
} from "@/lib/sequencias";
import {
  apagarPasso,
  apagarSequencia,
  duplicarSequencia,
  reordenarPassos,
  reordenarSequencias,
  salvarPassoComItem,
  salvarPassoComTexto,
  salvarSequencia,
} from "../actions";
import { Icone } from "../biblioteca";
import { BarraDaLista, BotaoFavorito, LinhaItem, Quadro, Setas, plural, useFavoritos } from "../pecas";

const BASE = "/zap/sequencias";

export interface SequenciaItem {
  id: string;
  titulo: string;
  ordem: number;
  favorito: boolean;
}
export interface MensagemResumo {
  id: string;
  titulo: string;
  texto: string;
}
export interface ArquivoResumo {
  id: string;
  tipo: TipoMidia;
  titulo: string;
  path: string;
  mime: string;
}

interface Props {
  sequencias: SequenciaItem[];
  passos: PassoSequencia[];
  mensagens: MensagemResumo[];
  arquivos: ArquivoResumo[];
  miniaturas: Record<string, string>;
  dados: DadosDaConta;
  selecionada: SequenciaItem | null;
  criar: boolean;
}

function IconeMensagem() {
  return (
    <Quadro tom="bg-tile-warning text-on-tile-warning">
      <IconMensagem width={20} height={20} />
    </Quadro>
  );
}

// ícone do passo: o do arquivo, o da mensagem, ou cinza quando ficou vazio
function IconeDoPasso({ passo, arquivos, miniaturas, vazio }: { passo: PassoSequencia; arquivos: ArquivoResumo[]; miniaturas: Record<string, string>; vazio: boolean }) {
  const arquivo = passo.midia_id ? arquivos.find((a) => a.id === passo.midia_id) : undefined;
  if (vazio) {
    return (
      <Quadro tom="bg-fill text-ink-muted">
        <IconList width={20} height={20} />
      </Quadro>
    );
  }
  if (arquivo && !passo.resposta_id && !passo.texto) return <Icone midia={arquivo} url={miniaturas[arquivo.path]} />;
  return <IconeMensagem />;
}

export function Sequencias(props: Props) {
  const { sequencias, passos, selecionada, criar } = props;
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState(criar);
  const [organizando, setOrganizando] = useState(false);
  const [ordemLocal, setOrdemLocal] = useState<OrdemLocal | null>(null);
  const ordemAcao = useAction();
  const fav = useFavoritos("sequencia", sequencias);

  const ordenadas = ordemVisivel(sequencias, ordemLocal);
  const termo = busca.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const visiveis =
    organizando || !termo ? ordenadas : ordenadas.filter((s) => s.titulo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(termo));
  const cheio = sequencias.length >= LIMITE_SEQUENCIAS;

  function mover(i: number, delta: -1 | 1) {
    const j = i + delta;
    if (j < 0 || j >= ordenadas.length) return;
    const ids = ordenadas.map((s) => s.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrdemLocal({ de: assinaturaDaOrdem(sequencias), ids });
    ordemAcao.run(() => reordenarSequencias(ids), { onSuccess: () => router.refresh(), onError: () => setOrdemLocal(null) });
  }

  const modalNova = (
    <Modal open={nova} onClose={() => setNova(false)} title="Nova sequência" size="md" folha>
      {nova && <EditorNome sequencia={null} fechar={() => setNova(false)} />}
    </Modal>
  );

  const adicionar = (rotulo: string, classe = btnPrimary) => (
    <button type="button" onClick={() => setNova(true)} disabled={cheio} className={classe} title={cheio ? `Limite de ${LIMITE_SEQUENCIAS} sequências` : undefined}>
      {rotulo}
    </button>
  );

  if (sequencias.length === 0) {
    return (
      <>
        <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title="Sequências" />
        {modalNova}
        <EmptyState
          ilustracao={
            <Quadro tom="bg-brand text-on-brand">
              <IconList width={22} height={22} />
            </Quadro>
          }
          title="Nenhuma sequência ainda"
          description="Junte mensagens, áudios, fotos e documentos na ordem do atendimento, como boas vindas, catálogo e Pix. Na extensão, cada clique põe o próximo passo na conversa."
          action={adicionar("Adicionar sequência")}
        />
      </>
    );
  }

  const lista = (
    <div className="flex flex-col gap-5">
      <BarraDaLista busca={busca} onBusca={setBusca} placeholder="Buscar sequência" />
      {visiveis.length === 0 ? (
        <EmptyState title="Nada encontrado" description="Nenhuma sequência com esse nome." />
      ) : (
        <Grupo
          titulo={organizando ? "Organizar" : plural(visiveis.length, "sequência", "sequências")}
          semPadding
          rodape={cheio ? `Limite de ${LIMITE_SEQUENCIAS} sequências. Apague uma para criar outra.` : undefined}
        >
          {visiveis.map((s, i) => {
            const n = passos.filter((p) => p.sequencia_id === s.id).length;
            const ativa = selecionada?.id === s.id;
            return (
              <div key={s.id} className={`flex items-center gap-1 border-t border-line pr-2 first:border-t-0 ${ativa ? "bg-brand-tint" : ""}`}>
                <Link
                  href={`${BASE}?id=${s.id}`}
                  scroll={false}
                  aria-current={ativa ? "page" : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-3 px-4 py-3 transition hover:bg-fill/60 active:bg-fill ${linkPendente}`}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={`truncate text-[17px] ${ativa ? "font-medium text-brand-text" : "text-ink"}`}>{s.titulo}</span>
                    <span className="text-[13px] text-ink-muted">{n === 0 ? "Sem passos" : plural(n, "passo", "passos")}</span>
                  </span>
                  {!organizando && <SetaLink className="text-lg text-ink-faint lg:hidden" />}
                </Link>
                {organizando ? (
                  <Setas nome={s.titulo} i={i} total={visiveis.length} desligado={ordemAcao.isPending} mover={mover} />
                ) : (
                  <BotaoFavorito ligado={fav.favorito(s.id)} nome={s.titulo} onMudar={() => fav.alternar(s.id)} />
                )}
              </div>
            );
          })}
        </Grupo>
      )}
      {sequencias.length > 1 && !busca && (
        <button type="button" onClick={() => setOrganizando((o) => !o)} className={`${btnGhost} self-start`}>
          {organizando ? "Pronto" : "Organizar"}
        </button>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        back={{ href: "/zap", label: "WhatsApp" }}
        title="Sequências"
        action={adicionar("Adicionar", selecionada ? btnSecondary : btnPrimary)}
      />
      <div className="lg:grid lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {modalNova}
        <div className={selecionada ? "hidden lg:block" : ""}>{lista}</div>
        <div className={selecionada ? "" : "hidden lg:block"}>
          {selecionada ? (
            <Detalhe
              key={`${selecionada.id}:${passos
                .filter((p) => p.sequencia_id === selecionada.id)
                .map((p) => `${p.id}:${p.ordem}:${p.texto ?? ""}:${p.resposta_id}:${p.midia_id}`)
                .join(",")}`}
              {...props}
              sequencia={selecionada}
              favorito={fav.favorito(selecionada.id)}
              alternarFavorito={() => fav.alternar(selecionada.id)}
            />
          ) : (
            <div className="hairline flex min-h-64 flex-col items-center justify-center gap-2 rounded-3xl bg-surface px-6 py-12 text-center">
              <p className="text-[17px] font-semibold tracking-tight text-ink">Escolha uma sequência</p>
              <p className="max-w-sm text-[15px] text-ink-muted">Os passos aparecem aqui, na ordem do atendimento.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------

function EditorNome({ sequencia, fechar }: { sequencia: SequenciaItem | null; fechar: () => void }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  function enviar(formData: FormData) {
    let id: string | undefined;
    run(
      async () => {
        const r = await salvarSequencia(formData);
        if (r.ok) id = r.id;
        return r;
      },
      {
        onSuccess: () => {
          fechar();
          if (!sequencia && id) router.push(`${BASE}?id=${id}`, { scroll: false });
          router.refresh();
        },
      },
    );
  }
  return (
    <form action={enviar} className="flex flex-col gap-6">
      {sequencia && <input type="hidden" name="id" value={sequencia.id} />}
      <Grupo rodape={sequencia ? undefined : "Depois de criar, você escolhe os passos."}>
        <Field label="Nome">
          <input
            name="titulo"
            required
            autoFocus
            maxLength={LIMITE_TITULO_SEQUENCIA}
            defaultValue={sequencia?.titulo ?? ""}
            placeholder="Ex: Primeiro contato, Fechar venda"
            className={inputClass}
          />
        </Field>
        <Interruptor name="favorito" padrao={!!sequencia?.favorito} titulo="Favorito" ajuda="Fica no topo da lista da extensão, com Só favoritos." />
      </Grupo>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={isPending} className={`${btnPrimary} w-full sm:w-auto`}>
          <RotuloAcao pendente={isPending} ocupado="Salvando...">
            {sequencia ? "Salvar" : "Criar"}
          </RotuloAcao>
        </button>
        <button type="button" onClick={fechar} className={`${btnGhost} w-full sm:w-auto`}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------------------------

function Detalhe({
  sequencia,
  passos: todos,
  mensagens,
  arquivos,
  miniaturas,
  dados,
  favorito,
  alternarFavorito,
}: Props & { sequencia: SequenciaItem; favorito: boolean; alternarFavorito: () => void }) {
  const router = useRouter();
  const ordemAcao = useAction();
  const duplicar = useAction();
  const daSequencia = todos.filter((p) => p.sequencia_id === sequencia.id).sort((a, b) => a.ordem - b.ordem);
  const [ordem, setOrdem] = useState(daSequencia);
  const [organizandoPassos, setOrganizandoPassos] = useState(false);
  const [editandoNome, setEditandoNome] = useState(false);
  // seletor de item: para um passo novo (null) ou para trocar o item de um passo
  const [escolhendo, setEscolhendo] = useState<{ passo: PassoSequencia | null; parte: Parte } | null>(null);
  const [aberto, setAberto] = useState<PassoSequencia | null>(null);

  const preencher = (t: string) => preencherVariaveis(t, dados);
  const vazios = ordem.filter((p) => passoVazio(p, mensagens, arquivos, preencher)).length;
  const cheio = ordem.length >= LIMITE_PASSOS;

  function mover(i: number, delta: -1 | 1) {
    const j = i + delta;
    if (j < 0 || j >= ordem.length) return;
    const nova = [...ordem];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    setOrdem(nova);
    ordemAcao.run(() => reordenarPassos(sequencia.id, nova.map((p) => p.id)), { onSuccess: () => router.refresh(), onError: () => setOrdem(daSequencia) });
  }

  return (
    <div className="flex flex-col gap-7">
      <Link href={BASE} className="-mb-4 -ml-1 inline-flex items-center gap-0.5 self-start text-[15px] font-medium text-brand-text lg:hidden">
        <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Sequências
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 break-words text-[22px] font-bold leading-tight tracking-tight text-ink">{sequencia.titulo}</h2>
          <BotaoFavorito ligado={favorito} nome={sequencia.titulo} onMudar={alternarFavorito} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditandoNome(true)} className={btnSmallNeutro}>
            <IconPencil width={14} height={14} />
            Editar nome
          </button>
          <button
            type="button"
            disabled={duplicar.isPending}
            onClick={() => {
              let id: string | undefined;
              duplicar.run(
                async () => {
                  const r = await duplicarSequencia(sequencia.id);
                  if (r.ok) id = r.id;
                  return r;
                },
                {
                  onSuccess: () => {
                    if (id) router.push(`${BASE}?id=${id}`, { scroll: false });
                    router.refresh();
                  },
                },
              );
            }}
            className={btnSmallNeutro}
          >
            <RotuloAcao pendente={duplicar.isPending} ocupado="Duplicando...">
              <IconDuplicar width={14} height={14} />
              Duplicar
            </RotuloAcao>
          </button>
        </div>
      </div>

      {ordem.length === 0 ? (
        <EmptyState
          title="Nenhum passo ainda"
          description="Cada passo é uma mensagem, um áudio, uma foto ou vídeo, ou um documento que você já salvou."
          action={
            <button type="button" onClick={() => setEscolhendo({ passo: null, parte: "tudo" })} className={btnPrimary}>
              Adicionar passo
            </button>
          }
        />
      ) : (
        <Grupo
          titulo={organizandoPassos ? "Organizar" : plural(ordem.length, "passo", "passos")}
          semPadding
          rodape={
            vazios > 0
              ? `${vazios === 1 ? "1 passo está vazio" : `${vazios} passos estão vazios`}: a mensagem ou o arquivo foi apagado, ou o texto usa um dado que a conta não tem. Na extensão, ${vazios === 1 ? "ele é pulado" : "eles são pulados"}.`
              : "Cada clique seu põe o próximo passo na conversa."
          }
        >
          {ordem.map((p, i) => {
            const vazio = passoVazio(p, mensagens, arquivos, preencher);
            return (
              <LinhaItem
                key={p.id}
                icone={
                  <span className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right text-[15px] tabular-nums text-ink-muted">{i + 1}</span>
                    <IconeDoPasso passo={p} arquivos={arquivos} miniaturas={miniaturas} vazio={vazio} />
                  </span>
                }
                titulo={tituloDoPasso(p, mensagens, arquivos)}
                detalhe={vazio ? <span className="text-warning">Vazio: troque o item ou apague o passo</span> : detalheDoPasso(p, mensagens, arquivos)}
                onAbrir={() => setAberto(p)}
                fim={organizandoPassos ? <Setas nome={`passo ${i + 1}`} i={i} total={ordem.length} desligado={ordemAcao.isPending} mover={mover} /> : undefined}
              />
            );
          })}
        </Grupo>
      )}

      {ordem.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {cheio ? (
            <p className="px-4 text-[13px] text-ink-muted">Limite de {LIMITE_PASSOS} passos por sequência.</p>
          ) : (
            <button type="button" onClick={() => setEscolhendo({ passo: null, parte: "tudo" })} className={`${btnPrimary} w-full sm:w-auto`}>
              <IconPlus width={17} height={17} />
              Adicionar passo
            </button>
          )}
          {ordem.length > 1 && (
            <button type="button" onClick={() => setOrganizandoPassos((o) => !o)} className={btnGhost}>
              {organizandoPassos ? "Pronto" : "Organizar"}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 px-4">
        <ConfirmButton
          title={`Apagar “${sequencia.titulo}”?`}
          description="A sequência e os passos saem do app e da extensão. As mensagens e os arquivos continuam."
          confirmLabel="Apagar"
          successMessage="Sequência apagada."
          onConfirm={() => apagarSequencia(sequencia.id)}
          onDone={() => {
            router.push(BASE, { scroll: false });
            router.refresh();
          }}
          className="text-[15px] text-danger hover:opacity-80"
          ariaLabel="Apagar sequência"
        >
          Apagar sequência
        </ConfirmButton>
      </div>

      <Modal open={editandoNome} onClose={() => setEditandoNome(false)} title="Editar sequência" size="md" folha>
        {editandoNome && <EditorNome sequencia={{ ...sequencia, favorito }} fechar={() => setEditandoNome(false)} />}
      </Modal>

      <Modal open={escolhendo !== null} onClose={() => setEscolhendo(null)} title={!escolhendo?.passo ? "Adicionar passo" : escolhendo.parte === "texto" ? "Trocar o texto do passo" : escolhendo.parte === "arquivo" ? "Trocar o arquivo do passo" : "Trocar o item do passo"} size="lg" folha>
        {escolhendo && (
          <Seletor
            sequenciaId={sequencia.id}
            passo={escolhendo.passo}
            parte={escolhendo.parte}
            mensagens={mensagens}
            arquivos={arquivos}
            miniaturas={miniaturas}
            dados={dados}
            fechar={() => {
              setEscolhendo(null);
              setAberto(null);
            }}
          />
        )}
      </Modal>

      <Modal open={aberto !== null && escolhendo === null} onClose={() => setAberto(null)} title={aberto ? `Passo ${ordem.findIndex((p) => p.id === aberto.id) + 1}` : ""} size="md" folha>
        {aberto && (
          <VerPasso
            passo={aberto}
            mensagens={mensagens}
            arquivos={arquivos}
            dados={dados}
            trocar={(parte) => setEscolhendo({ passo: aberto, parte })}
            fechar={() => setAberto(null)}
          />
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function VerPasso({
  passo,
  mensagens,
  arquivos,
  dados,
  trocar,
  fechar,
}: {
  passo: PassoSequencia;
  mensagens: MensagemResumo[];
  arquivos: ArquivoResumo[];
  dados: DadosDaConta;
  trocar: (parte: Parte) => void;
  fechar: () => void;
}) {
  const router = useRouter();
  const bruto = textoDoPasso(passo, mensagens);
  const texto = bruto ? preencherVariaveis(bruto, dados) : "";
  const arquivo = passo.midia_id ? arquivos.find((a) => a.id === passo.midia_id) : undefined;
  const detalhe = detalheDoPasso(passo, mensagens, arquivos);
  // passo com texto e arquivo (feito antes ou no painel): troca cada metade sem perder a outra
  const temTexto = !!bruto;
  const textoProprio = !passo.resposta_id && !!passo.texto?.trim();
  const temArquivo = !!arquivo;
  return (
    <div className="flex flex-col gap-6">
      <Grupo rodape={!detalhe ? "O item deste passo foi apagado. Troque por outro ou apague o passo." : temTexto && temArquivo ? detalhe : arquivo ? rotuloDaMidia(arquivo) : undefined}>
        <p className="text-[17px] font-medium text-ink">{tituloDoPasso(passo, mensagens, arquivos)}</p>
        {texto && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-ink-2">{texto}</p>}
        {arquivo && texto && <p className="text-[15px] text-ink-2">{`${rotuloDaMidia(arquivo)}: ${arquivo.titulo}`}</p>}
      </Grupo>
      <div className="flex flex-col gap-2 sm:flex-row">
        {temTexto && temArquivo ? (
          <>
            <button type="button" onClick={() => trocar("texto")} className={`${btnPrimary} w-full sm:w-auto`}>
              {textoProprio ? "Editar texto" : "Trocar texto"}
            </button>
            <button type="button" onClick={() => trocar("arquivo")} className={`${btnSecondary} w-full sm:w-auto`}>
              Trocar arquivo
            </button>
          </>
        ) : textoProprio ? (
          <>
            <button type="button" onClick={() => trocar("texto")} className={`${btnPrimary} w-full sm:w-auto`}>
              Editar texto
            </button>
            <button type="button" onClick={() => trocar("tudo")} className={`${btnSecondary} w-full sm:w-auto`}>
              Trocar item
            </button>
          </>
        ) : (
          <button type="button" onClick={() => trocar("tudo")} className={`${btnPrimary} w-full sm:w-auto`}>
            Trocar item
          </button>
        )}
        <button type="button" onClick={fechar} className={`${btnGhost} w-full sm:w-auto`}>
          Fechar
        </button>
      </div>
      <div className="px-1">
        <ConfirmButton
          title="Apagar este passo?"
          description="Sai só da sequência. A mensagem e o arquivo continuam."
          confirmLabel="Apagar"
          successMessage="Passo apagado."
          onConfirm={() => apagarPasso(passo.id)}
          onDone={() => {
            fechar();
            router.refresh();
          }}
          className="text-[15px] text-danger hover:opacity-80"
          ariaLabel="Apagar passo"
        >
          Apagar passo
        </ConfirmButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Escolher o item do passo: Escrever, Mensagem, Áudio, Foto ou vídeo, Documento.

type TipoPasso = "escrever" | "mensagem" | "audio" | "fotos" | "documento";
type Parte = "tudo" | "texto" | "arquivo";

const TIPOS_PASSO: { valor: TipoPasso; label: string; tipos?: TipoMidia[]; secao: string; vazio: string }[] = [
  { valor: "escrever", label: "Escrever", secao: "", vazio: "" },
  { valor: "mensagem", label: "Mensagem", secao: "/zap/mensagens", vazio: "Nenhuma mensagem salva." },
  { valor: "audio", label: "Áudio", tipos: ["audio"], secao: "/zap/audios", vazio: "Nenhum áudio salvo." },
  { valor: "fotos", label: "Foto ou vídeo", tipos: ["imagem", "video"], secao: "/zap/fotos", vazio: "Nenhuma foto ou vídeo salvo." },
  { valor: "documento", label: "Documento", tipos: ["documento"], secao: "/zap/documentos", vazio: "Nenhum documento salvo." },
];

function Seletor({
  sequenciaId,
  passo,
  parte,
  mensagens,
  arquivos,
  miniaturas,
  dados,
  fechar,
}: {
  sequenciaId: string;
  passo: PassoSequencia | null;
  parte: Parte;
  mensagens: MensagemResumo[];
  arquivos: ArquivoResumo[];
  miniaturas: Record<string, string>;
  dados: DadosDaConta;
  fechar: () => void;
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const inicialMidia = passo?.midia_id ? arquivos.find((a) => a.id === passo.midia_id) : undefined;
  const doArquivo: TipoPasso = inicialMidia?.tipo === "audio" ? "audio" : inicialMidia?.tipo === "documento" ? "documento" : "fotos";
  const textoProprio = !passo?.resposta_id && !!passo?.texto?.trim();
  const inicial: TipoPasso =
    parte === "texto"
      ? textoProprio
        ? "escrever"
        : "mensagem"
      : parte === "arquivo"
        ? doArquivo
        : textoProprio
          ? "escrever"
          : inicialMidia && !passo?.resposta_id && !passo?.texto
            ? doArquivo
            : passo
              ? "mensagem"
              : "escrever";
  // trocar só o texto: Escrever ou Mensagem; só o arquivo: só arquivos
  const opcoes = TIPOS_PASSO.filter((t) =>
    parte === "texto" ? t.valor === "escrever" || t.valor === "mensagem" : parte === "arquivo" ? t.valor !== "escrever" && t.valor !== "mensagem" : true,
  );
  const [tipo, setTipo] = useState<TipoPasso>(inicial);
  const [busca, setBusca] = useState("");
  const [textoLivre, setTextoLivre] = useState(passo?.texto ?? "");
  const caixa = useRef<HTMLTextAreaElement>(null);
  const cfg = TIPOS_PASSO.find((t) => t.valor === tipo)!;

  function inserirVariavel(chave: string) {
    const el = caixa.current;
    const ini = el?.selectionStart ?? textoLivre.length;
    const fim = el?.selectionEnd ?? textoLivre.length;
    const marca = `${ini > 0 && !/\s/.test(textoLivre[ini - 1]) ? " " : ""}{${chave}}`;
    setTextoLivre((textoLivre.slice(0, ini) + marca + textoLivre.slice(fim)).slice(0, LIMITE_TEXTO_PASSO));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + marca.length, ini + marca.length);
    });
  }

  function escolher(item: { tipo: "mensagem" | "midia"; id: string }) {
    run(() => salvarPassoComItem(sequenciaId, item, passo?.id, parte), {
      onSuccess: () => {
        fechar();
        router.refresh();
      },
    });
  }

  function salvarTexto(e: React.FormEvent) {
    e.preventDefault();
    run(() => salvarPassoComTexto(sequenciaId, textoLivre, passo?.id), {
      onSuccess: () => {
        fechar();
        router.refresh();
      },
    });
  }

  const listaMensagens = tipo === "mensagem" ? filtrarRespostas(mensagens.map((m) => ({ ...m, atalho: null })), busca) : [];
  const listaArquivos = cfg.tipos ? filtrarMidias(arquivos.filter((a) => cfg.tipos!.includes(a.tipo)).map((a) => ({ ...a, nome_arquivo: a.titulo })), busca) : [];
  const vazio = tipo === "mensagem" ? mensagens.length === 0 : tipo === "escrever" ? false : !arquivos.some((a) => cfg.tipos!.includes(a.tipo));
  const nada = tipo === "mensagem" ? listaMensagens.length === 0 : listaArquivos.length === 0;
  const previaTexto = preencherVariaveis(textoLivre, dados);

  return (
    <div className="flex flex-col gap-4">
      {opcoes.length > 1 && (
        // como o Segmentado do app, em 2 colunas no celular e 5 a partir de sm
        <div
          role="radiogroup"
          aria-label="Tipo do passo"
          className={`grid gap-0.5 rounded-2xl bg-fill p-[3px] sm:rounded-full ${
            opcoes.length === 5 ? "grid-cols-2 sm:grid-cols-5" : opcoes.length === 3 ? "grid-cols-3" : "grid-cols-2"
          }`}
        >
          {opcoes.map((o) => (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={tipo === o.valor}
              onClick={() => {
                setTipo(o.valor);
                setBusca("");
              }}
              className={`truncate rounded-xl px-2 py-2 text-[13px] transition sm:rounded-full ${
                tipo === o.valor ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {tipo === "escrever" ? (
        <form onSubmit={salvarTexto} className="flex flex-col gap-5">
          <Grupo>
            <Field label="Texto do passo" hint={`${textoLivre.length} de ${LIMITE_TEXTO_PASSO}`}>
              <textarea
                ref={caixa}
                required
                rows={4}
                maxLength={LIMITE_TEXTO_PASSO}
                value={textoLivre}
                onChange={(e) => setTextoLivre(e.target.value)}
                placeholder="Oi! Aqui é da {negocio}."
                autoFocus
                className={`${inputClass} min-h-28 resize-y leading-snug`}
              />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink-muted">Colocar no texto</p>
              <div className="flex flex-wrap gap-1.5">
                {VARIAVEIS.map((v) => (
                  <button key={v.chave} type="button" onClick={() => inserirVariavel(v.chave)} className={btnSmallNeutro}>
                    + {v.rotulo}
                  </button>
                ))}
              </div>
            </div>
          </Grupo>
          <Grupo titulo="Prévia">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-ink">{previaTexto || <span className="text-ink-muted">Nada</span>}</p>
          </Grupo>
          <button type="submit" disabled={isPending || !textoLivre.trim()} className={`${btnPrimary} w-full sm:w-auto sm:self-start`}>
            <RotuloAcao pendente={isPending} ocupado="Salvando...">
              Salvar
            </RotuloAcao>
          </button>
        </form>
      ) : vazio ? (
        <p className="px-1 text-[15px] text-ink-muted">
          {cfg.vazio}{" "}
          <Link href={`${cfg.secao}?novo=1`} className="text-brand-text hover:opacity-80">
            Adicionar
          </Link>
        </p>
      ) : (
        <>
          <BarraDaLista busca={busca} onBusca={setBusca} placeholder="Buscar pelo nome" />
          {nada ? (
            <p className="px-1 text-[15px] text-ink-muted">Nada com esse nome.</p>
          ) : (
            <div className={`hairline overflow-hidden rounded-3xl bg-surface ${isPending ? "pointer-events-none opacity-60" : ""}`}>
              {tipo === "mensagem"
                ? listaMensagens.map((m) => (
                    <LinhaItem
                      key={m.id}
                      icone={<IconeMensagem />}
                      titulo={m.titulo}
                      detalhe={preencherVariaveis(m.texto, dados).replace(/\s+/g, " ") || "Nada"}
                      onAbrir={() => escolher({ tipo: "mensagem", id: m.id })}
                    />
                  ))
                : listaArquivos.map((a) => (
                    <LinhaItem
                      key={a.id}
                      icone={<Icone midia={a} url={miniaturas[a.path]} />}
                      titulo={a.titulo}
                      detalhe={rotuloDaMidia(a)}
                      onAbrir={() => escolher({ tipo: "midia", id: a.id })}
                    />
                  ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
