"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconChevronLeft, IconDocumento, IconFoto, IconMensagem, IconOnda } from "@/components/icons";
import { Modal } from "@/components/modal";
import { CampoBusca } from "@/components/search-input";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { EmptyState, PageHeader, btnPrimary, btnSecondary } from "@/components/ui";
import { filtrarItens, juntarItens, totalDeArquivos, type UsoWhatsapp } from "@/lib/itens-whatsapp";
import { LIMITE_ARQUIVOS, LIMITE_CONTA, ROTULO_TIPO, detalheDaMidia, formatarTamanho, type Midia } from "@/lib/midias";
import { LIMITE_RESPOSTAS, preencherVariaveis, type DadosDaConta } from "@/lib/respostas";
import { TEXTO_LIMITE, noLimiteGratis, resumoDoGratis, type PlanoZap } from "@/lib/zap-plano";
import { AbasZap } from "./abas";
import { criarExemplos } from "./actions";
import { EditorArquivo, Icone, NovoArquivo } from "./biblioteca";
import { EditorMensagem, type ArquivoLigado, type Mensagem } from "./mensagens/mensagens";
import { AvisoDeLimite, LinhaItem, Quadro, useFavoritos } from "./pecas";

interface Props {
  uso: UsoWhatsapp;
  mensagens: Mensagem[];
  midias: Midia[];
  miniaturas: Record<string, string>;
  dados: DadosDaConta;
  // plano na extensão (0088): null se o banco ainda não tem a função
  plano: PlanoZap | null;
}

type FolhaAdicionar = "escolher" | "mensagem" | "fotos" | "audios" | "documentos";
type EditorAberto =
  | { tipo: "adicionar"; passo: FolhaAdicionar }
  | { tipo: "mensagem"; item: Mensagem }
  | { tipo: "arquivo"; item: Midia }
  | null;

