// A linha das listas do painel (Responder e Produtos): ícone do tipo, título e detalhe de uma linha, uma
// ação à vista, "Foto" no produto (ao passar o mouse ou focar) e o botão de três pontos com o resto.
// Clicar no resto da linha não faz nada. Todo texto do banco entra por textContent.
import { BASE_LOJA } from "./config.ts";
import { formatarMensagem, type ProdutoBusca, type VariacaoBusca } from "./formatar.ts";
import { pedir } from "./mensagens.ts";
import { ERRO_GUARDADO } from "./plano-db.ts";
import { BUCKET_MIDIAS } from "./midias.ts";
import type { FotoProduto, MidiaPainel } from "./midias-db.ts";
import { icone, type NomeIcone } from "./icones.ts";
import { soltarMiniaturas, urlDaMiniatura } from "./miniatura.ts";
import { avisar, h, menuFlutuante } from "./ui.ts";
import { SEM_TEXTO, anexarComBotao, arquivoDaMidia, copiar, inserirNaConversa } from "./acoes.ts";
import { detalheDaVariacao, detalheDoProduto, ofertaVendavel } from "./regras-painel.ts";
import type { TipoItem } from "../../src/lib/itens-whatsapp.ts";

// quem trata a sessão que caiu (o painel volta para a tela de entrar)
let perderSessao: (erro: string) => void = () => {};
export function aoPerderASessao(fazer: (erro: string) => void) {
  perderSessao = fazer;
}

// Imagem com URL assinada: se a URL falhar (arquivo sumido, assinatura vencida), a imagem dá lugar à reserva.
// Com chave (bucket/path), baixa por fetch e mostra por Blob URL (miniatura.ts): o iframe dentro do
// WhatsApp pode barrar <img> de outra origem. Enquanto baixa, um quadro vazio do mesmo tamanho (sem letra).
export function imagemOuIcone(src: string, reserva: () => Node, classe?: string, chave?: string): Node {
  const montar = (url: string) => {
    const img = h("img", { ...(classe ? { class: classe } : {}), src: url, alt: "", loading: "lazy" });
    img.addEventListener("error", () => img.replaceWith(reserva()), { once: true });
    return img;
  };
  if (!chave) return montar(src);
  const espera = h("span", { class: classe ? `${classe} vazia` : "foto-espera", "aria-hidden": "true" });
  // a troca espera o quadro entrar na tela (a lista pode ser montada depois do retorno)
  const trocar = (no: Node, tentativa = 0) => {
    if (espera.parentNode) espera.replaceWith(no);
    else if (tentativa < 20) setTimeout(() => trocar(no, tentativa + 1), 100);
  };
  void urlDaMiniatura(chave, src).then((url) => trocar(url ? montar(url) : reserva()));
  return espera;
}
window.addEventListener("pagehide", soltarMiniaturas);

export function inicialDe(nome: string) {
  return h("div", { class: "capa vazia", "aria-hidden": "true" }, (nome.trim()[0] ?? "?").toUpperCase());
}

export function capa(p: { nome: string; capa: string | null; capaPath?: string | null }) {
  if (p.capa) return imagemOuIcone(p.capa, () => inicialDe(p.nome), "capa", p.capaPath ? `produto-fotos/${p.capaPath}` : undefined);
  return inicialDe(p.nome);
}

const ICONE_TIPO: Record<TipoItem, NomeIcone> = {
  mensagem: "mensagem",
  audio: "onda",
  imagem: "foto",
  video: "video",
  documento: "documento",
};

export function iconeDoItem(tipo: TipoItem) {
  return h("div", { class: `capa icone-tipo tipo-${tipo}`, "aria-hidden": "true" }, icone(ICONE_TIPO[tipo], 15));
}

const iconeDoProduto = () => h("div", { class: "capa icone-tipo tipo-produto", "aria-hidden": "true" }, icone("caixa", 15));

export function miniaturaMidia(m: MidiaPainel) {
  if (m.miniatura) return imagemOuIcone(m.miniatura, () => iconeDoItem(m.tipo), "capa", `${BUCKET_MIDIAS}/${m.path}`);
  return iconeDoItem(m.tipo);
}

// ---------------------------------------------------------------------------------------------
// Peça da linha

export interface ItemDeMenu {
  rotulo: string;
  fazer: () => void | Promise<void>;
}

