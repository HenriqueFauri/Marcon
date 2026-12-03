"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Grupo, Interruptor } from "@/components/ajustes";
import { IconDocumento, IconFoto, IconOnda, IconVideo } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useToast } from "@/components/toaster";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, PageHeader, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { comprimirImagem } from "@/lib/imagem";
import { mensagemDeErro } from "@/lib/action";
import { createClient } from "@/lib/supabase/client";
import {
  ACEITA_AUDIO,
  ACEITA_DOCUMENTO,
  ACEITA_IMAGEM_VIDEO,
  BUCKET_MIDIAS,
  ERRO_BIBLIOTECA_CHEIA,
  FORMATOS,
  LIMITE_ARQUIVO,
  LIMITE_ARQUIVOS,
  LIMITE_CONTA,
  LIMITE_TITULO_MIDIA,
  LIMITE_VIDEO,
  ROTULO_TIPO,
  caminhoDaMidia,
  conferirArquivo,
  detalheDaMidia,
  filtrarMidias,
  formatarTamanho,
  tituloDoArquivo,
  type Midia,
  type TipoMidia,
} from "@/lib/midias";
import { apagarMidia, descartarEnvio, duplicarMidia, linkDaMidia, registrarMidia, salvarMidia } from "./actions";
import { BarraDaLista, LinhaItem, Quadro, RodapeDoEditor, plural, useEditorNaUrl, useFavoritos } from "./pecas";

export type Secao = "audios" | "fotos" | "documentos";
export type SecaoArquivo = Secao | "todos";

const CONFIG: Record<
  Secao,
  { titulo: string; tipos: TipoMidia[]; aceita: string; um: string; varios: string; novo: string; vazio: string; frase: string; busca: string }
> = {
  audios: {
    titulo: "Áudios",
    tipos: ["audio"],
    aceita: ACEITA_AUDIO,
    um: "áudio",
    varios: "áudios",
    novo: "Novo áudio",
    vazio: "Nenhum áudio ainda",
    frase: "Suba áudios já gravados (M4A, MP3, OGG). Na extensão, o áudio vai como mensagem de voz depois de você confirmar a conversa.",
    busca: "Buscar áudio",
  },
  fotos: {
    titulo: "Fotos e vídeos",
    tipos: ["imagem", "video"],
    aceita: ACEITA_IMAGEM_VIDEO,
    um: "arquivo",
    varios: "arquivos",
    novo: "Nova foto ou vídeo",
    vazio: "Nenhuma foto ou vídeo ainda",
    frase: `Catálogo, tabela de medidas, vídeo do produto. Foto até ${formatarTamanho(LIMITE_ARQUIVO)} e vídeo MP4 até ${formatarTamanho(LIMITE_VIDEO)}. Na extensão, abre a prévia do WhatsApp.`,
    busca: "Buscar foto ou vídeo",
  },
  documentos: {
    titulo: "Documentos",
    tipos: ["documento"],
    aceita: ACEITA_DOCUMENTO,
    um: "documento",
    varios: "documentos",
    novo: "Novo documento",
    vazio: "Nenhum documento ainda",
    frase: "PDF, Word, Excel, PowerPoint, CSV ou TXT. Na extensão, abre a prévia do WhatsApp com o nome que você der.",
    busca: "Buscar documento",
  },
};

const CONFIG_TODOS = {
  tipos: ["imagem", "video", "audio", "documento"] as TipoMidia[],
  aceita: `${ACEITA_AUDIO},${ACEITA_IMAGEM_VIDEO},${ACEITA_DOCUMENTO}`,
  frase: `Foto, documento ou áudio até ${formatarTamanho(LIMITE_ARQUIVO)}. Vídeo MP4 até ${formatarTamanho(LIMITE_VIDEO)}.`,
};

const RODAPE_EXTENSAO: Record<Secao, string> = {
  audios: "Na extensão do WhatsApp Web, o áudio vai como mensagem de voz, depois de você confirmar o nome da conversa.",
  fotos: "Na extensão do WhatsApp Web, um clique abre a prévia do WhatsApp. Quem envia é você.",
  documentos: "Na extensão do WhatsApp Web, um clique abre a prévia do WhatsApp. O documento chega com o nome dele.",
};

