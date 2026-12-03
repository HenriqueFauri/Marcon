"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconChevronLeft, IconDocumento, IconList, IconMensagem, IconSearch } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, PageHeader, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { filtrarItens, juntarItens, totalDeArquivos, type UsoWhatsapp } from "@/lib/itens-whatsapp";
import { LIMITE_ARQUIVOS, LIMITE_CONTA, ROTULO_TIPO, detalheDaMidia, formatarTamanho, type Midia } from "@/lib/midias";
import { LIMITE_RESPOSTAS, preencherVariaveis, type DadosDaConta } from "@/lib/respostas";
import { LIMITE_SEQUENCIAS, LIMITE_TITULO_SEQUENCIA } from "@/lib/sequencias";
import { AbasZap } from "./abas";
import { criarExemplos, salvarSequencia } from "./actions";
import { EditorArquivo, Icone, NovoArquivo } from "./biblioteca";
import { EditorMensagem, type ArquivoLigado, type Mensagem } from "./mensagens/mensagens";
import { LinhaItem, Quadro, useFavoritos } from "./pecas";

interface SequenciaResumo {
  id: string;
  titulo: string;
  ordem: number;
  favorito: boolean;
  passos: number;
}

interface Props {
  uso: UsoWhatsapp;
  mensagens: Mensagem[];
  midias: Midia[];
  sequencias: SequenciaResumo[];
  miniaturas: Record<string, string>;
  dados: DadosDaConta;
}

type FolhaAdicionar = "escolher" | "mensagem" | "arquivo" | "sequencia";
type EditorAberto =
  | { tipo: "adicionar"; passo: FolhaAdicionar }
  | { tipo: "mensagem"; item: Mensagem }
  | { tipo: "arquivo"; item: Midia }
  | null;

