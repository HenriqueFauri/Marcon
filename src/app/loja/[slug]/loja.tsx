"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { Modal } from "@/components/modal";
import { IconChevronLeft, IconChevronRight, IconPlus, IconSearch, IconX } from "@/components/icons";
import { formatBRL } from "@/lib/format";
import {
  calcularParcela,
  coresDaLoja,
  fundoEscuro,
  normalizarParcelamento,
  tokensDaLoja,
  descontoDoCupom,
  rotuloDoCupom,
  type Cupom,
  type TaxaParcela,
  linkDoWhatsapp,
  mensagemDoPedido,
  rotuloDoFrete,
  totalDoPedido,
  type ItemDoPedido,
  type Vitrine,
  type VitrineProduto,
  type VitrineVariacao,
  type DadosDaPrevia,
  PREVIA_DADOS,
  PREVIA_PRONTA,
  aplicarPrevia,
  gerarCodigoDoPedido,
} from "@/lib/vitrine";
import { normalizarPagina, type Pagina, type SecaoMovel } from "@/lib/vitrine-pagina";
import { Diferenciais, SobreALoja } from "./secoes";
import { classeDaFonte } from "@/lib/vitrine-fontes";
import { VARIAVEIS_DE_FONTE } from "../fontes";
import { registrarEvento, registrarPedido, validarCupom } from "./actions";

// o carrinho guarda só a chave e a quantidade: nome, preço e foto vêm sempre da loja atual,
// então preço mudado vale na hora e item que sumiu ou esgotou sai sozinho
interface ItemSalvo {
  chave: string;
  quantidade: number;
}

interface LinhaDoCarrinho extends ItemDoPedido {
  chave: string;
  foto: string | null;
}

const BOTAO_DA_LOJA =
  "inline-flex items-center justify-center rounded-full bg-[var(--loja-botao)] px-5 py-3 text-[15px] font-semibold text-[var(--loja-botao-texto)] shadow-sm transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

type Ordem = "recentes" | "menor" | "maior";

const ORDENS: { valor: Ordem; label: string }[] = [
  { valor: "recentes", label: "Mais recentes" },
  { valor: "menor", label: "Menor preço" },
  { valor: "maior", label: "Maior preço" },
];

const SEM_BARRA = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const chaveDe = (produtoId: string, variacaoId: string | null) => `${produtoId}:${variacaoId ?? ""}`;

function precoInicial(p: VitrineProduto) {
  const disponiveis = p.variacoes.filter((v) => !v.esgotado);
  const base = p.tem_variacoes && p.variacoes.length > 0 ? (disponiveis.length > 0 ? disponiveis : p.variacoes) : null;
  const precos = base ? base.map((v) => Number(v.preco)) : [Number(p.preco)];
  return { menor: Math.min(...precos), varia: Math.min(...precos) !== Math.max(...precos) };
}

// fotos da variação escolhida primeiro, depois as do produto; sem nenhuma, qualquer foto
function fotosDe(p: VitrineProduto, variacaoId: string | null) {
  const daVariacao = variacaoId ? p.fotos.filter((f) => f.variacaoId === variacaoId) : [];
  const doProduto = p.fotos.filter((f) => f.variacaoId === null);
  const juntas = [...daVariacao, ...doProduto];
  return juntas.length > 0 ? juntas : p.fotos.slice(0, 1);
}

function lerItensSalvos(bruto: unknown): ItemSalvo[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((i) =>
    i && typeof i.chave === "string" && Number.isInteger(i.quantidade) && i.quantidade > 0
      ? [{ chave: i.chave, quantidade: Math.min(i.quantidade, 99) }]
      : [],
  );
}

// Métricas sem inflar: guarda no aparelho o que já foi contado. Visita e produto aberto contam uma
// vez por dia; pedido conta uma vez por carrinho (tocar de novo em "Enviar" com o mesmo pedido não soma).
// Sem storage (aba privada bloqueada), não conta: melhor faltar do que sobrar.
function hojeLocal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function contarSeNovo(chave: string, valor: string) {
  try {
    if (localStorage.getItem(chave) === valor) return false;
    localStorage.setItem(chave, valor);
    return true;
  } catch {
    return false;
  }
}