interface Props {
  secao: Secao;
  midias: Midia[];
  miniaturas: Record<string, string>;
  usados: number;
  arquivosNaConta: number;
  respostas: { id: string; titulo: string }[];
  inicial: Midia | "novo" | null;
}

// duração do áudio ou do vídeo pelo próprio navegador (sem baixar nada de novo); null se não der em 3 s
function duracaoDoArquivo(arquivo: File, video: boolean): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(arquivo);
    const el = video ? document.createElement("video") : new Audio();
    const fim = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const espera = setTimeout(() => fim(null), 3000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      clearTimeout(espera);
      fim(Number.isFinite(el.duration) ? el.duration : null);
    };
    el.onerror = () => {
      clearTimeout(espera);
      fim(null);
    };
    el.src = url;
  });
}

function formatoImagem(f: File) {
  return ["image/jpeg", "image/png", "image/webp"].includes(f.type);
}

export function Icone({ midia, url, tamanho = 44 }: { midia: Pick<Midia, "tipo" | "titulo">; url?: string; tamanho?: number }) {
  if (midia.tipo === "imagem" && url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" style={{ width: tamanho, height: tamanho }} className="shrink-0 rounded-xl bg-fill object-cover" />;
  }
  if (midia.tipo === "audio") {
    return (
      <Quadro tom="bg-tile-positive text-on-tile-positive">
        <IconOnda width={20} height={20} />
      </Quadro>
    );
  }
  if (midia.tipo === "video") {
    return (
      <Quadro tom="bg-tile-danger text-on-tile-danger">
        <IconVideo width={20} height={20} />
      </Quadro>
    );
  }
  if (midia.tipo === "imagem") {
    return (
      <Quadro tom="bg-tile-danger text-on-tile-danger">
        <IconFoto width={20} height={20} />
      </Quadro>
    );
  }
  return (
    <Quadro tom="bg-fill-strong text-ink">
      <IconDocumento width={20} height={20} />
    </Quadro>
  );
}