export function ItensZap({ uso, mensagens, midias, sequencias, miniaturas, dados }: Props) {
  const router = useRouter();
  const exemplos = useAction();
  const criarSeq = useAction();
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<EditorAberto>(null);
  const [sujo, setSujo] = useState(false);
  const [nomeSeq, setNomeSeq] = useState("");

  const favMsg = useFavoritos("mensagem", mensagens);
  const favMid = useFavoritos("midia", midias);
  const favSeq = useFavoritos("sequencia", sequencias);

  const arquivosPorMensagem: Record<string, ArquivoLigado[]> = {};
  const titulosMensagem = new Map(mensagens.map((m) => [m.id, m.titulo]));
  for (const m of midias) {
    if (!m.resposta_id) continue;
    (arquivosPorMensagem[m.resposta_id] ??= []).push({ id: m.id, tipo: m.tipo, titulo: m.titulo });
  }

  const fechar = () => {
    setSujo(false);
    setNomeSeq("");
    setAberto(null);
  };

  const audios = midias.filter((m) => m.tipo === "audio");
  const fotos = midias.filter((m) => m.tipo === "imagem" || m.tipo === "video");
  const docs = midias.filter((m) => m.tipo === "documento");

  const arquivosTotal = Math.max(uso.arquivos_storage, totalDeArquivos(uso));
  const avisosLimite: string[] = [];
  if (uso.bytes >= LIMITE_CONTA * 0.8) avisosLimite.push(`Espaço quase cheio: ${formatarTamanho(uso.bytes)} de ${formatarTamanho(LIMITE_CONTA)}`);
  if (uso.mensagens >= LIMITE_RESPOSTAS * 0.8) avisosLimite.push(`${uso.mensagens} de ${LIMITE_RESPOSTAS} mensagens`);
  if (arquivosTotal >= LIMITE_ARQUIVOS * 0.8) avisosLimite.push(`${arquivosTotal} de ${LIMITE_ARQUIVOS} arquivos`);
  if (uso.sequencias >= LIMITE_SEQUENCIAS * 0.8) avisosLimite.push(`${uso.sequencias} de ${LIMITE_SEQUENCIAS} sequências`);

  const tituloModal =
    aberto?.tipo === "mensagem"
      ? "Editar mensagem"
      : aberto?.tipo === "arquivo"
        ? `Editar ${ROTULO_TIPO[aberto.item.tipo].toLowerCase()}`
        : aberto?.tipo === "adicionar"
          ? aberto.passo === "mensagem"
            ? "Nova mensagem"
            : aberto.passo === "arquivo"
              ? "Novo arquivo"
              : aberto.passo === "sequencia"
                ? "Nova sequência"
                : "Adicionar"
          : "";

  const voltarAdicionar = (
    <button
      type="button"
      onClick={() => {
        setSujo(false);
        setNomeSeq("");
        setAberto({ tipo: "adicionar", passo: "escolher" });
      }}
      className="-ml-1 mb-3 inline-flex items-center gap-0.5 text-[15px] font-medium text-brand-text hover:opacity-80"
    >
      <IconChevronLeft width={18} height={18} />
      Adicionar
    </button>
  );

  const modal = (
    <Modal open={aberto !== null} onClose={fechar} title={tituloModal} size="lg" folha confirmarFechar={sujo}>
      {aberto?.tipo === "adicionar" && aberto.passo === "escolher" && (
        <Grupo semPadding>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "mensagem" })}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-tile-warning text-on-tile-warning">
              <IconMensagem width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Mensagem</span>
              <span className="block text-[13px] text-ink-muted">Texto pronto para a conversa</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "arquivo" })}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-fill-strong text-ink">
              <IconDocumento width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Arquivo</span>
              <span className="block text-[13px] text-ink-muted">Foto, vídeo, documento ou áudio</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "sequencia" })}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-brand text-on-brand">
              <IconList width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Sequência</span>
              <span className="block text-[13px] text-ink-muted">Vários passos em ordem</span>
            </span>
          </button>
        </Grupo>
      )}
      {aberto?.tipo === "adicionar" && aberto.passo === "mensagem" && (
        <>
          {voltarAdicionar}
          <EditorMensagem mensagem={null} dados={dados} fechar={fechar} onSujo={setSujo} />
        </>
      )}
      {aberto?.tipo === "adicionar" && aberto.passo === "arquivo" && (
        <>
          {voltarAdicionar}
          <NovoArquivo secao="todos" fechar={fechar} onSujo={setSujo} />
        </>
      )}
      {aberto?.tipo === "adicionar" && aberto.passo === "sequencia" && (
        <>
          {voltarAdicionar}
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              let id: string | undefined;
              criarSeq.run(
                async () => {
                  const fd = new FormData();
                  fd.set("titulo", nomeSeq);
                  const r = await salvarSequencia(fd);
                  if (r.ok) id = r.id;
                  return r;
                },
                {
                  onSuccess: () => {
                    fechar();
                    if (id) router.push(`/zap/sequencias?id=${id}`);
                    else router.refresh();
                  },
                },
              );
            }}
          >
            <Field label="Nome" hint="Ex.: Primeiro contato">
              <input
                value={nomeSeq}
                onChange={(e) => {
                  setNomeSeq(e.target.value);
                  setSujo(e.target.value.trim() !== "");
                }}
                maxLength={LIMITE_TITULO_SEQUENCIA}
                autoFocus
                required
                className={inputClass}
              />
            </Field>
            <button type="submit" disabled={criarSeq.isPending || !nomeSeq.trim()} className={`${btnPrimary} w-full sm:w-auto sm:self-start`}>
              <RotuloAcao pendente={criarSeq.isPending} ocupado="Criando...">
                Criar
              </RotuloAcao>
            </button>
          </form>
        </>
      )}
      {aberto?.tipo === "mensagem" && (
        <EditorMensagem
          key={aberto.item.id}
          mensagem={aberto.item}
          dados={dados}
          arquivosLigados={arquivosPorMensagem[aberto.item.id]}
          fechar={fechar}
          onSujo={setSujo}
        />
      )}
      {aberto?.tipo === "arquivo" && (
        <EditorArquivo
          key={aberto.item.id}
          midia={aberto.item}
          respostas={mensagens.map((m) => ({ id: m.id, titulo: m.titulo }))}
          fechar={fechar}
          onSujo={setSujo}
        />
      )}
    </Modal>
  );

  const semItens = mensagens.length === 0 && midias.length === 0 && sequencias.length === 0;
  if (semItens) {
    return (
      <>
        <PageHeader title="WhatsApp" />
        <AbasZap />
        {modal}
        <EmptyState
          ilustracao={
            <Quadro tom="bg-tile-warning text-on-tile-warning">
              <IconMensagem width={22} height={22} />
            </Quadro>
          }
          title="Nada salvo ainda"
          description="Salve o que você repete todo dia: Pix, entrega, catálogo. Na conversa, é só clicar."
          action={
            <>
              <button type="button" onClick={() => setAberto({ tipo: "adicionar", passo: "escolher" })} className={btnPrimary}>
                Adicionar
              </button>
              <button type="button" disabled={exemplos.isPending} onClick={() => exemplos.run(criarExemplos, { onSuccess: () => router.refresh() })} className={btnSecondary}>
                <RotuloAcao pendente={exemplos.isPending} ocupado="Criando...">
                  Criar exemplos
                </RotuloAcao>
              </button>
            </>
          }
        />
      </>
    );
  }

  const renderMensagem = (m: Mensagem) => {
    const previa = preencherVariaveis(m.texto, dados).replace(/\s+/g, " ");
    return (
      <LinhaItem
        key={m.id}
        icone={
          <Quadro tom="bg-tile-warning text-on-tile-warning">
            <IconMensagem width={20} height={20} />
          </Quadro>
        }
        titulo={m.titulo}
        detalhe={
          <>
            {m.atalho && <span className="font-medium text-ink-2">/{m.atalho} · </span>}
            {previa || "Nada"}
          </>
        }
        favorito={favMsg.favorito(m.id)}
        onFavorito={() => favMsg.alternar(m.id)}
        onAbrir={() => setAberto({ tipo: "mensagem", item: m })}
      />
    );
  };

  const renderMidia = (m: Midia) => {
    const ligada = m.resposta_id ? titulosMensagem.get(m.resposta_id) : null;
    return (
      <LinhaItem
        key={m.id}
        icone={<Icone midia={m} url={miniaturas[m.path]} />}
        titulo={m.titulo}
        detalhe={`${detalheDaMidia(m)}${ligada ? ` · ${ligada}` : ""}`}
        favorito={favMid.favorito(m.id)}
        onFavorito={() => favMid.alternar(m.id)}
        onAbrir={() => setAberto({ tipo: "arquivo", item: m })}
      />
    );
  };

  const renderSequencia = (s: SequenciaResumo) => (
    <LinhaItem
      key={s.id}
      icone={
        <Quadro tom="bg-brand text-on-brand">
          <IconList width={20} height={20} />
        </Quadro>
      }
      titulo={s.titulo}
      detalhe={s.passos === 0 ? "Sem passos" : s.passos === 1 ? "1 passo" : `${s.passos} passos`}
      favorito={favSeq.favorito(s.id)}
      onFavorito={() => favSeq.alternar(s.id)}
      onAbrir={() => router.push(`/zap/sequencias?id=${s.id}`)}
    />
  );

  const msgMap = new Map(mensagens.map((m) => [m.id, m]));
  const midMap = new Map(midias.map((m) => [m.id, m]));
  const seqMap = new Map(sequencias.map((s) => [s.id, s]));

  const termo = busca.trim();
  const achados = termo
    ? filtrarItens(
        juntarItens(
          mensagens,
          midias.map((m) => ({ id: m.id, tipo: m.tipo, titulo: m.titulo, favorito: m.favorito })),
          sequencias,
        ),
        termo,
        "tudo",
        false,
      )
    : [];

  return (
    <>
      <PageHeader
        title="WhatsApp"
        action={
          <button type="button" onClick={() => setAberto({ tipo: "adicionar", passo: "escolher" })} className={btnPrimary}>
            Adicionar
          </button>
        }
      />
      <AbasZap />
      {modal}
      <div className="flex flex-col gap-7">
        {avisosLimite.length > 0 && (
          <Grupo semPadding rodape="Apague o que não usa para abrir espaço.">
            {avisosLimite.map((av) => (
              <p key={av} className="border-t border-line px-4 py-3 text-[15px] text-warning first:border-t-0">
                {av}
              </p>
            ))}
          </Grupo>
        )}

        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" width={16} height={16} />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, texto ou /atalho"
            aria-label="Buscar por nome, texto ou /atalho"
            className={`${inputClass} pl-9`}
          />
        </div>

        {termo ? (
          achados.length === 0 ? (
            <EmptyState title="Nada encontrado" description="Tente outra palavra." />
          ) : (
            <Grupo titulo={achados.length === 1 ? "1 item" : `${achados.length} itens`} semPadding>
              {achados.map((i) =>
                i.tipo === "mensagem"
                  ? renderMensagem(msgMap.get(i.id)!)
                  : i.tipo === "sequencia"
                    ? renderSequencia(seqMap.get(i.id)!)
                    : renderMidia(midMap.get(i.id)!),
              )}
            </Grupo>
          )
        ) : (
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-2 lg:items-start">
            {mensagens.length > 0 && (
              <Grupo titulo="Mensagens" semPadding>
                {mensagens.slice(0, 4).map(renderMensagem)}
                {mensagens.length > 4 && <LinhaLink href="/zap/mensagens" rotulo="Ver todas" detalhe={String(mensagens.length)} />}
              </Grupo>
            )}
            {audios.length > 0 && (
              <Grupo titulo="Áudios" semPadding>
                {audios.slice(0, 4).map(renderMidia)}
                {audios.length > 4 && <LinhaLink href="/zap/audios" rotulo="Ver todos" detalhe={String(audios.length)} />}
              </Grupo>
            )}
            {fotos.length > 0 && (
              <Grupo titulo="Fotos e vídeos" semPadding>
                {fotos.slice(0, 4).map(renderMidia)}
                {fotos.length > 4 && <LinhaLink href="/zap/fotos" rotulo="Ver todos" detalhe={String(fotos.length)} />}
              </Grupo>
            )}
            {docs.length > 0 && (
              <Grupo titulo="Documentos" semPadding>
                {docs.slice(0, 4).map(renderMidia)}
                {docs.length > 4 && <LinhaLink href="/zap/documentos" rotulo="Ver todos" detalhe={String(docs.length)} />}
              </Grupo>
            )}
            {sequencias.length > 0 && (
              <Grupo titulo="Sequências" semPadding>
                {sequencias.slice(0, 4).map(renderSequencia)}
                {sequencias.length > 4 && <LinhaLink href="/zap/sequencias" rotulo="Ver todas" detalhe={String(sequencias.length)} />}
              </Grupo>
            )}
          </div>
        )}

        <p className="px-4 text-[13px] leading-snug text-ink-muted">
          O coração põe mensagens e arquivos na barra acima da conversa. Fora os fluxos ligados, quem envia é você.
        </p>
      </div>
    </>
  );
}
