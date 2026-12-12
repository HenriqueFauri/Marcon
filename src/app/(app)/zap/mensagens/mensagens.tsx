"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Grupo, Interruptor, LinhaInfo } from "@/components/ajustes";
import { IconMensagem } from "@/components/icons";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { EmptyState, Field, PageHeader, btnGhost, btnPrimary, btnSecondary, btnSmallNeutro, inputClass } from "@/components/ui";
import { ROTULO_TIPO, type TipoMidia } from "@/lib/midias";
import {
  LIMITE_ATALHO,
  LIMITE_RESPOSTAS,
  LIMITE_TEXTO,
  LIMITE_TITULO,
  VARIAVEIS,
  filtrarRespostas,
  normalizarAtalho,
  preencherVariaveis,
  variaveisSemValor,
  type DadosDaConta,
  type RespostaPronta,
} from "@/lib/respostas";
import { assinaturaDaOrdem, ordemVisivel, type OrdemLocal } from "@/lib/itens-whatsapp";
import { apagarResposta, criarExemplos, duplicarResposta, reordenarRespostas, salvarResposta } from "../actions";
import { BarraDaLista, LinhaItem, Quadro, RodapeDoEditor, Setas, plural, useEditorNaUrl, useFavoritos } from "../pecas";

export type Mensagem = RespostaPronta & { favorito: boolean };

function lista(rotulos: string[]) {
  if (rotulos.length <= 1) return rotulos.join("");
  return `${rotulos.slice(0, -1).join(", ")} e ${rotulos[rotulos.length - 1]}`;
}

export type ArquivoLigado = { id: string; tipo: TipoMidia; titulo: string };

