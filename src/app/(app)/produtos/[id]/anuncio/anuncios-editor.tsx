"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ProdutoAnuncio } from "@/types/domain";
import { LIMITE_DESCRICAO, LIMITE_TITULO, gerarAnuncio } from "@/lib/anuncio";
import type { DadosAnuncio } from "@/lib/anuncio";
import { formatBRL } from "@/lib/format";
import { ESTADOS, LIMITE_ACOMPANHA, LIMITE_DICA, PERGUNTAS_VAZIAS, rotuloDoEstado, type PerguntasIA } from "@/lib/ia-perguntas";
import { useToast } from "@/components/toaster";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { Chip, Grupo, Segmentado } from "@/components/ajustes";
import { IconCheck, IconDuplicar, IconFoto, IconPencil, IconPlus, IconSparkles } from "@/components/icons";
import { RotuloAcao } from "@/components/rotulo-acao";
import { AutoTextarea } from "@/components/auto-textarea";
import { FotoProduto } from "@/components/foto-produto";
import { definirFotosVersao, escreverAnuncioIA, renomearVersaoAnuncio, salvarAnuncio } from "../../anuncio-actions";
import type { FotoComUrl } from "./fotos-section";
import { useEnviarFotos, useLevarFotos } from "./usar-fotos";

interface Texto {
  titulo: string;
  descricao: string;
}

const campo = "block w-full bg-transparent text-ink outline-none placeholder:text-ink-muted/75 disabled:opacity-50";