// previa: a loja aberta no iframe de Personalizar. Mostra o que ainda não foi salvo (recebe do
// formulário por postMessage), não conta métricas, não guarda carrinho e não envia pedido.
export function Loja({ slug, vitrine: salva, previa = false }: { slug: string; vitrine: Vitrine; previa?: boolean }) {
  const [ajuste, setAjuste] = useState<DadosDaPrevia | null>(null);
  const vitrine = ajuste ? aplicarPrevia(salva, ajuste) : salva;
  const { loja } = vitrine;
  const produtos = salva.produtos; // a prévia muda só a aparência, nunca os produtos
  const chaveStorage = `marcon-loja-${slug}`;
  const [itens, setItens] = useState<ItemSalvo[]>([]);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<Ordem>("recentes");
  const [aberto, setAberto] = useState<VitrineProduto | null>(null);
  const [verCarrinho, setVerCarrinho] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [modo, setModo] = useState<"entrega" | "retirada">(loja.entrega === "retirada" ? "retirada" : "entrega");
  const [endereco, setEndereco] = useState("");
  const [pagamento, setPagamento] = useState("");
  // "" = ainda não escolheu, "outra" = região fora da lista (vale o frete fixo), senão o id da região
  const [regiaoId, setRegiaoId] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ultimoPedido, setUltimoPedido] = useState<{ codigo: string; token: string } | null>(null);
  const [cupom, setCupom] = useState<Cupom | null>(null);
  const [codigoCupom, setCodigoCupom] = useState("");
  const [erroCupom, setErroCupom] = useState<string | null>(null);
  const [validandoCupom, setValidandoCupom] = useState(false);
  const timerAviso = useRef<ReturnType<typeof setTimeout> | null>(null);

  const porId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);

  // carrinho salvo no aparelho e produto aberto pelo link (?p=id); só no navegador, depois da hidratação
  useEffect(() => {
    if (previa) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o storage só no navegador
      setItens(lerItensSalvos(JSON.parse(localStorage.getItem(chaveStorage) ?? "[]")));
    } catch {}
    if (contarSeNovo(`marcon-visita-${slug}`, hojeLocal())) void registrarEvento(slug, "visita");
    const id = new URLSearchParams(window.location.search).get("p");
    const produto = id ? porId.get(id) : undefined;
    if (produto) {
      setAberto(produto);
      if (contarSeNovo(`marcon-produto-${produto.id}`, hojeLocal())) void registrarEvento(slug, "produto", produto.id);
    }
  }, [chaveStorage, porId, slug, previa]);
  useEffect(() => {
    if (previa) return;
    try {
      const salvo = JSON.parse(localStorage.getItem(`marcon-ultimo-pedido-${slug}`) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o storage só no navegador
      if (salvo && typeof salvo.codigo === "string" && typeof salvo.token === "string") setUltimoPedido(salvo);
    } catch {}
  }, [slug, previa]);
  useEffect(() => {
    if (previa) return;
    try {
      localStorage.setItem(chaveStorage, JSON.stringify(itens));
    } catch {}
  }, [itens, chaveStorage, previa]);

  // prévia: avisa o formulário que está pronta e passa a seguir o que ele mandar
  useEffect(() => {
    if (!previa || window.parent === window) return;
    function receber(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.data?.tipo !== PREVIA_DADOS) return;
      setAjuste(e.data.dados as DadosDaPrevia);
    }
    window.addEventListener("message", receber);
    window.parent.postMessage({ tipo: PREVIA_PRONTA }, window.location.origin);
    return () => window.removeEventListener("message", receber);
  }, [previa]);

  // ao puxar a página além do fim (iPhone), aparece o fundo do body: pinta com o fundo da loja
  const fundo = coresDaLoja(loja).fundo;
  useEffect(() => {
    const antes = document.body.style.backgroundColor;
    document.body.style.backgroundColor = fundo;
    return () => {
      document.body.style.backgroundColor = antes;
    };
  }, [fundo]);

  // o endereço reflete o produto aberto, para dar para copiar e mandar o link
  const abrir = useCallback((p: VitrineProduto | null) => {
    setAberto(p);
    if (previa) return;
    if (p && contarSeNovo(`marcon-produto-${p.id}`, hojeLocal())) void registrarEvento(slug, "produto", p.id);
    const url = new URL(window.location.href);
    if (p) url.searchParams.set("p", p.id);
    else url.searchParams.delete("p");
    window.history.replaceState(null, "", url);
  }, [slug, previa]);

  function avisar(texto: string) {
    setAviso(texto);
    if (timerAviso.current) clearTimeout(timerAviso.current);
    timerAviso.current = setTimeout(() => setAviso(null), 2200);
  }

  const linhas: LinhaDoCarrinho[] = useMemo(
    () =>
      itens.flatMap((i) => {
        const [produtoId, variacaoId] = i.chave.split(":");
        const p = porId.get(produtoId);
        if (!p) return [];
        const v = variacaoId ? p.variacoes.find((x) => x.id === variacaoId) : null;
        if (variacaoId && !v) return [];
        if (v ? v.esgotado : p.esgotado) return [];
        return [
          {
            chave: i.chave,
            nome: p.nome,
            variacao: v?.nome ?? null,
            preco: Number(v?.preco ?? p.preco),
            quantidade: i.quantidade,
            foto: fotosDe(p, v?.id ?? null)[0]?.url ?? null,
          },
        ];
      }),
    [itens, porId],
  );

  const categorias = useMemo(
    () => [...new Set(produtos.map((p) => p.categoria).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [produtos],
  );
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const filtrados = produtos.filter(
      (p) =>
        (!categoria || p.categoria === categoria) &&
        (!termo || `${p.nome} ${p.marca ?? ""} ${p.categoria ?? ""} ${p.descricao ?? ""}`.toLowerCase().includes(termo)),
    );
    const precoDe = (p: VitrineProduto) => precoInicial(p).menor;
    const ordenados =
      ordem === "recentes" ? filtrados : [...filtrados].sort((a, b) => (ordem === "menor" ? 1 : -1) * (precoDe(a) - precoDe(b)));
    // esgotados sempre no fim, sem sumir da loja
    return [...ordenados.filter((p) => !p.esgotado), ...ordenados.filter((p) => p.esgotado)];
  }, [produtos, busca, categoria, ordem]);
  const destaques = !busca.trim() && !categoria ? produtos.filter((p) => p.destaque && !p.esgotado) : [];

  // código do pedido: um por conteúdo do carrinho (mudou o carrinho, é outro pedido)
  const assinatura = linhas.map((l) => `${l.chave}x${l.quantidade}`).join("|");
  const [codigo, setCodigo] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- código aleatório só no navegador
    setCodigo(gerarCodigoDoPedido());
  }, [assinatura]);

  const quantidadeTotal = linhas.reduce((s, i) => s + i.quantidade, 0);
  const subtotal = totalDoPedido(linhas);
  const modoFinal = loja.entrega === "ambos" ? modo : loja.entrega;
  const regioes = loja.regioes_frete ?? [];
  const regiao = regioes.find((r) => r.id === regiaoId) ?? null;
  const frete = modoFinal === "entrega" ? (regiao ? Number(regiao.valor) : loja.frete_fixo) : null;
  const faltaRegiao = modoFinal === "entrega" && regioes.length > 0 && !regiaoId;
  const desconto = cupom ? descontoDoCupom(cupom, subtotal) : 0;
  const faltaParaCupom = cupom?.minimo && subtotal < Number(cupom.minimo) ? Number(cupom.minimo) - subtotal : 0;
  const total = subtotal - desconto + (frete ?? 0);
  const faltaEndereco = modoFinal === "entrega" && !endereco.trim();

  // Grava o pedido antes de abrir o WhatsApp. A janela abre já no toque para o navegador não bloquear;
  // se não gravar, o pedido segue pelo WhatsApp do mesmo jeito.
  async function enviarPedido(e: MouseEvent<HTMLAnchorElement>, url: string) {
    e.preventDefault();
    if (enviando || !codigo) return;
    setEnviando(true);
    const janela = window.open("", "_blank");
    if (janela) janela.opener = null;
    try {
      const r = await registrarPedido(slug, {
        codigo,
        itens: linhas.map((l) => {
          const [produtoId, variacaoId] = l.chave.split(":");
          return { produtoId, variacaoId: variacaoId || null, quantidade: l.quantidade };
        }),
        clienteNome: nome.trim(),
        entrega: modoFinal,
        endereco: endereco.trim(),
        pagamento,
        cupom: cupom && desconto > 0 ? cupom.codigo : null,
        regiaoId: regiao?.id ?? null,
      }).catch(() => null);
      if (r && r.ok) {
        const novo = { codigo, token: r.token };
        setUltimoPedido(novo);
        try {
          localStorage.setItem(`marcon-ultimo-pedido-${slug}`, JSON.stringify(novo));
        } catch {}
      }
      if (janela) janela.location.href = url;
      else window.location.href = url;
    } finally {
      setEnviando(false);
    }
  }
  const linkDuvida = linkDoWhatsapp(loja.whatsapp, "Olá! Vi sua loja e tenho uma dúvida.");

  function adicionar(p: VitrineProduto, variacao: VitrineVariacao | null, quantidade: number) {
    const chave = chaveDe(p.id, variacao?.id ?? null);
    setItens((atual) =>
      atual.some((i) => i.chave === chave)
        ? atual.map((i) => (i.chave === chave ? { ...i, quantidade: Math.min(i.quantidade + quantidade, 99) } : i))
        : [...atual, { chave, quantidade }],
    );
    abrir(null);
    avisar("Adicionado ao pedido");
  }

  async function aplicarCupom() {
    const codigo = codigoCupom.trim().toUpperCase();
    if (!codigo) return;
    setValidandoCupom(true);
    setErroCupom(null);
    try {
      const achado = await validarCupom(slug, codigo);
      if (achado) {
        setCupom(achado);
        setCodigoCupom("");
      } else setErroCupom("Cupom inválido ou vencido.");
    } catch {
      setErroCupom("Não consegui conferir o cupom. Tente de novo.");
    } finally {
      setValidandoCupom(false);
    }
  }

  function mudarQuantidade(chave: string, delta: number) {
    setItens((atual) =>
      atual.flatMap((i) => {
        if (i.chave !== chave) return [i];
        const q = Math.min(i.quantidade + delta, 99);
        return q > 0 ? [{ ...i, quantidade: q }] : [];
      }),
    );
  }

  const cores = coresDaLoja(loja);
  const estilo = { ...tokensDaLoja(cores), colorScheme: fundoEscuro(cores.fundo) ? "dark" : "light" } as CSSProperties;
  const campo =
    "w-full rounded-xl border border-transparent bg-fill px-3.5 py-2.5 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-[var(--loja)] focus:bg-surface";
  const botao = BOTAO_DA_LOJA;
  const nomeLoja = loja.nome ?? "Loja";
  const parcelamento = useMemo(() => normalizarParcelamento(loja.parcelamento), [loja.parcelamento]);
  // só 1x não é parcelamento: não anuncia
  const maiorParcela = parcelamento.findLast((i) => i.parcelas > 1) ?? null;
  const classeFonte = classeDaFonte(loja.fonte);
  const raioCartao = loja.estilo_cartao === "quadrado" ? "rounded-md" : loja.estilo_cartao === "suave" ? "rounded-3xl" : "rounded-2xl";
  const classeGrade =
    loja.colunas_celular === 1 ? "mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4" : "mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";
  const temApresentacao = Boolean(loja.apresentacao_titulo || loja.apresentacao_texto);
  const pagina = useMemo(() => normalizarPagina(loja.pagina), [loja.pagina]);
  const completa = pagina.modelo === "completa";
  const comCapa = completa && !pagina.ocultas.includes("capa");
  // o título da página é o da capa; sem ela, passa a ser o nome da loja
  const NomeNoTopo = comCapa ? "p" : "h1";
  // na página completa os destaques são uma seção própria, que não some enquanto o cliente busca
  const destaquesDaPagina = produtos.filter((p) => p.destaque && !p.esgotado);
  // a capa já tem os botões de contato: os flutuantes só entram depois que ela sai da tela
  const [capaVisivel, setCapaVisivel] = useState(true);
  useEffect(() => {
    const capa = comCapa ? document.getElementById("capa") : null;
    if (!capa) return;
    const observador = new IntersectionObserver(([e]) => setCapaVisivel(e.intersectionRatio > 0.25), { threshold: [0, 0.25] });
    observador.observe(capa);
    return () => observador.disconnect();
  }, [comCapa]);

  const semProdutos = (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-fill text-2xl" aria-hidden="true">
        🛍️
      </span>
      <p className="text-[15px] font-medium">Os produtos estão chegando.</p>
      <p className="max-w-xs text-sm text-ink-muted">Enquanto isso, chame a loja no WhatsApp para saber o que tem.</p>
      <a href={linkDuvida} target="_blank" rel="noopener noreferrer" className={`${botao} mt-2`}>
        Chamar no WhatsApp
      </a>
    </div>
  );

  // busca e lista: um fragmento só, para a busca fixa continuar valendo até o fim de quem o envolve
  // na página completa, digitar no topo leva o cliente até a lista
  function buscar(valor: string) {
    if (completa && !busca && valor) document.getElementById("produtos")?.scrollIntoView();
    setBusca(valor);
  }

  const campoDeBusca = (
        <div className="relative flex items-center">
          <IconSearch className="pointer-events-none absolute left-3.5 text-ink-muted" width={17} height={17} />
          <input
            type="search"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
            placeholder="Buscar produto, marca ou categoria"
            aria-label="Buscar produto"
            className={`${campo} pl-10 ${busca ? "pr-10" : ""}`}
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca("")}
              aria-label="Limpar busca"
              className="absolute right-2.5 flex h-7 w-7 items-center justify-center rounded-full text-ink-muted transition hover:bg-fill-strong hover:text-ink"
            >
              <IconX width={15} height={15} />
            </button>
          )}
        </div>
  );

  const barraDeBusca = (
    <>
      {/* catálogo: busca e categorias ficam no topo ao rolar, para quem tem muitos produtos */}
      <div
        id="produtos"
        className={completa ? "scroll-mt-32 pt-6 sm:scroll-mt-20" : "sticky top-0 z-10 -mx-4 scroll-mt-0 bg-canvas/90 px-4 pb-2 pt-2 backdrop-blur-xl"}
      >
        {!completa && campoDeBusca}
      {categorias.length > 0 && (
        // o degradê na direita mostra que tem mais categorias para o lado
        <div
          className={`-mx-4 ${completa ? "" : "mt-2"} flex gap-2 overflow-x-auto px-4 pr-10 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] ${SEM_BARRA}`}
        >
          {[null, ...categorias].map((c) => {
            const ativo = categoria === c;
            return (
              <button
                key={c ?? "todas"}
                type="button"
                onClick={() => setCategoria(c)}
                aria-pressed={ativo}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
                  ativo ? "bg-[var(--loja)] text-[var(--loja-texto)]" : "bg-fill text-ink-2 hover:bg-fill-strong"
                }`}
              >
                {c ?? "Todos"}
                <span className="ml-1.5 text-[12px] tabular-nums opacity-60">{c ? produtos.filter((p) => p.categoria === c).length : produtos.length}</span>
              </button>
            );
          })}
        </div>
      )}
      </div>
    </>
  );

  const secaoDeDestaques = (itensDestaque: VitrineProduto[]) =>
    itensDestaque.length > 0 && (
      <section className="revela mt-4" aria-label="Destaques">
        <h2 className="mb-2.5 text-[15px] font-semibold">Destaques</h2>
        <ul className={`-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 pt-1 sm:gap-4 ${SEM_BARRA}`}>
          {itensDestaque.map((p) => (
            <li key={p.id} className="w-[44%] max-w-56 shrink-0 snap-start sm:w-56">
              <CartaoDoProduto produto={p} onAbrir={abrir} onAdicionar={adicionar} parcelaMax={maiorParcela} raio={raioCartao} />
            </li>
          ))}
        </ul>
      </section>
    );

  const listaDeProdutos = (
    <>
      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">
          {categoria ?? (busca.trim() ? "Resultados" : "Todos os produtos")}
          <span className="ml-1.5 text-sm font-normal text-ink-muted">{visiveis.length}</span>
        </h2>
        <select
          value={ordem}
          onChange={(e) => setOrdem(e.target.value as Ordem)}
          aria-label="Ordenar produtos"
          className="rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] text-ink-2 outline-none focus:border-[var(--loja)]"
        >
          {ORDENS.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {visiveis.length === 0 ? (
        <div className="py-12 text-center text-sm text-ink-muted">
          <p>Nenhum produto encontrado.</p>
          <button
            type="button"
            onClick={() => {
              setBusca("");
              setCategoria(null);
            }}
            className="mt-2 font-medium text-ink underline underline-offset-2"
          >
            Ver todos
          </button>
        </div>
      ) : (
        <ul className={classeGrade}>
          {visiveis.map((p) => (
            <li key={p.id}>
              <CartaoDoProduto produto={p} onAbrir={abrir} onAdicionar={adicionar} parcelaMax={maiorParcela} raio={raioCartao} />
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const blocoDaPagina: Record<SecaoMovel, () => ReactNode> = {
    destaques: () => secaoDeDestaques(destaquesDaPagina),
    produtos: () =>
      produtos.length === 0 ? (
        semProdutos
      ) : (
        <div>
          {barraDeBusca}
          {listaDeProdutos}
        </div>
      ),
    sobre: () => <SobreALoja sobre={pagina.sobre} pagamentos={loja.formas_pagamento} />,
    confianca: () => <Diferenciais itens={pagina.diferenciais} />,
  };

  return (
    <div data-loja style={estilo} className={`min-h-dvh bg-canvas text-ink ${VARIAVEIS_DE_FONTE} ${classeFonte}`}>
      {loja.anuncio && (
        <p className="bg-[var(--loja-faixa)] px-4 py-2 text-center text-[13px] font-medium text-[var(--loja-faixa-texto)]">{loja.anuncio}</p>
      )}
      {completa ? (
        <>
          {/* topo fixo: loja, busca e WhatsApp sempre à mão */}
          <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-xl">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
              <LogoDaLoja url={loja.logoUrl} nome={nomeLoja} />
              <NomeNoTopo className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight sm:max-w-48 sm:flex-none">{nomeLoja}</NomeNoTopo>
              {produtos.length > 0 && <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">{campoDeBusca}</div>}
              {ultimoPedido && !previa && (
                <a href={`/loja/${slug}/pedido/${ultimoPedido.token}`} className="shrink-0 text-[13px] font-medium text-ink-2 underline underline-offset-2">
                  Seu pedido
                </a>
              )}
              <a
                href={linkDuvida}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Falar no WhatsApp"
                className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-105 active:scale-95"
              >
                <IconeWhatsapp />
              </a>
            </div>
          </header>
          {comCapa && <CapaDaLoja loja={loja} banner={vitrine.banner} temProdutos={produtos.length > 0} whatsapp={linkDuvida} />}
          {/* sem capa, a frase de boas vindas continua visível */}
          {!comCapa && loja.boas_vindas && <p className="mx-auto max-w-5xl px-4 pt-4 text-[13px] leading-snug text-ink-muted">{loja.boas_vindas}</p>}
        </>
      ) : (
        <>
          <header className="border-b border-line bg-surface">
            <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
              {loja.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={loja.logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-2xl border border-line object-cover" />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--loja)] text-lg font-bold text-[var(--loja-texto)]"
                >
                  {nomeLoja.trim().charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-semibold tracking-tight">{nomeLoja}</h1>
                {loja.boas_vindas && <p className="text-[13px] leading-snug text-ink-muted">{loja.boas_vindas}</p>}
              </div>
              {ultimoPedido && !previa && (
                <a
                  href={`/loja/${slug}/pedido/${ultimoPedido.token}`}
                  className="shrink-0 rounded-full bg-fill px-3.5 py-1.5 text-[13px] font-medium text-ink-2 transition hover:bg-fill-strong"
                >
                  Seu pedido
                </a>
              )}
            </div>
          </header>

          {vitrine.banner && <BannerDaLoja key={vitrine.banner.urls.join()} banner={vitrine.banner} />}

          {temApresentacao && (
            <section className="mx-auto max-w-5xl px-4 pt-4" aria-label="Apresentação da loja">
              <div className="hairline rounded-3xl bg-surface p-5 sm:p-6">
                {loja.apresentacao_titulo && <h2 className="text-lg font-bold tracking-tight sm:text-xl">{loja.apresentacao_titulo}</h2>}
                {loja.apresentacao_texto && <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-2">{loja.apresentacao_texto}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {produtos.length > 0 && (
                    <a href="#produtos" className={botao}>
                      Ver produtos
                    </a>
                  )}
                  <a
                    href={linkDuvida}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-full bg-fill px-4 py-3 text-[14px] font-semibold text-ink transition hover:bg-fill-strong"
                  >
                    Falar no WhatsApp
                  </a>
                  <a
                    href="#contato"
                    className="inline-flex items-center justify-center rounded-full px-3 py-2 text-[13px] font-medium text-ink-muted transition hover:text-ink"
                  >
                    Contato e pagamento
                  </a>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <main className="mx-auto max-w-5xl px-4 pb-36 pt-2">
        {completa ? (
          pagina.ordem.map((secao) =>
            secao !== "produtos" && pagina.ocultas.includes(secao) ? null : <Fragment key={secao}>{blocoDaPagina[secao]()}</Fragment>,
          )
        ) : produtos.length === 0 ? (
          semProdutos
        ) : (
          <>
            {barraDeBusca}
            {secaoDeDestaques(destaques)}
            {listaDeProdutos}
          </>
        )}

        <section id="contato" className="revela mt-12 scroll-mt-32 sm:scroll-mt-20" aria-label="Contato e pagamento">
          <div className="hairline grid gap-5 rounded-3xl bg-surface p-5 sm:grid-cols-2 sm:p-6">
            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold">Contato e atendimento</h2>
              <div className="flex flex-wrap gap-2">
                <a
                  href={linkDuvida}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-105"
                >
                  <IconeWhatsapp />
                  Chamar no WhatsApp
                </a>
                {redesDaLoja(loja.instagram, pagina).map((r) => (
                  <a
                    key={r.href}
                    href={r.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={r.nome}
                    className="inline-flex items-center gap-2 rounded-full bg-fill py-2 pl-3 pr-4 text-[13px] font-semibold text-ink transition hover:bg-fill-strong active:scale-95"
                  >
                    <IconeDaRede rede={r.rede} />
                    {r.rotulo}
                  </a>
                ))}
              </div>
              {loja.horario_atendimento && (
                <p className="text-[13px] text-ink-2">Horário: {loja.horario_atendimento}</p>
              )}
              {loja.endereco ? (
                <p className="whitespace-pre-line text-[13px] text-ink-muted">{loja.endereco}</p>
              ) : (
                completa && pagina.sobre.regiao && <p className="text-[13px] text-ink-muted">Atendemos: {pagina.sobre.regiao}</p>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold">Pagamento e entrega</h2>
              {loja.formas_pagamento.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {loja.formas_pagamento.map((f) => (
                    <span key={f} className="rounded-full bg-fill px-3 py-1 text-xs font-medium text-ink-2">
                      {f}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-ink-muted">Pagamento combinado direto com a loja no WhatsApp.</p>
              )}
              {maiorParcela && (
                <p className="text-[13px] text-ink-2">
                  Cartão em até {maiorParcela.parcelas}x{maiorParcela.taxa === 0 ? " sem juros" : ""}
                </p>
              )}
              <p className="text-[13px] text-ink-muted">
                {loja.entrega === "ambos"
                  ? "Entrega ou retirada no local"
                  : loja.entrega === "entrega"
                    ? "Somente entrega"
                    : "Somente retirada no local"}
                {loja.entrega === "retirada"
                  ? ""
                  : regioes.length > 0
                    ? " · Frete por região"
                    : loja.frete_fixo === null
                      ? ""
                      : Number(loja.frete_fixo) === 0
                        ? " · Frete grátis"
                        : ` · Frete fixo ${rotuloDoFrete(loja.frete_fixo)}`}
              </p>
            </div>
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-ink-muted">
          Loja feita com o{" "}
          <a href={loja.ref ? `/?ref=${loja.ref}` : "/"} className="font-medium text-ink-2 underline-offset-2 hover:underline">
            Marcon
          </a>
          , gestão de vendas para quem vende no Marketplace e no WhatsApp.
        </p>
      </main>

      {aviso && (
        <p
          role="status"
          className="entra fixed inset-x-0 bottom-24 z-30 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas shadow-lg"
        >
          {aviso}
        </p>
      )}

      {quantidadeTotal > 0 ? (
        <div className="sobe fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <div className="min-w-0 flex-1 text-sm">
              <p key={subtotal} className="entra w-fit text-[17px] font-semibold tabular-nums">{formatBRL(subtotal)}</p>
              <p className="text-xs text-ink-muted">
                {quantidadeTotal} {quantidadeTotal === 1 ? "item" : "itens"} no pedido
              </p>
            </div>
            <button type="button" onClick={() => setVerCarrinho(true)} className={botao}>
              Ver pedido
            </button>
          </div>
        </div>
      ) : (
        produtos.length > 0 &&
        !(comCapa && capaVisivel) && (
          // os botões de contato da loja: Instagram (se a loja tem) em cima, WhatsApp embaixo
          <div className="fixed bottom-[max(env(safe-area-inset-bottom),1rem)] right-4 z-10 flex flex-col items-center gap-3">
            {loja.instagram && (
              <a
                href={`https://instagram.com/${loja.instagram}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir o Instagram da loja, @${loja.instagram}`}
                className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition hover:brightness-105 active:scale-95"
                style={{ background: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)" }}
              >
                <IconeInstagram />
              </a>
            )}
            {!completa && (
              <a
                href={linkDuvida}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tirar dúvida no WhatsApp"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg transition hover:brightness-105 active:scale-95"
              >
                <IconeWhatsapp />
              </a>
            )}
          </div>
        )
      )}

      <Modal folha open={!!aberto} onClose={() => abrir(null)} title={aberto?.nome ?? ""} description={aberto?.marca ?? undefined}>
        {aberto && (
          <DetalheDoProduto
            key={aberto.id}
            produto={aberto}
            botao={botao}
            parcelamento={parcelamento}
            onAdicionar={adicionar}
            onAviso={avisar}
          />
        )}
      </Modal>

      <Modal folha open={verCarrinho} onClose={() => setVerCarrinho(false)} title="Seu pedido">
        {linhas.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">Seu pedido está vazio.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {linhas.map((i) => (
                <li key={i.chave} className="flex items-center gap-3 py-3 text-sm">
                  {i.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.foto} alt="" className="h-12 w-12 shrink-0 rounded-xl bg-fill object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-fill text-ink-muted" aria-hidden="true">
                      {i.nome.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium leading-snug">{i.nome}</p>
                    {i.variacao && <p className="text-xs text-ink-muted">{i.variacao}</p>}
                    <p className="text-xs tabular-nums text-ink-muted">{formatBRL(i.preco * i.quantidade)}</p>
                  </div>
                  <Quantidade valor={i.quantidade} onMudar={(d) => mudarQuantidade(i.chave, d)} />
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-3">
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Seu nome (opcional)"
                aria-label="Seu nome"
                autoComplete="name"
                className={campo}
              />
              {loja.entrega === "ambos" && (
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como receber">
                  {(["entrega", "retirada"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={modo === m}
                      onClick={() => setModo(m)}
                      className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                        modo === m ? "border-[var(--loja)] bg-[var(--loja)] text-[var(--loja-texto)]" : "border-line bg-surface hover:bg-fill"
                      }`}
                    >
                      {m === "entrega" ? "Entrega" : "Retirada"}
                    </button>
                  ))}
                </div>
              )}
              {loja.entrega === "retirada" && <p className="text-xs text-ink-muted">Esta loja trabalha só com retirada.</p>}
              {modoFinal === "entrega" && (
                <textarea
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  rows={2}
                  placeholder="Endereço de entrega (rua, número, bairro)"
                  aria-label="Endereço de entrega"
                  autoComplete="street-address"
                  className={campo}
                />
              )}
              {modoFinal === "entrega" && regioes.length > 0 && (
                <select value={regiaoId} onChange={(e) => setRegiaoId(e.target.value)} aria-label="Região de entrega" className={campo}>
                  <option value="" disabled>
                    Sua região (define o frete)
                  </option>
                  {regioes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome} · {rotuloDoFrete(Number(r.valor))}
                    </option>
                  ))}
                  <option value="outra">Outra região · {rotuloDoFrete(loja.frete_fixo)}</option>
                </select>
              )}
              {loja.formas_pagamento.length > 0 && (
                <select value={pagamento} onChange={(e) => setPagamento(e.target.value)} aria-label="Forma de pagamento" className={campo}>
                  <option value="">Forma de pagamento (opcional)</option>
                  {loja.formas_pagamento.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="mt-3">
              {cupom ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--loja)] px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{cupom.codigo}</p>
                    <p className="text-xs text-ink-muted">
                      {faltaParaCupom > 0
                        ? `Faltam ${formatBRL(faltaParaCupom)} para o cupom valer`
                        : rotuloDoCupom(cupom)}
                    </p>
                  </div>
                  <button type="button" onClick={() => setCupom(null)} className="shrink-0 text-xs font-medium text-ink-muted hover:text-ink">
                    Remover
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void aplicarCupom();
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={codigoCupom}
                    onChange={(e) => setCodigoCupom(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    placeholder="Cupom de desconto"
                    aria-label="Cupom de desconto"
                    maxLength={20}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    className={campo}
                  />
                  <button
                    type="submit"
                    disabled={!codigoCupom || validandoCupom}
                    className="shrink-0 rounded-xl bg-fill px-4 text-sm font-semibold transition hover:bg-fill-strong disabled:opacity-50"
                  >
                    {validandoCupom ? "..." : "Aplicar"}
                  </button>
                </form>
              )}
              {erroCupom && <p className="mt-1.5 text-xs text-danger">{erroCupom}</p>}
            </div>
            <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between text-ink-muted">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatBRL(subtotal)}</dd>
              </div>
              {desconto > 0 && (
                <div className="flex justify-between text-positive">
                  <dt>Desconto</dt>
                  <dd className="tabular-nums">−{formatBRL(desconto)}</dd>
                </div>
              )}
              {modoFinal === "entrega" && (
                <div className="flex justify-between text-ink-muted">
                  <dt>Frete</dt>
                  <dd className="tabular-nums">{rotuloDoFrete(frete)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1">
                <dt className="text-ink-muted">Total</dt>
                <dd className="text-lg font-semibold tabular-nums">{formatBRL(total)}</dd>
              </div>
              {maiorParcela && total > 0 && (
                <div className="flex flex-col items-end text-xs text-ink-muted tabular-nums">
                  <span>
                    {(() => {
                      const sim = calcularParcela(total, maiorParcela);
                      return `ou ${sim.parcelas}x de ${formatBRL(sim.valorParcela)}${sim.taxa === 0 ? " sem juros" : ` (total ${formatBRL(sim.total)})`}`;
                    })()}
                  </span>
                  <span>Simulação: combine o parcelamento no WhatsApp.</span>
                </div>
              )}
            </dl>
            {previa ? (
              <button type="button" disabled className={`${botao} mt-4 w-full`}>
                Na prévia o pedido não é enviado
              </button>
            ) : faltaEndereco || faltaRegiao ? (
              <button type="button" disabled className={`${botao} mt-4 w-full`}>
                {faltaEndereco ? "Informe o endereço de entrega" : "Escolha a região de entrega"}
              </button>
            ) : (
              <a
                href={linkDoWhatsapp(
                  loja.whatsapp,
                  mensagemDoPedido(loja.nome, linhas, {
                    nome: nome.trim(),
                    entrega: modoFinal,
                    endereco: endereco.trim(),
                    pagamento,
                    frete,
                    regiao: regiao?.nome ?? null,
                    cupom: cupom && desconto > 0 ? { codigo: cupom.codigo, desconto } : null,
                    codigo,
                  }),
                )}
                onClick={(e) => void enviarPedido(e, e.currentTarget.href)}
                aria-busy={enviando}
                target="_blank"
                rel="noopener noreferrer"
                className={`${botao} mt-4 w-full gap-2`}
              >
                <IconeWhatsapp />
                {enviando ? "Enviando..." : "Enviar pedido pelo WhatsApp"}
              </a>
            )}
            {ultimoPedido?.codigo === codigo && (
              <p className="mt-2 text-center text-[13px] text-ink-muted">
                Pedido #{codigo} enviado.{" "}
                <a href={`/loja/${slug}/pedido/${ultimoPedido.token}`} className="font-medium text-ink-2 underline">
                  Acompanhar
                </a>
              </p>
            )}
            <p className="mt-2 text-center text-xs text-ink-muted">O pagamento e a entrega você combina direto com a loja.</p>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-[13px]">
              <a href={linkDuvida} target="_blank" rel="noopener noreferrer" className="font-medium text-ink-2 hover:underline">
                Ficou com dúvida? Chame a loja
              </a>
              <button
                type="button"
                onClick={() => {
                  setItens([]);
                  setVerCarrinho(false);
                }}
                className="font-medium text-danger hover:underline"
              >
                Esvaziar pedido
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}

function IconeWhatsapp() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

function IconeInstagram({ tamanho = 24 }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Pontos({ total, atual, claro = false }: { total: number; atual: number; claro?: boolean }) {
  if (total < 2) return null;
  return (
    <div className="flex justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 rounded-full transition-all ${i === atual ? "w-4" : "w-1.5"} ${
            claro ? (i === atual ? "bg-white" : "bg-white/50") : i === atual ? "bg-ink" : "bg-ink/25"
          }`}
        />
      ))}
    </div>
  );
}

function indiceDoScroll(el: HTMLElement) {
  return Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
}

// setas de passar foto, só onde tem mouse (no toque, arrasta com o dedo)
function Setas({ alvo, total, atual }: { alvo: RefObject<HTMLDivElement | null>; total: number; atual: number }) {
  if (total < 2) return null;
  const rolar = (direcao: number) => alvo.current?.scrollBy({ left: direcao * alvo.current.clientWidth, behavior: "smooth" });
  const base =
    "absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/60 [@media(hover:hover)]:flex";
  return (
    <>
      {atual > 0 && (
        <button type="button" aria-label="Foto anterior" onClick={() => rolar(-1)} className={`${base} left-2`}>
          <IconChevronLeft width={20} height={20} />
        </button>
      )}
      {atual < total - 1 && (
        <button type="button" aria-label="Próxima foto" onClick={() => rolar(1)} className={`${base} right-2`}>
          <IconChevronRight width={20} height={20} />
        </button>
      )}
    </>
  );
}

// foto em tela cheia sobre fundo preto (outro <dialog>, por cima da janela do produto); no celular dá para
// ampliar com dois dedos. Toque em qualquer lugar ou Esc fecha.
function FotoAmpliada({ url, alt, onFechar }: { url: string | null; alt: string; onFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (url && !d.open) {
      d.showModal();
      d.focus(); // sem contorno no X ao abrir pelo toque; no teclado, o Tab chega nele
    }
    if (!url && d.open) d.close();
  }, [url]);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      // o React propaga close e click pela árvore: sem parar aqui, fecharia também a janela do produto
      onClose={(e) => {
        e.stopPropagation();
        onFechar();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onFechar();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 outline-none backdrop:bg-black"
    >
      {url && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="h-full w-full object-contain" />
          <button
            type="button"
            aria-label="Fechar foto"
            className="absolute right-4 top-[max(env(safe-area-inset-top),1rem)] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur"
          >
            <IconX />
          </button>
        </>
      )}
    </dialog>
  );
}

function LogoDaLoja({ url, nome }: { url: string | null; nome: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-xl border border-line object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--loja)] font-bold text-[var(--loja-texto)]">
      {nome.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function redesDaLoja(instagram: string | null, pagina: Pagina) {
  return [
    ...(instagram ? [{ rede: "instagram" as const, href: `https://instagram.com/${instagram}`, rotulo: `@${instagram}`, nome: `Instagram, @${instagram}` }] : []),
    ...(pagina.facebook ? [{ rede: "facebook" as const, href: `https://facebook.com/${pagina.facebook}`, rotulo: "Facebook", nome: "Facebook" }] : []),
    ...(pagina.tiktok ? [{ rede: "tiktok" as const, href: `https://tiktok.com/@${pagina.tiktok}`, rotulo: "TikTok", nome: "TikTok" }] : []),
  ];
}

function IconeDaRede({ rede }: { rede: "instagram" | "facebook" | "tiktok" }) {
  if (rede === "instagram") return <IconeInstagram tamanho={17} />;
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path
        d={
          rede === "facebook"
            ? "M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.6-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12Z"
            : "M16.6 5.8A4.5 4.5 0 0 1 15.5 3h-3.3v12.4a2.6 2.6 0 1 1-2.6-2.7c.3 0 .5 0 .8.1V9.4a6 6 0 0 0-.8 0 5.9 5.9 0 1 0 5.9 5.9V9a7.6 7.6 0 0 0 4.4 1.4V7.1c-1.2 0-2.4-.5-3.3-1.3Z"
        }
      />
    </svg>
  );
}

function Carrossel({ urls, formato }: { urls: string[]; formato: string }) {
  const [indice, setIndice] = useState(0);
  const carrossel = useRef<HTMLDivElement>(null);
  return (
    <div className="relative">
      <Setas alvo={carrossel} total={urls.length} atual={indice} />
      <div
        ref={carrossel}
        className={`flex snap-x snap-mandatory overflow-x-auto ${SEM_BARRA}`}
        onScroll={(e) => setIndice(indiceDoScroll(e.currentTarget))}
      >
        {urls.map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={url} src={url} alt="" loading={i === 0 ? "eager" : "lazy"} className={`${formato} w-full shrink-0 snap-center bg-fill object-cover`} />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-2.5">
        <Pontos total={urls.length} atual={indice} claro />
      </div>
    </div>
  );
}

// Capa da página completa: imagens do banner (ou a cor da loja), logo, título, frase e botões
function CapaDaLoja({
  loja,
  banner,
  temProdutos,
  whatsapp,
}: {
  loja: Vitrine["loja"];
  banner: Vitrine["banner"];
  temProdutos: boolean;
  whatsapp: string;
}) {
  const nome = loja.nome ?? "Loja";
  // só o que o dono vê nos campos da capa: texto do banner não entra escondido
  const proprio = loja.apresentacao_titulo || null;
  const frase = loja.apresentacao_texto || loja.boas_vindas;
  const comImagem = !!banner && banner.urls.length > 0;
  return (
    <section id="capa" className="mx-auto max-w-5xl px-4 pt-4" aria-label="Capa da loja">
      <div className={`overflow-hidden rounded-3xl bg-[var(--loja)] text-[var(--loja-texto)] ${comImagem ? "lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]" : ""}`}>
        {comImagem && (
          // no computador a imagem ocupa a coluna inteira, ao lado do texto
          <div className="relative lg:min-h-96">
            <div className="lg:absolute lg:inset-0 lg:[&>div]:h-full lg:[&_.snap-x]:h-full">
              <Carrossel key={banner!.urls.join()} urls={banner!.urls} formato="aspect-[5/3] sm:aspect-[5/2] lg:aspect-auto lg:h-full" />
            </div>
          </div>
        )}
        <div className={`flex flex-col items-center justify-center gap-3 px-5 py-7 text-center sm:py-9 ${comImagem ? "lg:items-start lg:px-9 lg:text-left" : "lg:py-16"}`}>
          <h1 className="text-balance break-words text-[28px] font-bold leading-tight tracking-tight sm:text-[34px]">{proprio ?? nome}</h1>
          {frase && <p className="max-w-md whitespace-pre-line break-words text-[15px] leading-relaxed opacity-90">{frase}</p>}
          <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            {temProdutos && (
              <a href="#produtos" className="rounded-full bg-[var(--loja-texto)] px-5 py-3 text-[15px] font-semibold text-[var(--loja)] transition hover:opacity-90">
                {banner?.botao || "Ver produtos"}
              </a>
            )}
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-current px-5 py-3 text-[15px] font-semibold transition hover:opacity-80"
            >
              Falar no WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function BannerDaLoja({ banner }: { banner: NonNullable<Vitrine["banner"]> }) {
  const [indice, setIndice] = useState(0);
  const carrossel = useRef<HTMLDivElement>(null);
  const temTexto = !!(banner.titulo || banner.subtitulo || banner.botao);
  if (banner.urls.length === 0 && !temTexto) return null;
  return (
    <section className="mx-auto max-w-5xl px-4 pt-4" aria-label="Destaque da loja">
      <div className="overflow-hidden rounded-3xl bg-[var(--loja)] text-[var(--loja-texto)]">
        {banner.urls.length > 0 && (
          <div className="relative">
            <Setas alvo={carrossel} total={banner.urls.length} atual={indice} />
            <div
              ref={carrossel}
              className={`flex snap-x snap-mandatory overflow-x-auto ${SEM_BARRA}`}
              onScroll={(e) => setIndice(indiceDoScroll(e.currentTarget))}
            >
              {banner.urls.map((url, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={url}
                  src={url}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  className="aspect-[5/2] w-full shrink-0 snap-center bg-fill object-cover"
                />
              ))}
            </div>
            <div className="absolute inset-x-0 bottom-2.5">
              <Pontos total={banner.urls.length} atual={indice} claro />
            </div>
          </div>
        )}
        {temTexto && (
          <div className="flex flex-col gap-1 px-5 py-4">
            {banner.titulo && <h2 className="text-lg font-bold leading-tight sm:text-xl">{banner.titulo}</h2>}
            {banner.subtitulo && <p className="text-sm opacity-90">{banner.subtitulo}</p>}
            {banner.botao && (
              <a
                href="#produtos"
                className="mt-2 inline-flex w-fit rounded-full bg-[var(--loja-texto)] px-4 py-2 text-sm font-semibold text-[var(--loja)] transition hover:opacity-90"
              >
                {banner.botao}
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function SemFoto({ nome }: { nome: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 text-ink-muted">
      <span className="text-3xl font-semibold opacity-40">{nome.trim().charAt(0).toUpperCase()}</span>
      <span className="text-[11px]">sem foto</span>
    </div>
  );
}

function CartaoDoProduto({
  produto: p,
  onAbrir,
  onAdicionar,
  parcelaMax = null,
  raio = "rounded-2xl",
}: {
  produto: VitrineProduto;
  onAbrir: (p: VitrineProduto) => void;
  onAdicionar: (p: VitrineProduto, variacao: VitrineVariacao | null, quantidade: number) => void;
  parcelaMax?: TaxaParcela | null;
  raio?: string;
}) {
  const [foto, outra] = fotosDe(p, null);
  // sem opções para escolher, dá para pôr no pedido direto da lista
  const direto = !p.tem_variacoes && !p.esgotado;
  const { menor, varia } = precoInicial(p);
  const ultimas = p.esgotado ? null : (p.ultimas ?? p.variacoes.find((v) => v.ultimas)?.ultimas ?? null);
  return (
    <div className="group relative h-full transition duration-300 motion-reduce:transition-none [@media(hover:hover)]:hover:-translate-y-1">
    <button
      type="button"
      onClick={() => onAbrir(p)}
      className={`hairline flex h-full w-full flex-col overflow-hidden ${raio} bg-surface text-left transition group-hover:shadow-lg active:scale-[0.99]`}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-fill">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={foto.url}
            alt={p.nome}
            loading="lazy"
            className={`h-full w-full object-cover transition duration-500 motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-105 ${p.esgotado ? "opacity-50 grayscale" : ""}`}
          />
        ) : (
          <SemFoto nome={p.nome} />
        )}
        {/* com mouse, passar por cima mostra a segunda foto */}
        {outra && !p.esgotado && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={outra.url}
            alt=""
            loading="lazy"
            className="absolute inset-0 hidden h-full w-full object-cover opacity-0 transition duration-500 [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100"
          />
        )}
        {p.esgotado && (
          <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">Esgotado</span>
        )}
        {ultimas !== null && (
          <span className="absolute left-2 top-2 rounded-full bg-tile-warning px-2.5 py-1 text-[11px] font-semibold text-on-tile-warning">
            {ultimas === 1 ? "Última unidade" : `Últimas ${ultimas}`}
          </span>
        )}
      </div>
      <div className="w-full p-3">
        <p className="line-clamp-2 min-h-[2.5em] text-[13px] font-medium leading-snug">{p.nome}</p>
        <p className={`mt-1 text-[15px] font-semibold tabular-nums ${p.esgotado ? "text-ink-muted" : ""}`}>
          {varia && <span className="mr-1 text-[11px] font-normal text-ink-muted">a partir de</span>}
          {formatBRL(menor)}
        </p>
        {parcelaMax && !p.esgotado && (
          <p className="mt-0.5 text-[11px] text-ink-muted">
            ou em até {parcelaMax.parcelas}x no cartão{parcelaMax.taxa === 0 ? " sem juros" : ""}
          </p>
        )}
      </div>
    </button>
      {direto && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-square items-end justify-end p-2">
          <button
            type="button"
            onClick={() => onAdicionar(p, null, 1)}
            aria-label={`Adicionar ${p.nome} ao pedido`}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--loja-botao)] text-[var(--loja-botao-texto)] shadow-lg transition hover:brightness-110 active:scale-90"
          >
            <IconPlus width={20} height={20} />
          </button>
        </div>
      )}
    </div>
  );
}

function Quantidade({ valor, onMudar }: { valor: number; onMudar: (delta: number) => void }) {
  const base = "flex h-11 w-11 items-center justify-center rounded-full bg-fill text-base font-semibold transition hover:bg-fill-strong";
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label="Tirar um" onClick={() => onMudar(-1)} className={base}>
        −
      </button>
      <span className="w-6 text-center text-sm tabular-nums">{valor}</span>
      <button type="button" aria-label="Colocar mais um" onClick={() => onMudar(1)} className={base}>
        +
      </button>
    </div>
  );
}

function DetalheDoProduto({
  produto,
  botao,
  parcelamento = [],
  onAdicionar,
  onAviso,
  previa = false,
}: {
  previa?: boolean; // prévia no painel do vendedor: não adiciona ao pedido nem copia o link
  produto: VitrineProduto;
  botao: string;
  parcelamento?: TaxaParcela[];
  onAdicionar: (p: VitrineProduto, variacao: VitrineVariacao | null, quantidade: number) => void;
  onAviso: (texto: string) => void;
}) {
  const comVariacoes = produto.tem_variacoes && produto.variacoes.length > 0;
  // com uma opção só disponível, já vem escolhida
  const disponiveis = produto.variacoes.filter((v) => !v.esgotado);
  const [variacaoId, setVariacaoId] = useState<string | null>(comVariacoes && disponiveis.length === 1 ? disponiveis[0].id : null);
  const [quantidade, setQuantidade] = useState(1);
  const [foto, setFoto] = useState(0);
  const galeria = useRef<HTMLDivElement>(null);
  const variacao = produto.variacoes.find((v) => v.id === variacaoId) ?? null;
  const fotos = fotosDe(produto, variacaoId);
  const inicial = precoInicial(produto);
  const preco = variacao ? Number(variacao.preco) : inicial.menor;
  const varia = !variacao && comVariacoes && inicial.varia;
  const indisponivel = comVariacoes ? !variacao || variacao.esgotado : produto.esgotado;
  const ultimas = variacao ? variacao.ultimas : comVariacoes ? null : produto.ultimas;

  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [parcelas, setParcelas] = useState<number | null>(null);
  const maxParcela = parcelamento.findLast((i) => i.parcelas > 1) ?? null;
  const escolhida = parcelamento.find((i) => i.parcelas === parcelas) ?? maxParcela;
  const simulacao = maxParcela && escolhida && !produto.esgotado ? calcularParcela(preco, escolhida) : null;

  function escolher(id: string) {
    setVariacaoId(id);
    setFoto(0);
    galeria.current?.scrollTo({ left: 0 });
  }

  // no computador (mouse) só copia o link; o menu de compartilhar do sistema fica para o celular
  async function compartilhar() {
    if (previa) {
      onAviso("Na prévia o link não é copiado");
      return;
    }
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: produto.nome, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      onAviso("Link do produto copiado");
    } catch {
      // cancelar o compartilhamento não é erro
    }
  }

  return (
    <div>
      {fotos.length > 0 ? (
        <div className="mb-4">
          <div className="relative">
            <Setas alvo={galeria} total={fotos.length} atual={foto} />
            <div
              ref={galeria}
              className={`-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 ${SEM_BARRA}`}
              onScroll={(e) => setFoto(indiceDoScroll(e.currentTarget))}
            >
              {fotos.map((f) => (
                <button
                  key={f.url}
                  type="button"
                  onClick={() => setAmpliada(f.url)}
                  aria-label="Ver foto em tela cheia"
                  className="w-full shrink-0 snap-center cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={produto.nome} className="aspect-square w-full rounded-2xl bg-fill object-cover" />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2">
            <Pontos total={fotos.length} atual={foto} />
          </div>
          <FotoAmpliada url={ampliada} alt={produto.nome} onFechar={() => setAmpliada(null)} />
        </div>
      ) : (
        <div className="mb-4 aspect-[4/3] rounded-2xl bg-fill">
          <SemFoto nome={produto.nome} />
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          {ultimas !== null && ultimas !== undefined && !produto.esgotado && (
            <p className="mb-1 text-xs font-semibold text-warning">
              {ultimas === 1 ? "Última unidade!" : `Últimas ${ultimas} unidades!`}
            </p>
          )}
          <p className="text-xl font-semibold tabular-nums">
            {varia && <span className="mr-1 text-sm font-normal text-ink-muted">a partir de</span>}
            {formatBRL(preco)}
          </p>
        </div>
        <button
          type="button"
          onClick={compartilhar}
          className="shrink-0 rounded-full border border-line px-3 py-1.5 text-[13px] font-medium text-ink-2 transition hover:bg-fill"
        >
          <span className="[@media(hover:hover)]:hidden">Compartilhar</span>
          <span className="hidden [@media(hover:hover)]:inline">Copiar link</span>
        </button>
      </div>
      {simulacao && (
        <fieldset className="mt-3 rounded-2xl bg-fill p-3.5">
          <legend className="sr-only">Simular parcelamento</legend>
          <p className="text-[13px] font-semibold text-ink" aria-hidden="true">
            Simular parcelamento
          </p>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {parcelamento.map((item) => {
              const ativo = item.parcelas === simulacao.parcelas;
              return (
                <button
                  key={item.parcelas}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => setParcelas(item.parcelas)}
                  className={`rounded-full py-1.5 text-[13px] font-medium tabular-nums transition ${
                    ativo ? "bg-[var(--loja)] text-[var(--loja-texto)]" : "bg-surface text-ink-2 hover:bg-fill-strong"
                  }`}
                >
                  {item.parcelas}x
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="mt-2.5 tabular-nums">
            <p className="text-[17px] font-semibold text-ink">
              {simulacao.parcelas}x de {formatBRL(simulacao.valorParcela)}
            </p>
            <p className="text-[13px] text-ink-muted">
              {simulacao.taxa === 0 ? "Sem juros" : `Taxa ${simulacao.taxa.toLocaleString("pt-BR")}%`} · Total {formatBRL(simulacao.total)}
            </p>
          </div>
        </fieldset>
      )}
      {produto.descricao && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-2">{produto.descricao}</p>}

      {comVariacoes && (
        <fieldset className="mt-4">
          <legend className="mb-2 text-[13px] font-medium text-ink-muted">Escolha uma opção</legend>
          <div className="flex flex-wrap gap-2">
            {produto.variacoes.map((v) => {
              const ativo = v.id === variacaoId;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={v.esgotado}
                  aria-pressed={ativo}
                  onClick={() => escolher(v.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:text-ink-muted disabled:line-through disabled:opacity-60 ${
                    ativo ? "border-[var(--loja)] bg-[var(--loja)] font-medium text-[var(--loja-texto)]" : "border-line bg-surface hover:bg-fill"
                  }`}
                >
                  {v.nome}
                  {v.esgotado && " (esgotado)"}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="mt-5 flex items-center justify-between gap-3">
        <Quantidade valor={quantidade} onMudar={(d) => setQuantidade((q) => Math.min(99, Math.max(1, q + d)))} />
        <button
          type="button"
          disabled={indisponivel || previa}
          onClick={() => onAdicionar(produto, variacao, quantidade)}
          className={`${botao} flex-1`}
        >
          {produto.esgotado ? "Esgotado" : comVariacoes && !variacao ? "Escolha uma opção" : previa ? "Adicionar ao pedido (prévia)" : "Adicionar ao pedido"}
        </button>
      </div>
    </div>
  );
}

// Prévia no painel (Vitrine > Produtos > produto): a mesma folha que o cliente abre na loja, com as
// cores da loja e o que o vendedor acabou de editar. Nada daqui grava ou conta métrica.
export function PreviaDoProduto({
  produto,
  loja,
  aberto,
  onFechar,
}: {
  produto: VitrineProduto;
  loja: Parameters<typeof coresDaLoja>[0];
  aberto: boolean;
  onFechar: () => void;
}) {
  const cores = coresDaLoja(loja);
  const estilo = { ...tokensDaLoja(cores), colorScheme: fundoEscuro(cores.fundo) ? "dark" : "light" } as CSSProperties;
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <div style={estilo}>
      <Modal folha open={aberto} onClose={onFechar} title={produto.nome} description={produto.marca ?? undefined}>
        {aberto && (
          <>
            <DetalheDoProduto
              produto={produto}
              botao={BOTAO_DA_LOJA}
              previa
              onAdicionar={() => {}}
              onAviso={(t) => {
                setAviso(t);
                setTimeout(() => setAviso(null), 2200);
              }}
            />
            {aviso && (
              <p role="status" className="mt-3 text-center text-[13px] text-ink-muted">
                {aviso}
              </p>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