export function Biblioteca({ secao, midias, miniaturas, usados, arquivosNaConta, respostas, inicial }: Props) {
  const cfg = CONFIG[secao];
  const [busca, setBusca] = useState("");
  const [sujo, setSujo] = useState(false);
  const editor = useEditorNaUrl<Midia | "novo">(inicial);
  const fav = useFavoritos("midia", midias);
  const cheio = usados >= LIMITE_CONTA || arquivosNaConta >= LIMITE_ARQUIVOS;
  const visiveis = filtrarMidias(midias, busca);
  const titulos = new Map(respostas.map((r) => [r.id, r.titulo]));

  const fechar = () => {
    setSujo(false);
    editor.fechar();
  };

  const adicionar = (rotulo: string) => (
    <button type="button" onClick={() => editor.abrir("novo")} disabled={cheio} className={btnPrimary} title={cheio ? "A biblioteca está cheia" : undefined}>
      {rotulo}
    </button>
  );

  const modal = (
    <Modal
      open={editor.aberto !== null}
      onClose={fechar}
      title={editor.aberto === "novo" ? cfg.novo : `Editar ${editor.aberto ? ROTULO_TIPO[editor.aberto.tipo].toLowerCase() : ""}`}
      size="lg"
      folha
      confirmarFechar={sujo}
    >
      {editor.aberto === "novo" && <NovoArquivo secao={secao} fechar={fechar} onSujo={setSujo} />}
      {editor.aberto && editor.aberto !== "novo" && <EditorArquivo key={editor.aberto.id} midia={editor.aberto} respostas={respostas} fechar={fechar} onSujo={setSujo} />}
    </Modal>
  );

  if (midias.length === 0) {
    return (
      <>
        <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title={cfg.titulo} />
        {modal}
        <EmptyState
          ilustracao={<Icone midia={{ tipo: cfg.tipos[0], titulo: "" }} />}
          title={cfg.vazio}
          description={cfg.frase}
          action={adicionar(`Adicionar ${secao === "fotos" ? "foto ou vídeo" : cfg.um}`)}
        />
        {cheio && <p className="mt-2 px-4 text-[13px] text-ink-muted">{ERRO_BIBLIOTECA_CHEIA}</p>}
      </>
    );
  }

  const rodape = `${formatarTamanho(usados)} de ${formatarTamanho(LIMITE_CONTA)} usados na conta. ${RODAPE_EXTENSAO[secao]}`;

  return (
    <>
      <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title={cfg.titulo} action={adicionar("Adicionar")} />
      <div className="flex flex-col gap-7">
        {modal}
        <BarraDaLista busca={busca} onBusca={setBusca} placeholder={cfg.busca} />
        {visiveis.length === 0 ? (
          <EmptyState title="Nada encontrado" description={`Nenhum ${cfg.um} com esse nome.`} />
        ) : (
          <Grupo titulo={plural(visiveis.length, cfg.um, cfg.varios)} semPadding rodape={cheio ? ERRO_BIBLIOTECA_CHEIA : rodape}>
            {visiveis.map((m) => {
              const ligada = m.resposta_id ? titulos.get(m.resposta_id) : null;
              return (
                <LinhaItem
                  key={m.id}
                  icone={<Icone midia={m} url={miniaturas[m.path]} />}
                  titulo={m.titulo}
                  detalhe={`${detalheDaMidia(m)}${ligada ? ` · ${ligada}` : ""}`}
                  favorito={fav.favorito(m.id)}
                  onFavorito={() => fav.alternar(m.id)}
                  onAbrir={() => editor.abrir(m)}
                />
              );
            })}
          </Grupo>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Novo arquivo: escolhe, confere, mostra a prévia (ouvir, ver), dá o nome e só então sobe.

function Previa({ tipo, url, nome, tamanho }: { tipo: TipoMidia; url: string | null; nome: string; tamanho?: number }) {
  if (!url) return <p className="text-[15px] text-ink-muted">Não deu para abrir o arquivo agora.</p>;
  if (tipo === "imagem") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={nome} className="max-h-72 w-full rounded-2xl bg-fill object-contain" />;
  }
  if (tipo === "video") return <video controls preload="metadata" src={url} className="max-h-72 w-full rounded-2xl bg-fill" />;
  if (tipo === "audio") return <audio controls preload="metadata" src={url} className="w-full" />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="text-[17px] text-brand-text hover:opacity-80">
      Abrir {nome} ›{tamanho ? <span className="ml-1 text-[13px] text-ink-muted">{formatarTamanho(tamanho)}</span> : null}
    </a>
  );
}

export function NovoArquivo({ secao, fechar, onSujo }: { secao: SecaoArquivo; fechar: () => void; onSujo?: (sujo: boolean) => void }) {
  const cfg = secao === "todos" ? CONFIG_TODOS : CONFIG[secao];
  const router = useRouter();
  const toast = useToast();
  const campo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<{ file: File; ext: string; url: string; duracao: number | null } | null>(null);
  const [titulo, setTitulo] = useState("");
  const [favorito, setFavorito] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    onSujo?.(arquivo !== null || titulo.trim() !== "" || favorito);
  }, [arquivo, titulo, favorito, onSujo]);

  // a prévia usa um link local do arquivo; sai da memória ao trocar ou fechar
  useEffect(() => () => {
    if (arquivo) URL.revokeObjectURL(arquivo.url);
  }, [arquivo]);

  async function escolher(original: File) {
    const conferido = conferirArquivo(original.name, original.type, original.size, cfg.tipos);
    // foto grande ainda pode ficar abaixo do limite depois de reduzida: só recusa o resto
    const fotoParaReduzir = cfg.tipos.includes("imagem") && formatoImagem(original);
    if (!conferido.ok && !(fotoParaReduzir && /passa de/.test(conferido.erro))) {
      toast.error(conferido.erro);
      return;
    }
    setPreparando(true);
    try {
      const file = fotoParaReduzir ? await comprimirImagem(original) : original;
      const final = conferirArquivo(file.name, file.type, file.size, cfg.tipos);
      if (!final.ok) {
        toast.error(final.erro);
        return;
      }
      const tipo = FORMATOS[final.ext].tipo;
      const duracao = tipo === "audio" || tipo === "video" ? await duracaoDoArquivo(file, tipo === "video") : null;
      setArquivo({ file, ext: final.ext, url: URL.createObjectURL(file), duracao });
      setTitulo((t) => t || tituloDoArquivo(original.name));
    } catch (e) {
      toast.error(mensagemDeErro(e, "Não deu para abrir o arquivo."));
    } finally {
      setPreparando(false);
      if (campo.current) campo.current.value = "";
    }
  }

  async function salvar(formData: FormData) {
    if (!arquivo) return;
    const nome = String(formData.get("titulo") ?? "").replace(/\s+/g, " ").trim();
    if (!nome) {
      toast.error("Dê um nome para o arquivo.");
      return;
    }
    setEnviando(true);
    let path: string | null = null;
    try {
      const formato = FORMATOS[arquivo.ext];
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("não autenticado");
      path = caminhoDaMidia(user.id, crypto.randomUUID(), arquivo.ext);
      // vai com o tipo do formato conferido: arquivo sem tipo (gravação .mp4 do celular) chegaria ao
      // Storage como application/octet-stream, que o bucket recusa (o storage-js usa o tipo do próprio arquivo)
      const corpo = new Blob([arquivo.file], { type: formato.mime });
      const { error } = await supabase.storage.from(BUCKET_MIDIAS).upload(path, corpo, { contentType: formato.mime, upsert: false });
      if (error) {
        path = null;
        if (/row-level|policy|unauthorized/i.test(error.message)) throw new Error(ERRO_BIBLIOTECA_CHEIA);
        throw error;
      }
      const r = await registrarMidia({ path, titulo: nome, duracao: arquivo.duracao, favorito: formData.get("favorito") === "on", tipos: cfg.tipos });
      if (!r.ok) throw new Error(r.error);
      path = null;
      toast.success(r.message ?? "Arquivo adicionado.");
      fechar();
      router.refresh();
    } catch (e) {
      toast.error(mensagemDeErro(e, "Não deu para enviar o arquivo."));
      if (path) await descartarEnvio(path).catch(() => {});
    } finally {
      setEnviando(false);
    }
  }

  const entrada = (
    <input
      ref={campo}
      type="file"
      accept={cfg.aceita}
      className="hidden"
      aria-hidden="true"
      tabIndex={-1}
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) void escolher(f);
      }}
    />
  );

  if (!arquivo) {
    return (
      <div className="flex flex-col gap-4">
        {entrada}
        <p className="text-[15px] text-ink-2">{cfg.frase}</p>
        <button type="button" onClick={() => campo.current?.click()} disabled={preparando} className={`${btnPrimary} w-full sm:w-auto sm:self-start`}>
          <RotuloAcao pendente={preparando} ocupado="Abrindo...">
            Escolher arquivo
          </RotuloAcao>
        </button>
      </div>
    );
  }

  const tipo = FORMATOS[arquivo.ext].tipo;
  return (
    <form action={salvar} className="flex flex-col gap-6">
      {entrada}
      <Grupo titulo={tipo === "audio" ? "Ouça antes de salvar" : "Prévia"} rodape={detalheDaMidia({ tipo, tamanho: arquivo.file.size, duracao: arquivo.duracao, origem: "arquivo", mime: FORMATOS[arquivo.ext].mime })}>
        <Previa tipo={tipo} url={arquivo.url} nome={arquivo.file.name} />
        <button type="button" onClick={() => campo.current?.click()} disabled={enviando || preparando} className={`${btnSecondary} self-start`}>
          Trocar arquivo
        </button>
      </Grupo>
      <Grupo rodape={tipo === "documento" ? "O documento chega na conversa com este nome." : undefined}>
        <Field label="Nome">
          <input name="titulo" required autoFocus maxLength={LIMITE_TITULO_MIDIA} value={titulo} onChange={(e) => setTitulo(e.target.value)} className={inputClass} />
        </Field>
        <Interruptor name="favorito" padrao={false} onMudar={setFavorito} titulo="Favorito" ajuda="Aparece na barra acima da caixa do WhatsApp." />
      </Grupo>
      <RodapeDoEditor salvando={enviando} />
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Editar: prévia, nome, mensagem ligada, favorito, duplicar e apagar.

export function EditorArquivo({ midia, respostas, fechar, onSujo }: { midia: Midia; respostas: { id: string; titulo: string }[]; fechar: () => void; onSujo?: (sujo: boolean) => void }) {
  const router = useRouter();
  const salvar = useAction();
  const duplicar = useAction();
  const [titulo, setTitulo] = useState(midia.titulo);
  const [respostaId, setRespostaId] = useState(midia.resposta_id ?? "");
  const [favorito, setFavorito] = useState(!!midia.favorito);
  const [link, setLink] = useState<{ url: string | null; carregando: boolean }>({ url: null, carregando: true });

  useEffect(() => {
    onSujo?.(titulo !== midia.titulo || respostaId !== (midia.resposta_id ?? "") || favorito !== !!midia.favorito);
  }, [titulo, respostaId, favorito, midia.titulo, midia.resposta_id, midia.favorito, onSujo]);

  useEffect(() => {
    let vivo = true;
    linkDaMidia(midia.id)
      .then((r) => vivo && setLink({ url: r.ok ? r.url : null, carregando: false }))
      .catch(() => vivo && setLink({ url: null, carregando: false }));
    return () => {
      vivo = false;
    };
  }, [midia.id]);

  function enviar(formData: FormData) {
    salvar.run(() => salvarMidia(formData), {
      onSuccess: () => {
        fechar();
        router.refresh();
      },
    });
  }

  return (
    <form action={enviar} className="flex flex-col gap-6">
      <input type="hidden" name="id" value={midia.id} />
      <Grupo rodape={detalheDaMidia(midia)}>
        {link.carregando ? <div className="h-12 animate-pulse rounded-2xl bg-fill motion-reduce:animate-none" aria-label="Carregando" /> : <Previa tipo={midia.tipo} url={link.url} nome={midia.nome_arquivo} tamanho={midia.tamanho} />}
      </Grupo>
      <Grupo rodape={midia.tipo === "documento" ? "O documento chega na conversa com este nome." : undefined}>
        <Field label="Nome">
          <input name="titulo" required maxLength={LIMITE_TITULO_MIDIA} value={titulo} onChange={(e) => setTitulo(e.target.value)} className={inputClass} />
        </Field>
        {respostas.length > 0 && (
          <Field label="Mensagem junto" hint="Opcional. Na extensão, o arquivo aparece junto da mensagem.">
            <select name="resposta_id" value={respostaId} onChange={(e) => setRespostaId(e.target.value)} className={inputClass}>
              <option value="">Nenhuma</option>
              {respostas.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.titulo}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Interruptor name="favorito" padrao={!!midia.favorito} onMudar={setFavorito} titulo="Favorito" ajuda="Aparece na barra acima da caixa do WhatsApp." />
      </Grupo>
      <RodapeDoEditor
        salvando={salvar.isPending}
        duplicar={{
          pendente: duplicar.isPending,
          onDuplicar: () =>
            duplicar.run(() => duplicarMidia(midia.id), {
              onSuccess: () => {
                fechar();
                router.refresh();
              },
            }),
        }}
        apagar={{
          titulo: `Apagar “${midia.titulo}”?`,
          descricao: "O arquivo sai do app e da extensão. O que já foi enviado nas conversas continua lá.",
          rotulo: "Apagar arquivo",
          sucesso: "Arquivo apagado.",
          onConfirmar: () => apagarMidia(midia.id),
          onFeito: () => {
            fechar();
            router.refresh();
          },
        }}
      />
    </form>
  );
}