// O anúncio escrito no lugar em que ele aparece: fotos, título, preço e descrição. Salva sozinho ao
// sair do campo. Embaixo, uma barra que leva uma parte de cada vez para o Marketplace ou o Zap.
export function AnunciosEditor({
  produtoId,
  anuncio,
  padrao,
  dados,
  fotos,
  escolhidasNoBanco,
  maxFotos,
  iaDisponivel,
  iaRestante,
  aoOrganizar,
}: {
  produtoId: string;
  anuncio: ProdutoAnuncio | null; // null = ainda não existe; nasce no primeiro texto salvo
  padrao: string; // nome quando a versão não tem um ("Anúncio #1")
  dados: DadosAnuncio;
  fotos: FotoComUrl[];
  escolhidasNoBanco: string[]; // vazio = todas as fotos do produto
  maxFotos: number;
  iaDisponivel: boolean;
  iaRestante: number | null;
  aoOrganizar: () => void;
}) {
  const toast = useToast();
  const [titulo, setTitulo] = useState(anuncio?.titulo ?? "");
  const [descricao, setDescricao] = useState(anuncio?.descricao ?? "");
  const [vista, setVista] = useState<"escrever" | "ver">("escrever");
  const [feito, setFeito] = useState<Record<Parte, boolean>>(NADA_FEITO);
  const { guardar, estado, naFila, textoAgora, mexeu } = useSalvarSozinho({ produtoId, anuncio, texto: { titulo, descricao } });

  // fotos da versão, na ordem. Sem escolha no banco, valem todas as do produto
  const [escolhidas, setEscolhidas] = useState(escolhidasNoBanco);
  const fotosSalvas = useRef(escolhidasNoBanco);
  const comUrl = fotos.filter((f): f is FotoComUrl & { url: string } => !!f.url);
  const marcadas = escolhidas.filter((id) => comUrl.some((f) => f.id === id));
  const emUso = marcadas.length > 0 ? marcadas : comUrl.map((f) => f.id);

  function mudar(t: Partial<Texto>) {
    mexeu();
    if (t.titulo !== undefined) setTitulo(t.titulo);
    if (t.descricao !== undefined) setDescricao(t.descricao);
    // o que foi copiado antes da mudança já não vale
    setFeito((f) => ({ ...f, titulo: t.titulo === undefined && f.titulo, descricao: t.descricao === undefined && f.descricao }));
  }

  // Texto pronto (IA ou modelo) entra e já fica salvo; se havia texto, dá para voltar atrás.
  // "antes" é o texto de agora, não o da hora do clique: dá para digitar enquanto a IA escreve.
  function usarTexto(novo: Texto) {
    const antes = textoAgora();
    mudar(novo);
    void guardar(novo);
    if (antes.titulo || antes.descricao) {
      toast.success("Texto trocado.", {
        desfazer: () => {
          mudar(antes);
          void guardar(antes);
        },
      });
    }
  }

  function alternarFoto(id: string) {
    const novas = emUso.includes(id) ? emUso.filter((x) => x !== id) : [...emUso, id];
    if (novas.length === 0) {
      toast.error("Deixe pelo menos uma foto no anúncio.");
      return;
    }
    // todas, na ordem do produto, é o padrão: guarda vazio para as fotos novas entrarem sozinhas
    const todas = novas.length === comUrl.length && novas.every((x, i) => x === comUrl[i].id);
    const escolha = todas ? [] : novas;
    setEscolhidas(escolha);
    setFeito((f) => ({ ...f, fotos: false }));
    void naFila(async () => {
      const r = await definirFotosVersao({ id: anuncio!.id, produtoId, fotoIds: escolha }).catch(() => null);
      if (r?.ok) {
        fotosSalvas.current = escolha;
        return;
      }
      // volta ao que está no banco, não ao que a tela mostrava: pode haver outro toque no meio
      toast.error(r?.error ?? "Não deu para mudar as fotos. Confira a internet e tente de novo.");
      setEscolhidas(fotosSalvas.current);
    });
  }

  const temTexto = !!(titulo || descricao);
  const urlsEmUso = emUso.map((id) => comUrl.find((f) => f.id === id)!.url);

  return (
    <>
      <Grupo semPadding>
        <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-4 pr-3">
          <NomeDaVersao produtoId={produtoId} anuncio={anuncio} padrao={padrao} />
          <div className="w-[196px] shrink-0">
            <Segmentado
              rotulo="Modo do anúncio"
              valor={vista}
              opcoes={[
                { valor: "escrever", label: "Escrever" },
                { valor: "ver", label: "Como fica" },
              ]}
              onMudar={setVista}
            />
          </div>
        </div>

        {vista === "ver" ? (
          <ComoFica titulo={titulo} descricao={descricao} preco={dados.precoVarejo} foto={urlsEmUso[0] ?? null} totalFotos={urlsEmUso.length} />
        ) : (
          <>
            <TiraDeFotos
              produtoId={produtoId}
              fotos={comUrl}
              gerais={fotos.filter((f) => f.variacao_id === null).length}
              emUso={emUso}
              maxFotos={maxFotos}
              aoTocar={anuncio ? alternarFoto : aoOrganizar}
              aoOrganizar={aoOrganizar}
            />
            <div className="px-4 pb-4 pt-3 sm:px-5">
              <AutoTextarea
                umaLinha
                aria-label="Título do anúncio"
                value={titulo}
                onChange={(e) => mudar({ titulo: e.target.value })}
                onBlur={() => guardar({ titulo, descricao })}
                placeholder="Título do anúncio"
                className={`${campo} !text-[21px] font-semibold leading-tight tracking-tight sm:!text-[23px]`}
              />
              <div className="mt-1.5 flex items-baseline justify-between gap-3 tabular-nums">
                <span className="text-[17px] font-semibold text-ink">{formatBRL(dados.precoVarejo)}</span>
                <span className={`text-[12px] ${titulo.length > LIMITE_TITULO ? "text-danger" : "text-ink-muted"}`}>
                  {titulo.length} de {LIMITE_TITULO}
                </span>
              </div>
              <AutoTextarea
                aria-label="Descrição do anúncio"
                rows={7}
                value={descricao}
                onChange={(e) => mudar({ descricao: e.target.value })}
                onBlur={() => guardar({ titulo, descricao })}
                placeholder={iaDisponivel ? "Escreva aqui ou toque em Escrever com IA" : "Escreva aqui a descrição"}
                className={`${campo} mt-3 text-[16px] leading-relaxed`}
              />
              <div className="flex min-h-5 items-center justify-between gap-3 text-[12px] tabular-nums text-ink-muted">
                <span aria-live="polite">{estado === "salvando" ? "Salvando..." : estado === "salvo" ? "Salvo" : estado === "erro" ? "Não salvou" : ""}</span>
                {descricao.length > LIMITE_DESCRICAO * 0.8 && (
                  <span className={descricao.length > LIMITE_DESCRICAO ? "text-danger" : ""}>
                    {descricao.length} de {LIMITE_DESCRICAO}
                  </span>
                )}
              </div>
            </div>
            <Escrever produtoId={produtoId} dados={dados} temTexto={temTexto} iaDisponivel={iaDisponivel} iaRestante={iaRestante} usar={usarTexto} />
          </>
        )}
      </Grupo>

      {temTexto && (
        <BarraDeLevar
          texto={{ titulo, descricao }}
          fotos={urlsEmUso}
          nomeProduto={dados.nome}
          feito={feito}
          setFeito={setFeito}
          aoCopiar={() => guardar({ titulo, descricao })}
        />
      )}
    </>
  );
}