function menuDaLinha(titulo: string, itens: ItemDeMenu[]) {
  const botao = h("button", { class: "btn-icone mais-acoes", type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": `Mais ações de ${titulo}`, title: "Mais ações" }, icone("tresPontos", 18));
  const menu = h("div", { class: "menu-conta menu-acoes", role: "menu", "aria-label": `Mais ações de ${titulo}`, hidden: "" });
  menu.append(
    ...itens.map((i) => {
      const b = h("button", { class: "menu-linha", type: "button", role: "menuitem" }, i.rotulo);
      b.addEventListener("click", () => {
        fechar();
        void i.fazer();
      });
      return b;
    }),
  );
  const { fechar } = menuFlutuante(botao, menu);
  // perto do pé da tela, o menu abre para cima
  botao.addEventListener("click", () => {
    menu.classList.remove("para-cima");
    if (!menu.hidden && menu.getBoundingClientRect().bottom > window.innerHeight) menu.classList.add("para-cima");
  });
  return [botao, menu];
}

export function linha(o: { icone: Node; titulo: string; detalhe: string; acoes: (Node | null)[]; menu: ItemDeMenu[] }) {
  return h(
    "div",
    { class: "linha-lista" },
    o.icone,
    h("div", { class: "info" }, h("span", { class: "nome", title: o.titulo }, o.titulo), h("span", { class: "detalhe", title: o.detalhe }, o.detalhe)),
    h("div", { class: "acoes-lista" }, ...o.acoes, ...menuDaLinha(o.titulo, o.menu)),
  );
}

export function botaoLinha(rotulo: string, alvo: string, fazer: (b: HTMLButtonElement) => unknown, destaque = false) {
  const b = h("button", { class: `btn-pequeno ${destaque ? "destaque" : "neutro"} compacto`, type: "button", "aria-label": `${rotulo} ${alvo}` }, rotulo);
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    const resultado = fazer(b);
    if (resultado instanceof Promise) {
      b.disabled = true;
      await resultado;
      b.disabled = false;
    }
  });
  return b;
}

export async function copiarTexto(texto: string) {
  if (!texto.trim()) return avisar(SEM_TEXTO, true);
  avisar((await copiar(texto)) ? "Copiado." : "Não deu para copiar.");
}

// item fora do plano grátis (0088): selo Guardado, sem Inserir, Anexar nem Ouvir; o toque avisa e leva aos planos
export function linhaGuardada(figura: Node, titulo: string) {
  const aviso = h("p", { class: "grupo-rodape estado-aviso", hidden: "" }, ERRO_GUARDADO, " ", h("a", { class: "texto-marca", href: `${BASE_LOJA}/assinatura`, target: "_blank", rel: "noopener" }, "Ver planos"));
  const l = h(
    "div",
    { class: "linha-lista guardada", role: "button", tabindex: "0", "aria-label": `${titulo}, guardado, fora do plano grátis` },
    figura,
    h("div", { class: "info" }, h("span", { class: "nome", title: titulo }, titulo), h("span", { class: "detalhe" }, "Fora do plano grátis")),
    h("div", { class: "acoes-lista" }, h("span", { class: "selo" }, "Guardado")),
  );
  const mostrar = () => aviso.toggleAttribute("hidden");
  l.addEventListener("click", mostrar);
  l.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      mostrar();
    }
  });
  return h("div", {}, l, aviso);
}

// ---------------------------------------------------------------------------------------------
// Ouvir um áudio aqui no painel, antes de mandar

let tocando: { id: string; audio: HTMLAudioElement; botao: HTMLButtonElement; url: string } | null = null;

// Para o que estiver tocando e libera o Blob URL. Cobre ended, error, Parar, troca de áudio e pagehide.
export function soltarAudio() {
  const atual = tocando;
  if (!atual) return;
  tocando = null;
  atual.audio.pause();
  URL.revokeObjectURL(atual.url);
  atual.botao.textContent = "Ouvir";
}
window.addEventListener("pagehide", soltarAudio);

// Baixa pelo mesmo caminho do envio de voz (arquivoMidia) e toca de um Blob URL local
async function ouvir(id: string, botao: HTMLButtonElement) {
  if (tocando) {
    const mesmo = tocando.id === id;
    soltarAudio();
    if (mesmo) return;
  }
  botao.disabled = true;
  botao.textContent = "Abrindo";
  const r = await arquivoDaMidia(id);
  if (typeof r === "string") {
    botao.textContent = "Ouvir";
    botao.disabled = false;
    return avisar(r, true);
  }
  const url = URL.createObjectURL(new Blob([r.bytes], { type: r.mime }));
  const audio = new Audio(url);
  tocando = { id, audio, botao, url };
  botao.disabled = false;
  botao.textContent = "Parar";
  audio.addEventListener("ended", soltarAudio);
  audio.addEventListener("error", soltarAudio);
  audio.play().catch((e: unknown) => {
    console.warn("Marcon: áudio não tocou", e instanceof Error ? e.name : "erro");
    soltarAudio();
    avisar("Este áudio não toca no painel. Ele pode ser enviado normalmente.", true);
  });
}