export function Mensagens({
  mensagens,
  dados,
  inicial,
  arquivosPorMensagem = {},
  guardados = [],
}: {
  mensagens: Mensagem[];
  dados: DadosDaConta;
  inicial: Mensagem | "nova" | null;
  arquivosPorMensagem?: Record<string, ArquivoLigado[]>;
  // mensagens fora do plano grátis (0088): selo Guardado
  guardados?: string[];
}) {
  const router = useRouter();
  const exemplos = useAction();
  const ordemAcao = useAction();
  const [busca, setBusca] = useState("");
  const [organizando, setOrganizando] = useState(false);
  const [sujo, setSujo] = useState(false);
  // ordem mudada aqui, até o servidor devolver a lista nova
  const [ordemLocal, setOrdemLocal] = useState<OrdemLocal | null>(null);
  const editor = useEditorNaUrl<Mensagem | "nova">(inicial);
  const fav = useFavoritos("mensagem", mensagens);

  const fechar = () => {
    setSujo(false);
    editor.fechar();
  };

  const ordenadas = ordemVisivel(mensagens, ordemLocal);
  const visiveis = organizando ? ordenadas : filtrarRespostas(ordenadas, busca);
  const cheio = mensagens.length >= LIMITE_RESPOSTAS;

  function mover(i: number, delta: -1 | 1) {
    const j = i + delta;
    if (j < 0 || j >= ordenadas.length) return;
    const nova = ordenadas.map((m) => m.id);
    [nova[i], nova[j]] = [nova[j], nova[i]];
    setOrdemLocal({ de: assinaturaDaOrdem(mensagens), ids: nova });
    ordemAcao.run(() => reordenarRespostas(nova), { onSuccess: () => router.refresh(), onError: () => setOrdemLocal(null) });
  }

  const adicionar = (
    <button type="button" onClick={() => editor.abrir("nova")} disabled={cheio} className={btnPrimary} title={cheio ? `Limite de ${LIMITE_RESPOSTAS} mensagens` : undefined}>
      Adicionar
    </button>
  );

  const modal = (
    <Modal open={editor.aberto !== null} onClose={fechar} title={editor.aberto === "nova" ? "Nova mensagem" : "Editar mensagem"} size="lg" folha confirmarFechar={sujo}>
      {editor.aberto !== null && (
        <EditorMensagem
          key={editor.aberto === "nova" ? "nova" : editor.aberto.id}
          mensagem={editor.aberto === "nova" ? null : editor.aberto}
          dados={dados}
          arquivosLigados={editor.aberto === "nova" ? undefined : arquivosPorMensagem[editor.aberto.id]}
          fechar={fechar}
          onSujo={setSujo}
        />
      )}
    </Modal>
  );

  if (mensagens.length === 0) {
    return (
      <>
        <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title="Mensagens" />
        {modal}
        <EmptyState
          ilustracao={
            <Quadro tom="bg-tile-warning text-on-tile-warning">
              <IconMensagem width={22} height={22} />
            </Quadro>
          }
          title="Nenhuma mensagem ainda"
          description="Pix, entrega e saudação prontos para colar."
          action={
            <>
              <button type="button" onClick={() => editor.abrir("nova")} className={btnPrimary}>
                Adicionar mensagem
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

  return (
    <>
      <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title="Mensagens" action={adicionar} />
      <div className="flex flex-col gap-7">
        {modal}
        <BarraDaLista busca={busca} onBusca={setBusca} placeholder="Buscar mensagem" />
      {visiveis.length === 0 ? (
        <EmptyState title="Nada encontrado" description="Nenhuma mensagem com esse nome, texto ou atalho." />
      ) : (
        <Grupo
          titulo={organizando ? "Organizar" : plural(visiveis.length, "mensagem", "mensagens")}
          semPadding
          rodape={cheio ? `Limite de ${LIMITE_RESPOSTAS} mensagens. Apague uma para criar outra.` : undefined}
        >
          {visiveis.map((m, i) => {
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
                favorito={fav.favorito(m.id)}
                guardado={guardados.includes(m.id)}
                onFavorito={organizando ? undefined : () => fav.alternar(m.id)}
                onAbrir={() => editor.abrir(m)}
                fim={organizando ? <Setas nome={m.titulo} i={i} total={visiveis.length} desligado={ordemAcao.isPending} mover={mover} /> : undefined}
              />
            );
          })}
        </Grupo>
      )}
      {mensagens.length > 1 && !busca && (
        <button type="button" onClick={() => setOrganizando((o) => !o)} className={`${btnGhost} self-start`}>
          {organizando ? "Pronto" : "Organizar"}
        </button>
      )}
      </div>
    </>
  );
}

export function EditorMensagem({
  mensagem,
  dados,
  arquivosLigados,
  fechar,
  onSujo,
}: {
  mensagem: Mensagem | null;
  dados: DadosDaConta;
  arquivosLigados?: ArquivoLigado[];
  fechar: () => void;
  onSujo?: (sujo: boolean) => void;
}) {
  const router = useRouter();
  const salvar = useAction();
  const duplicar = useAction();
  const [titulo, setTitulo] = useState(mensagem?.titulo ?? "");
  const [atalho, setAtalho] = useState(mensagem?.atalho ?? "");
  const [texto, setTexto] = useState(mensagem?.texto ?? "");
  const [favorito, setFavorito] = useState(!!mensagem?.favorito);
  const caixa = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    onSujo?.(
      titulo !== (mensagem?.titulo ?? "") ||
        atalho !== (mensagem?.atalho ?? "") ||
        texto !== (mensagem?.texto ?? "") ||
        favorito !== !!mensagem?.favorito,
    );
  }, [titulo, atalho, texto, favorito, mensagem, onSujo]);

  const previa = preencherVariaveis(texto, dados);
  const semValor = variaveisSemValor(texto, dados).map((c) => VARIAVEIS.find((v) => v.chave === c)!.rotulo);

  function inserirVariavel(chave: string) {
    const el = caixa.current;
    const ini = el?.selectionStart ?? texto.length;
    const fim = el?.selectionEnd ?? texto.length;
    // espaço antes quando a variável cairia colada numa palavra ("Pix.{telefone}")
    const marca = `${ini > 0 && !/\s/.test(texto[ini - 1]) ? " " : ""}{${chave}}`;
    setTexto((texto.slice(0, ini) + marca + texto.slice(fim)).slice(0, LIMITE_TEXTO));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + marca.length, ini + marca.length);
    });
  }

  function enviar(formData: FormData) {
    salvar.run(() => salvarResposta(formData), {
      onSuccess: () => {
        fechar();
        router.refresh();
      },
    });
  }

  return (
    <form action={enviar} className="flex flex-col gap-6">
      {mensagem && <input type="hidden" name="id" value={mensagem.id} />}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <Grupo>
          <Field label="Nome">
            <input name="titulo" required maxLength={LIMITE_TITULO} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex: Pix, Entrega, Saudação" className={inputClass} />
          </Field>
          <Field label="Texto" hint={`${texto.length} de ${LIMITE_TEXTO}`}>
            <textarea
              ref={caixa}
              name="texto"
              required
              rows={5}
              maxLength={LIMITE_TEXTO}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Oi! Aqui é da {negocio}. Como posso te ajudar?"
              className={`${inputClass} min-h-32 resize-y leading-snug`}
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

        <div className="lg:col-start-2 lg:row-span-2">
          <Grupo
            titulo="Prévia"
            rodape={
              semValor.length > 0 ? (
                <>
                  {previa ? "" : "Com os dados de hoje, o texto fica vazio. "}A conta não tem {lista(semValor)}:{" "}
                  {semValor.length === 1 ? "a linha com esse dado some" : "as linhas com esses dados somem"} do texto. Preencha em{" "}
                  <Link href="/configuracoes/loja" className="text-brand-text hover:opacity-80">
                    Configurações
                  </Link>
                  {semValor.includes("Link da vitrine") ? " ou ligue a Vitrine" : ""}.
                </>
              ) : undefined
            }
          >
            <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-ink">{previa || <span className="text-ink-muted">Nada</span>}</p>
          </Grupo>
        </div>

        <Grupo className="lg:col-start-1">
          <Field label="Atalho">
            <div className="flex items-center gap-1 rounded-xl border border-transparent bg-fill pl-3.5 transition focus-within:border-brand focus-within:bg-surface focus-within:ring-4 focus-within:ring-brand/15">
              <span className="text-[15px] text-ink-muted" aria-hidden="true">
                /
              </span>
              <input
                name="atalho"
                value={atalho}
                maxLength={LIMITE_ATALHO + 1}
                onChange={(e) => setAtalho(normalizarAtalho(e.target.value))}
                placeholder="pix"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Atalho"
                className="w-full min-w-0 border-0 bg-transparent py-2.5 pr-3.5 text-[15px] text-ink outline-none placeholder:text-ink-muted"
              />
            </div>
          </Field>
          <Interruptor name="favorito" padrao={!!mensagem?.favorito} onMudar={setFavorito} titulo="Favorito" />
        </Grupo>
      </div>

      {arquivosLigados && arquivosLigados.length > 0 && (
        <Grupo titulo="Arquivos junto" semPadding rodape="Para mudar, abra o arquivo e escolha a mensagem.">
          {arquivosLigados.map((a) => (
            <LinhaInfo key={a.id} rotulo={a.titulo} valor={ROTULO_TIPO[a.tipo]} />
          ))}
        </Grupo>
      )}

      <RodapeDoEditor
        salvando={salvar.isPending}
        duplicar={
          mensagem
            ? {
                pendente: duplicar.isPending,
                // a cópia aparece na lista como "Nome (cópia)"
                onDuplicar: () =>
                  duplicar.run(() => duplicarResposta(mensagem.id), {
                    onSuccess: () => {
                      fechar();
                      router.refresh();
                    },
                  }),
              }
            : undefined
        }
        apagar={
          mensagem
            ? {
                titulo: `Apagar “${mensagem.titulo}”?`,
                descricao: "A mensagem sai do app e da extensão.",
                rotulo: "Apagar mensagem",
                sucesso: "Mensagem apagada.",
                onConfirmar: () => apagarResposta(mensagem.id),
                onFeito: () => {
                  fechar();
                  router.refresh();
                },
              }
            : undefined
        }
      />
    </form>
  );
}