// Salva o texto sem botão: um instante depois de parar de digitar, ao sair do campo, ao sair da tela e
// quando o app vai para o fundo. Um salvamento de cada vez,
// na ordem, para o primeiro texto não criar duas versões e o mais novo sempre ganhar.
function useSalvarSozinho({ produtoId, anuncio, texto }: { produtoId: string; anuncio: ProdutoAnuncio | null; texto: Texto }) {
  const toast = useToast();
  const router = useRouter();
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const agora = useRef(texto);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const id = useRef(anuncio?.id ?? null);
  const salvo = useRef<Texto>({ titulo: anuncio?.titulo ?? "", descricao: anuncio?.descricao ?? "" });

  function naFila(fazer: () => Promise<void>) {
    fila.current = fila.current.then(fazer).catch(() => {
      toast.error("Não salvou. Confira a internet e tente de novo.");
      setEstado("erro");
      // a resposta pode ter se perdido com o anúncio já criado: relê para achar o id dele
      if (!id.current) router.refresh();
    });
    return fila.current;
  }

  function guardar(t: Texto) {
    // a comparação fica dentro da fila: com um salvamento no meio, "salvo" ainda é o texto antigo
    return naFila(async () => {
      if (t.titulo === salvo.current.titulo && t.descricao === salvo.current.descricao) return;
      setEstado("salvando");
      const r = await salvarAnuncio({ id: id.current, produtoId, variacaoId: anuncio?.variacao_id ?? null, ...t });
      if (!r.ok) {
        toast.error(r.error);
        setEstado("erro");
        if (!id.current) router.refresh();
        return;
      }
      id.current = r.id ?? id.current;
      salvo.current = t;
      // digitou mais enquanto salvava: só diz "Salvo" quando o último texto estiver guardado
      setEstado(agora.current.titulo === t.titulo && agora.current.descricao === t.descricao ? "salvo" : "");
    });
  }

  const ultimo = useRef(() => {});
  useEffect(() => {
    agora.current = texto;
    ultimo.current = () => void guardar(texto);
  });
  const { titulo, descricao } = texto;
  useEffect(() => {
    const espera = setTimeout(() => ultimo.current(), 1200);
    return () => clearTimeout(espera);
  }, [titulo, descricao]);
  // anúncio que só apareceu ao reler a tela: passa a ser este, e o texto da tela é guardado nele
  const idLido = anuncio?.id;
  useEffect(() => {
    if (!idLido || id.current) return;
    id.current = idLido;
    ultimo.current();
  }, [idLido]);
  // no celular, trocar de app no meio da frase ou usar o Voltar não tira o foco do campo
  useEffect(() => {
    const esconder = () => document.visibilityState === "hidden" && ultimo.current();
    document.addEventListener("visibilitychange", esconder);
    return () => {
      document.removeEventListener("visibilitychange", esconder);
      ultimo.current();
    };
  }, []);

  return { guardar, estado, naFila, textoAgora: () => agora.current, mexeu: () => setEstado("") };
}

// O nome da versão se edita ali mesmo, no topo do anúncio.
function NomeDaVersao({ produtoId, anuncio, padrao }: { produtoId: string; anuncio: ProdutoAnuncio | null; padrao: string }) {
  const toast = useToast();
  const [nome, setNome] = useState(anuncio?.rotulo ?? "");
  const [, startTransition] = useTransition();
  if (!anuncio) return <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{padrao}</span>;

  function salvar() {
    if (nome.trim() === (anuncio!.rotulo ?? "")) return;
    startTransition(async () => {
      const r = await renomearVersaoAnuncio({ id: anuncio!.id, produtoId, rotulo: nome }).catch(() => null);
      if (!r?.ok) toast.error(r?.error ?? "Não deu para mudar o nome. Tente de novo.");
    });
  }
  return (
    <label className="flex min-w-0 flex-1 cursor-text items-center gap-1.5">
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        maxLength={40}
        placeholder={padrao}
        aria-label="Nome da versão"
        className="min-w-0 max-w-full text-ellipsis bg-transparent text-[15px] font-semibold text-ink outline-none [field-sizing:content] placeholder:text-ink"
      />
      <IconPencil width={14} height={14} className="shrink-0 text-ink-muted" />
    </label>
  );
}