export function botaoOuvir(m: { id: string; titulo: string }) {
  const tocandoEste = tocando?.id === m.id;
  const b = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Ouvir ${m.titulo}` }, tocandoEste ? "Parar" : "Ouvir");
  b.addEventListener("click", () => void ouvir(m.id, b));
  if (tocandoEste && tocando) tocando.botao = b;
  return b;
}

// ---------------------------------------------------------------------------------------------
// Produto

const anexarFoto = (p: ProdutoBusca, path: string, botao: HTMLButtonElement, v?: VariacaoBusca) =>
  // Foto e texto: a legenda é a mesma mensagem do Inserir (Disponível ou Sob consulta, nunca quantidade)
  anexarComBotao({ tipo: "anexarFoto", path, nome: p.nome, legenda: formatarMensagem(p, v?.id), oferta: ofertaVendavel(p, v?.id) ?? undefined }, botao, perderSessao);

export function botaoFoto(p: ProdutoBusca, path: string, rotulo = "Foto", v?: VariacaoBusca) {
  const alvo = v ? `${p.nome} ${v.nome}` : p.nome;
  const b = h("button", { class: "texto-marca pequeno foto-linha", type: "button", "aria-label": `${rotulo} de ${alvo}` }, rotulo);
  b.addEventListener("click", () => void anexarFoto(p, path, b, v));
  return b;
}

export const inserirProduto = (p: ProdutoBusca, variacaoId?: string) =>
  inserirNaConversa(formatarMensagem(p, variacaoId), perderSessao, ofertaVendavel(p, variacaoId) ?? undefined);

// uma linha por variação: nome, preço e se há, Inserir e Foto (quando a variação tem foto)
export function listaDeVariacoes(p: ProdutoBusca) {
  return h(
    "div",
    { class: "variacoes", hidden: "" },
    ...p.variacoes.map((v) => {
      const alvo = `${p.nome} ${v.nome}`.trim();
      const temEstoque = v.estoque > 0;
      return h(
        "div",
        { class: "linha-lista variacao" },
        h("div", { class: "info" }, h("span", { class: "nome", title: v.nome }, v.nome), h("span", { class: "detalhe" }, detalheDaVariacao(v))),
        h(
          "div",
          { class: "acoes-lista" },
          v.fotoPath ? botaoFoto(p, v.fotoPath, "Foto", v) : null,
          temEstoque ? botaoLinha("Inserir", alvo, () => inserirProduto(p, v.id)) : null,
        ),
      );
    }),
  );
}

// "Fotos (n)": a grade embaixo da linha; cada miniatura anexa aquela foto, com a legenda do produto
function gradeDeFotos(p: ProdutoBusca) {
  const grade = h("div", { class: "fotos", hidden: "" });
  let carregou = false;
  async function alternar() {
    const abrir = grade.hidden;
    grade.hidden = !abrir;
    if (!abrir || carregou) return;
    grade.replaceChildren(h("p", { class: "detalhe" }, "Carregando..."));
    const r = await pedir<FotoProduto[]>({ tipo: "fotosProduto", produtoId: p.id });
    if (!r.ok) {
      if (r.erro.includes("sessão")) return perderSessao(r.erro);
      grade.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    carregou = true;
    grade.replaceChildren(
      ...r.dados.map((f, i) => {
        const rotulo = `Anexar foto ${i + 1} de ${p.nome}${f.variacao ? `, ${f.variacao}` : ""}`;
        const b = h("button", { class: "foto", type: "button", "aria-label": rotulo, title: f.variacao ?? `Foto ${i + 1}` }, imagemOuIcone(f.url, () => iconeDoItem("imagem"), undefined, `produto-fotos/${f.path}`));
        b.addEventListener("click", () => void anexarFoto(p, f.path, b));
        return b;
      }),
    );
  }
  return { el: grade, alternar };
}

export function linhaProduto(p: ProdutoBusca) {
  const figura = p.capa ? capa(p) : iconeDoProduto();
  const variacoes = p.variacoes.length > 0 ? listaDeVariacoes(p) : null;
  const total = p.totalFotos ?? (p.capaPath ? 1 : 0);
  const grade = total > 1 ? gradeDeFotos(p) : null;
  const inserir = botaoLinha(
    "Inserir",
    p.nome,
    () => {
      if (!variacoes) return inserirProduto(p);
      variacoes.hidden = !variacoes.hidden;
      inserir.setAttribute("aria-expanded", String(!variacoes.hidden));
    },
    true,
  );
  if (variacoes) inserir.setAttribute("aria-expanded", "false");
  const menu: ItemDeMenu[] = [{ rotulo: "Copiar", fazer: () => copiarTexto(formatarMensagem(p)) }];
  if (grade) menu.push({ rotulo: `Fotos (${total})`, fazer: () => grade.alternar() });
  return h(
    "div",
    { class: "produto-lista" },
    linha({ icone: figura, titulo: p.nome, detalhe: detalheDoProduto(p), acoes: [p.capaPath ? botaoFoto(p, p.capaPath) : null, inserir], menu }),
    variacoes,
    grade ? grade.el : null,
  );
}