export function ItensZap({ uso, mensagens, midias, miniaturas, dados, plano }: Props) {
  const router = useRouter();
  const exemplos = useAction();
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<EditorAberto>(null);
  const [sujo, setSujo] = useState(false);

  const favMsg = useFavoritos("mensagem", mensagens);
  const favMid = useFavoritos("midia", midias);

  const arquivosPorMensagem: Record<string, ArquivoLigado[]> = {};
  const titulosMensagem = new Map(mensagens.map((m) => [m.id, m.titulo]));
  for (const m of midias) {
    if (!m.resposta_id) continue;
    (arquivosPorMensagem[m.resposta_id] ??= []).push({ id: m.id, tipo: m.tipo, titulo: m.titulo });
  }

  const fechar = () => {
    setSujo(false);
    setAberto(null);
  };

  const guardados = new Set([...(plano?.guardados.mensagens ?? []), ...(plano?.guardados.audios ?? []), ...(plano?.guardados.arquivos ?? [])]);
  // no limite do plano grátis, escolher o tipo mostra o aviso no lugar do editor
  const limiteDoPasso = (passo: FolhaAdicionar) =>
    passo === "mensagem" && noLimiteGratis(plano, "mensagens")
      ? TEXTO_LIMITE.mensagens
      : passo === "audios" && noLimiteGratis(plano, "audios")
        ? TEXTO_LIMITE.audios
        : (passo === "fotos" || passo === "documentos") && noLimiteGratis(plano, "arquivos")
          ? TEXTO_LIMITE.arquivos
          : null;

  const audios = midias.filter((m) => m.tipo === "audio");
  const fotos = midias.filter((m) => m.tipo === "imagem" || m.tipo === "video");
  const docs = midias.filter((m) => m.tipo === "documento");

  const arquivosTotal = Math.max(uso.arquivos_storage, totalDeArquivos(uso));
  const avisosLimite: string[] = [];
  if (uso.bytes >= LIMITE_CONTA * 0.8) avisosLimite.push(`Espaço quase cheio: ${formatarTamanho(uso.bytes)} de ${formatarTamanho(LIMITE_CONTA)}`);
  if (uso.mensagens >= LIMITE_RESPOSTAS * 0.8) avisosLimite.push(`${uso.mensagens} de ${LIMITE_RESPOSTAS} mensagens`);
  if (arquivosTotal >= LIMITE_ARQUIVOS * 0.8) avisosLimite.push(`${arquivosTotal} de ${LIMITE_ARQUIVOS} arquivos`);

  const tituloModal =
    aberto?.tipo === "mensagem"
      ? "Editar mensagem"
      : aberto?.tipo === "arquivo"
        ? `Editar ${ROTULO_TIPO[aberto.item.tipo].toLowerCase()}`
        : aberto?.tipo === "adicionar"
          ? aberto.passo === "mensagem"
            ? "Novo texto"
            : aberto.passo === "fotos"
              ? "Nova imagem ou vídeo"
              : aberto.passo === "audios"
                ? "Novo áudio"
                : aberto.passo === "documentos"
                  ? "Novo documento"
                  : "Adicionar"
          : "";

  const voltarAdicionar = (
    <button
      type="button"
      onClick={() => {
        setSujo(false);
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
              <span className="block text-[17px] text-ink">Texto</span>
              <span className="block text-[13px] leading-snug text-ink-muted">Mensagem pronta com atalho e dados da loja</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "fotos" })}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-tile-danger text-on-tile-danger">
              <IconFoto width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Imagem ou vídeo</span>
              <span className="block text-[13px] leading-snug text-ink-muted">Foto ou vídeo MP4 para enviar na conversa</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "audios" })}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-tile-positive text-on-tile-positive">
              <IconOnda width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Áudio</span>
              <span className="block text-[13px] leading-snug text-ink-muted">M4A, MP3 ou OGG até 10 MB</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "adicionar", passo: "documentos" })}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition hover:bg-fill/60 active:bg-fill"
          >
            <Quadro tom="bg-fill-strong text-ink">
              <IconDocumento width={20} height={20} />
            </Quadro>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] text-ink">Documento</span>
              <span className="block text-[13px] leading-snug text-ink-muted">PDF, Word ou Excel até 10 MB</span>
            </span>
          </button>
        </Grupo>
      )}
      {aberto?.tipo === "adicionar" && aberto.passo !== "escolher" && limiteDoPasso(aberto.passo) && (
        <>
          {voltarAdicionar}
          <AvisoDeLimite texto={limiteDoPasso(aberto.passo)!} />
        </>
      )}
      {aberto?.tipo === "adicionar" && aberto.passo === "mensagem" && !limiteDoPasso(aberto.passo) && (
        <>
          {voltarAdicionar}
          <EditorMensagem mensagem={null} dados={dados} fechar={fechar} onSujo={setSujo} />
        </>
      )}
      {aberto?.tipo === "adicionar" && (aberto.passo === "fotos" || aberto.passo === "audios" || aberto.passo === "documentos") && !limiteDoPasso(aberto.passo) && (
        <>
          {voltarAdicionar}
          <NovoArquivo secao={aberto.passo} fechar={fechar} onSujo={setSujo} />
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

  const semItens = mensagens.length === 0 && midias.length === 0;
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
        guardado={guardados.has(m.id)}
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
        guardado={guardados.has(m.id)}
        onAbrir={() => setAberto({ tipo: "arquivo", item: m })}
      />
    );
  };

  const msgMap = new Map(mensagens.map((m) => [m.id, m]));
  const midMap = new Map(midias.map((m) => [m.id, m]));

  const termo = busca.trim();
  const achados = termo
    ? filtrarItens(
        juntarItens(
          mensagens,
          midias.map((m) => ({ id: m.id, tipo: m.tipo, titulo: m.titulo, favorito: m.favorito })),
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
        {plano?.plano === "gratis" && (
          <Grupo semPadding>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="min-w-0 text-[15px] text-ink-2">{resumoDoGratis(plano)}</p>
              <Link href="/assinatura" className={btnSecondary}>
                Assinar
              </Link>
            </div>
          </Grupo>
        )}
        {avisosLimite.length > 0 && (
          <Grupo semPadding>
            {avisosLimite.map((av) => (
              <p key={av} className="border-t border-line px-4 py-3 text-[15px] text-warning first:border-t-0">
                {av}
              </p>
            ))}
          </Grupo>
        )}

        <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar por nome, texto ou /atalho" />

        {termo ? (
          achados.length === 0 ? (
            <EmptyState title="Nada encontrado" description="Tente outra palavra." />
          ) : (
            <Grupo titulo={achados.length === 1 ? "1 item" : `${achados.length} itens`} semPadding>
              {achados.map((i) =>
                i.tipo === "mensagem" ? renderMensagem(msgMap.get(i.id)!) : renderMidia(midMap.get(i.id)!),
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
          </div>
        )}
      </div>
    </>
  );
}