// Tocar numa foto põe ou tira do anúncio; o número é a ordem. Enviar é aqui mesmo; trocar a ordem do
// produto, apagar e baixar uma a uma ficam em Organizar.
function TiraDeFotos({
  produtoId,
  fotos,
  gerais,
  emUso,
  maxFotos,
  aoTocar,
  aoOrganizar,
}: {
  produtoId: string;
  fotos: (FotoComUrl & { url: string })[];
  gerais: number;
  emUso: string[];
  maxFotos: number;
  aoTocar: (id: string) => void;
  aoOrganizar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const { enviando, enviar } = useEnviarFotos({ produtoId, variacaoId: null, total: gerais, maxFotos });
  return (
    <div className="px-4 pt-4 sm:px-5">
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(112px,1fr))]">
        {fotos.map((f) => {
          const posicao = emUso.indexOf(f.id);
          const usada = posicao >= 0;
          return (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => aoTocar(f.id)}
                aria-pressed={usada}
                aria-label={usada ? `Foto ${posicao + 1} do anúncio, tocar para tirar` : "Pôr esta foto no anúncio"}
                className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-fill transition active:scale-[0.97]"
              >
                <span className={`block h-full w-full transition ${usada ? "" : "opacity-35 grayscale"}`}>
                  <FotoProduto url={f.url} tamanho="cheia" />
                </span>
                {usada && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-2 text-[12px] font-bold tabular-nums text-on-brand">
                    {posicao === 0 ? "Capa" : posicao + 1}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {gerais < maxFotos && (
          <li>
            <button
              type="button"
              onClick={() => entrada.current?.click()}
              disabled={!!enviando}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] border-dashed border-line-strong text-[13px] text-ink-muted transition hover:border-brand hover:text-brand-text disabled:opacity-50"
            >
              {enviando ? (
                `${enviando.atual} de ${enviando.total}...`
              ) : (
                <>
                  {fotos.length ? <IconPlus /> : <IconFoto width={24} height={24} />}
                  Adicionar
                </>
              )}
            </button>
          </li>
        )}
      </ul>
      {fotos.length > 0 && (
        <button type="button" onClick={aoOrganizar} className="-ml-2 mt-1 rounded-lg px-2 py-1.5 text-[14px] font-medium text-brand-text hover:underline">
          Organizar fotos
        </button>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        multiple
        onChange={async (e) => {
          const alvo = e.currentTarget;
          await enviar(alvo.files);
          alvo.value = "";
        }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
}

// O anúncio como o cliente vê
function ComoFica({ titulo, descricao, preco, foto, totalFotos }: { titulo: string; descricao: string; preco: number; foto: string | null; totalFotos: number }) {
  return (
    <div className="flex justify-center px-4 py-7">
      <div className="w-full max-w-[300px] overflow-hidden rounded-3xl bg-canvas ring-1 ring-line">
        <div className="relative aspect-square">
          <FotoProduto url={foto} tamanho="cheia" />
          {totalFotos > 1 && (
            <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">1 de {totalFotos}</span>
          )}
        </div>
        <div className="px-4 pb-5 pt-3.5">
          <p className="break-words text-[18px] font-semibold leading-tight tracking-tight text-ink">{titulo || "Sem título"}</p>
          <p className="mt-1 text-[17px] tabular-nums text-ink">{formatBRL(preco)}</p>
          <p className="mt-2.5 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-2">{descricao || "Sem descrição"}</p>
        </div>
      </div>
    </div>
  );
}

const CURTO_ESTADO: Record<string, string> = { usado_bom: "Usado", usado_marcas: "Com marcas de uso" };
const GARANTIA = "Tem garantia.";

// O que a pessoa marca aqui vira fato no texto; o que fica em branco a IA não inventa.
function Escrever({
  produtoId,
  dados,
  temTexto,
  iaDisponivel,
  iaRestante,
  usar,
}: {
  produtoId: string;
  dados: DadosAnuncio;
  temTexto: boolean;
  iaDisponivel: boolean;
  iaRestante: number | null;
  usar: (t: Texto) => void;
}) {
  const toast = useToast();
  const [escrevendo, startTransition] = useTransition();
  const [p, setP] = useState<PerguntasIA>(PERGUNTAS_VAZIAS);
  const [garantia, setGarantia] = useState(false);
  const [aberto, setAberto] = useState({ acompanha: false, ficha: false });
  const [estilo, setEstilo] = useState(0);

  const entrego = p.entrega === "entrega" || p.entrega === "ambos";
  const retirada = p.entrega === "retirada" || p.entrega === "ambos";
  const entrega = (e: boolean, r: boolean) => setP({ ...p, entrega: e && r ? "ambos" : e ? "entrega" : r ? "retirada" : "" });

  function comIA() {
    const dica = garantia ? `${GARANTIA}\n${p.dica}`.trim().slice(0, LIMITE_DICA) : p.dica;
    startTransition(async () => {
      try {
        const r = await escreverAnuncioIA({ produtoId, perguntas: { ...p, dica } });
        if (!r.ok) toast.error(r.error);
        else usar({ titulo: r.titulo, descricao: r.descricao });
      } catch {
        toast.error("A IA não conseguiu escrever agora. Tente de novo.");
      }
    });
  }

  function semIA() {
    usar(gerarAnuncio(dados, { estilo, estado: rotuloDoEstado(p.estado) }));
    setEstilo((e) => e + 1);
  }

  const acabou = iaRestante === 0;
  return (
    <div className="border-t border-line px-4 py-4 sm:px-5">
      <div className="flex flex-wrap gap-2">
        {ESTADOS.map((e) => (
          <Chip key={e.id} ativo={p.estado === e.id} onClick={() => setP({ ...p, estado: p.estado === e.id ? "" : e.id })}>
            {CURTO_ESTADO[e.id] ?? e.curto}
          </Chip>
        ))}
        {iaDisponivel && (
          <>
            <Chip ativo={entrego} onClick={() => entrega(!entrego, retirada)}>
              Entrego
            </Chip>
            <Chip ativo={retirada} onClick={() => entrega(entrego, !retirada)}>
              Retirada
            </Chip>
            <Chip ativo={garantia} onClick={() => setGarantia(!garantia)}>
              Com garantia
            </Chip>
            <Chip ativo={aberto.acompanha || !!p.acompanha} onClick={() => setAberto({ ...aberto, acompanha: !aberto.acompanha })}>
              O que acompanha
            </Chip>
            <Chip ativo={aberto.ficha || !!p.dica} onClick={() => setAberto({ ...aberto, ficha: !aberto.ficha })}>
              Colar ficha
            </Chip>
          </>
        )}
      </div>

      {aberto.acompanha && (
        <AutoTextarea
          umaLinha
          autoFocus
          aria-label="O que acompanha"
          value={p.acompanha}
          onChange={(e) => setP({ ...p, acompanha: e.target.value })}
          maxLength={LIMITE_ACOMPANHA}
          placeholder="Caixa, cabo, manual..."
          className={`${campo} mt-3 border-t border-line pt-3 text-[16px]`}
        />
      )}
      {aberto.ficha && (
        <AutoTextarea
          autoFocus
          aria-label="Ficha do produto"
          rows={3}
          value={p.dica}
          onChange={(e) => setP({ ...p, dica: e.target.value })}
          maxLength={LIMITE_DICA}
          placeholder="Cole a ficha do fornecedor ou conte: material, medidas, pra que serve."
          className={`${campo} mt-3 border-t border-line pt-3 text-[16px] leading-relaxed`}
        />
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={iaDisponivel ? comIA : semIA}
          disabled={escrevendo || (iaDisponivel && acabou)}
          className={`${temTexto ? btnSecondary : btnPrimary} max-sm:w-full`}
        >
          <IconSparkles width={16} height={16} />
          <RotuloAcao pendente={escrevendo} ocupado="Escrevendo...">
            {iaDisponivel ? (temTexto ? "Escrever de novo" : "Escrever com IA") : temTexto ? "Gerar outro texto" : "Gerar texto"}
          </RotuloAcao>
        </button>
        {iaDisponivel && (
          <button type="button" onClick={semIA} disabled={escrevendo} className="text-[14px] font-medium text-brand-text hover:underline disabled:opacity-50">
            Usar um modelo, sem IA
          </button>
        )}
        {iaDisponivel && iaRestante !== null && (
          <span className="ml-auto text-[13px] tabular-nums text-ink-muted">
            {acabou ? "Acabaram as escritas do mês" : iaRestante === 1 ? "Resta 1 neste mês" : `Restam ${iaRestante} neste mês`}
          </span>
        )}
      </div>
    </div>
  );
}

type Parte = "titulo" | "descricao" | "fotos";
const NADA_FEITO: Record<Parte, boolean> = { titulo: false, descricao: false, fotos: false };
const PARTES: Record<Parte, { nome: string; acao: string; Icone: typeof IconDuplicar }> = {
  titulo: { nome: "Título", acao: "Copiar título", Icone: IconDuplicar },
  descricao: { nome: "Descrição", acao: "Copiar descrição", Icone: IconDuplicar },
  fotos: { nome: "Fotos", acao: "Levar fotos", Icone: IconFoto },
};

// Leva o anúncio na ordem de colar no Marketplace: um botão só, que avança para a parte seguinte.
// Fixa acima da barra de abas no celular; no computador acompanha a rolagem.
function BarraDeLevar({
  texto,
  fotos,
  nomeProduto,
  feito,
  setFeito,
  aoCopiar,
}: {
  texto: Texto;
  fotos: string[];
  nomeProduto: string;
  feito: Record<Parte, boolean>;
  setFeito: (f: Record<Parte, boolean>) => void;
  aoCopiar: () => void;
}) {
  const toast = useToast();
  const { levando, levar } = useLevarFotos();
  const partes = (["titulo", "descricao", "fotos"] as const).filter((x) => (x === "fotos" ? fotos.length > 0 : !!texto[x]));
  const proxima = partes.find((x) => !feito[x]);

  async function copiar(conteudo: string) {
    try {
      await navigator.clipboard.writeText(conteudo);
      aoCopiar();
      return true;
    } catch {
      toast.error("Não foi possível copiar.");
      return false;
    }
  }

  async function fazer(x: Parte, base = feito) {
    const deu = x === "fotos" ? await levar(fotos, nomeProduto) : await copiar(texto[x]);
    if (deu) setFeito({ ...base, [x]: true });
  }

  const { acao, Icone } = proxima ? PARTES[proxima] : { acao: "Copiar de novo", Icone: IconDuplicar };
  return (
    <div className="fixed inset-x-3 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4.75rem)] z-30 lg:sticky lg:inset-x-auto lg:bottom-4 lg:mt-4">
      <div className="glass flex flex-col gap-2 rounded-[20px] p-2.5 shadow-xl shadow-black/15 ring-1 ring-line sm:flex-row sm:items-center sm:gap-4 sm:pl-4">
        <div className="flex flex-1 items-center justify-between gap-3 px-1 text-[13px] sm:justify-start sm:gap-5 sm:px-0 sm:text-[14px]">
          {partes.map((x) => {
            const P = PARTES[x];
            return (
              <button
                key={x}
                type="button"
                onClick={() => fazer(x)}
                disabled={levando}
                aria-label={feito[x] ? `${P.acao}, feito` : P.acao}
                className={`flex items-center gap-1.5 py-0.5 transition ${feito[x] ? "font-semibold text-positive" : "text-ink-muted hover:text-ink"}`}
              >
                {feito[x] ? <IconCheck width={16} height={16} /> : <P.Icone width={16} height={16} />}
                {P.nome}
              </button>
            );
          })}
          {texto.titulo && texto.descricao && (
            <button
              type="button"
              onClick={async () => {
                if (await copiar(`${texto.titulo}\n\n${texto.descricao}`)) toast.success("Título e descrição copiados juntos.");
              }}
              className="py-0.5 text-ink-muted transition hover:text-ink"
            >
              Copiar tudo
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => (proxima ? fazer(proxima) : fazer(partes[0], NADA_FEITO))}
          disabled={levando}
          className={`${btnPrimary} w-full py-3 sm:w-auto sm:min-w-[190px]`}
        >
          <Icone width={17} height={17} />
          {levando ? "Preparando..." : acao}
        </button>
      </div>
    </div>
  );
}
