// Aba Responder: a sugestão pela última mensagem do cliente, a busca em tudo e uma lista só com
// mensagens, arquivos e produtos. Favoritos primeiro (a ordem dos chips e do Alt). Cada clique faz uma
// coisa só; quem envia é o dono.
import { BASE_LOJA } from "./config.ts";
import { pedir, type EstadoDaAba } from "./mensagens.ts";
import { formatarMensagem, type ProdutoBusca } from "./formatar.ts";
import { preencherVariaveis, type RespostaPronta } from "./respostas.ts";
import type { FavoritoDaBarra, RespostasDaConta } from "./respostas-db.ts";
import { RODAPE_ITENS_GRATIS, SEM_BLOQUEIOS, itensGuardados } from "./plano-db.ts";
import type { MidiaPainel } from "./midias-db.ts";
import { icone } from "./icones.ts";
import { avisar, botaoTexto, cabecaDoGrupo, h } from "./ui.ts";
import { anexarComBotao, bytesDaMidia, enviarAudioDeVoz, inserirNaConversa, marcarBotaoDeAudio } from "./acoes.ts";
import { avisarMudanca } from "./ajustes.ts";
import { detalheDoArquivo, detalheDoProduto, ordemDaPaleta, primeiroNome, type ItemDaPaleta } from "./regras-painel.ts";
import { formatarDuracao } from "../../src/lib/midias.ts";
import {
  botaoFoto,
  botaoLinha,
  botaoOuvir,
  copiarTexto,
  iconeDoItem,
  inserirProduto,
  linha,
  linhaGuardada,
  linhaProduto,
  listaDeVariacoes,
  miniaturaMidia,
  soltarAudio,
  type ItemDeMenu,
} from "./painel-linhas.ts";

// linhas desenhadas de cada vez (o catálogo pode ter centenas de produtos)
const POR_VEZ = 60;

type Item = ItemDaPaleta & ({ tipo: "mensagem"; de: RespostaPronta } | { tipo: MidiaPainel["tipo"]; de: MidiaPainel } | { tipo: "produto"; de: ProdutoBusca });

const PALAVRA_DO_TIPO = { audio: "áudio", imagem: "imagem foto", video: "vídeo", documento: "documento" } as const;

export function secaoResponder(aoPerderSessao: (erro: string) => void) {
  const campo = h("input", { type: "search", placeholder: "Buscar em tudo", "aria-label": "Buscar em tudo", autocomplete: "off" });
  const lista = h("div", { class: "grupo" });
  const cartaoSugestao = h("div", { class: "sugestao-produto", hidden: "" });
  let conta: RespostasDaConta | null = null;
  let midias: MidiaPainel[] = [];
  let produtos: ProdutoBusca[] = [];
  let ordemDosFavoritos: string[] = [];
  let estado: EstadoDaAba | null = null;
  let emCurso: Promise<void> | null = null;
  let visiveis = POR_VEZ;

  const atualizar = botaoTexto("Atualizar", () => carregar(true));
  const guardados = () => itensGuardados(conta?.bloqueados ?? SEM_BLOQUEIOS);

  // muda na hora e volta se o banco recusar; a barra do WhatsApp recarrega
  async function favoritar(qual: "mensagem" | "midia", alvo: { id: string; favorito?: boolean }) {
    const novo = !alvo.favorito;
    alvo.favorito = novo;
    desenhar();
    const r = await pedir({ tipo: "favoritar", qual, id: alvo.id, favorito: novo });
    if (!r.ok) {
      alvo.favorito = !novo;
      desenhar();
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      return avisar(r.erro, true);
    }
    avisarMudanca();
  }
  const itemFavorito = (qual: "mensagem" | "midia", alvo: { id: string; favorito?: boolean }): ItemDeMenu => ({
    rotulo: alvo.favorito ? "Tirar dos favoritos" : "Favoritar",
    fazer: () => favoritar(qual, alvo),
  });

  function linhaMensagem(r: RespostaPronta) {
    const texto = () => preencherVariaveis(r.texto, conta!.dados);
    const ligadas = midias.filter((m) => m.resposta_id === r.id && !guardados().has(m.id));
    const menu: ItemDeMenu[] = [
      { rotulo: "Copiar", fazer: () => copiarTexto(texto()) },
      itemFavorito("mensagem", r),
      ...ligadas.map((m) => ({
        rotulo: `Anexar ${m.titulo}`,
        fazer: () => {
          const b = h("button", { type: "button" }, m.titulo);
          if (m.tipo === "audio") return void enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), b, aoPerderSessao, m.duracao ? formatarDuracao(m.duracao) : "");
          return void anexarComBotao({ tipo: "anexarMidia", id: m.id }, b, aoPerderSessao);
        },
      })),
    ];
    return linha({
      icone: iconeDoItem("mensagem"),
      titulo: r.titulo,
      detalhe: r.atalho ? `/${r.atalho}` : "Mensagem",
      acoes: [botaoLinha("Inserir", r.titulo, () => inserirNaConversa(texto(), aoPerderSessao))],
      menu,
    });
  }

  function linhaArquivo(m: MidiaPainel) {
    let acoes: Node[];
    if (m.tipo === "audio") {
      // WhatsApp: "Voz" manda como mensagem de voz; Facebook: "Anexar" (o rótulo troca sozinho)
      const voz = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Anexar ${m.titulo}` }, "Anexar");
      marcarBotaoDeAudio(voz, true, m.titulo);
      voz.addEventListener("click", () => enviarAudioDeVoz(m.titulo, () => bytesDaMidia(m.id), voz, aoPerderSessao, m.duracao ? formatarDuracao(m.duracao) : ""));
      acoes = [botaoOuvir(m), voz];
    } else {
      const anexar = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Anexar ${m.titulo}` }, "Anexar");
      anexar.addEventListener("click", () => anexarComBotao({ tipo: "anexarMidia", id: m.id }, anexar, aoPerderSessao));
      acoes = [anexar];
    }
    return linha({ icone: miniaturaMidia(m), titulo: m.titulo, detalhe: detalheDoArquivo(m), acoes, menu: [itemFavorito("midia", m)] });
  }

  function itens(): Item[] {
    const todos: Item[] = [
      ...(conta?.respostas ?? []).map((r): Item => ({
        tipo: "mensagem",
        id: r.id,
        titulo: r.titulo,
        detalhe: "",
        atalho: r.atalho,
        favorito: !!r.favorito && !guardados().has(r.id),
        busca: `${r.texto} ${r.atalho ?? ""} mensagem`,
        de: r,
      })),
      ...midias.map((m): Item => ({ tipo: m.tipo, id: m.id, titulo: m.titulo, detalhe: "", favorito: !!m.favorito && !guardados().has(m.id), busca: PALAVRA_DO_TIPO[m.tipo], de: m })),
      ...produtos.map((p): Item => ({ tipo: "produto", id: p.id, titulo: p.nome, detalhe: "", busca: `${p.marca ?? ""} ${p.sku ?? ""} produto`, de: p })),
    ];
    // favoritos na ordem dos chips (a do Alt)
    const posicao = (i: Item) => {
      const n = ordemDosFavoritos.indexOf(i.id);
      return i.favorito && n >= 0 ? n : ordemDosFavoritos.length;
    };
    return todos.sort((a, b) => posicao(a) - posicao(b));
  }

  function linhaDe(i: Item) {
    if (i.tipo === "produto") return linhaProduto(i.de);
    if (guardados().has(i.id)) return linhaGuardada(i.tipo === "mensagem" ? iconeDoItem("mensagem") : miniaturaMidia(i.de as MidiaPainel), i.titulo);
    return i.tipo === "mensagem" ? linhaMensagem(i.de as RespostaPronta) : linhaArquivo(i.de as MidiaPainel);
  }

  const gerenciar = () => h("a", { class: "texto-marca pequeno gerenciar", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" }, "Gerenciar no Marcon", icone("externo", 14));

  function desenhar() {
    if (!conta) return;
    const todos = itens();
    if (todos.length === 0) {
      lista.replaceChildren(
        cabecaDoGrupo("Mensagens, mídias e produtos", atualizar),
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nada salvo ainda"),
            "Crie mensagens e arquivos no Marcon. Eles aparecem aqui.",
            h("div", { class: "vazio-acao" }, h("a", { class: "btn btn-principal", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" }, "Gerenciar no Marcon")),
          ),
        ),
      );
      return;
    }
    const achados = ordemDaPaleta(todos, campo.value.trim().replace(/^\//, ""), todos.length);
    const resto = achados.length - visiveis;
    const mais = resto > 0 ? h("button", { class: "btn btn-secundario", type: "button" }, "Mostrar mais") : null;
    mais?.addEventListener("click", () => {
      visiveis += POR_VEZ;
      desenhar();
    });
    lista.replaceChildren(
      cabecaDoGrupo("Mensagens, mídias e produtos", atualizar),
      achados.length === 0
        ? h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra."))
        : h("div", { class: "cartao lista-linhas" }, ...achados.slice(0, visiveis).map(linhaDe)),
      ...(mais ? [mais] : []),
      ...(conta.bloqueados?.gratis ? [h("p", { class: "grupo-rodape" }, RODAPE_ITENS_GRATIS)] : []),
      gerenciar(),
    );
  }

  // o produto que o cliente citou na última mensagem (só WhatsApp, conversa individual)
  function desenharSugestao() {
    const s = estado?.sugestao ?? null;
    cartaoSugestao.hidden = !s || !estado?.conversa;
    if (!s || !estado?.conversa) return cartaoSugestao.replaceChildren();
    const p = s.produto;
    const variacoes = p.variacoes.length > 0 ? listaDeVariacoes(p) : null;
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
    cartaoSugestao.replaceChildren(
      h("p", { class: "sugestao-topo" }, icone("brilho", 14), `${primeiroNome(estado.conversa.nome)} falou de "${s.palavra}"`),
      h(
        "div",
        { class: "sugestao-corpo" },
        h("div", { class: "info" }, h("span", { class: "nome", title: p.nome }, p.nome), h("span", { class: "detalhe" }, detalheDoProduto(p))),
        h("div", { class: "acoes-lista" }, p.capaPath ? botaoFoto(p, p.capaPath, "Foto e texto") : null, inserir),
      ),
      ...(variacoes ? [variacoes] : []),
    );
  }

  // pedido que chega durante outro espera ele acabar e carrega de novo (item salvo agora aparece)
  async function carregar(manual = false): Promise<void> {
    if (emCurso) {
      await emCurso.catch(() => {});
      if (manual) return;
    }
    const agora = (async () => {
      atualizar.disabled = true;
      atualizar.textContent = "Atualizando...";
      if (!conta) lista.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
      const [r, m, c, f] = await Promise.all([
        pedir<RespostasDaConta>({ tipo: "respostas" }),
        pedir<MidiaPainel[]>({ tipo: "midias" }),
        pedir<ProdutoBusca[]>({ tipo: "catalogo" }),
        pedir<FavoritoDaBarra[]>({ tipo: "favoritos" }),
      ]);
      atualizar.disabled = false;
      atualizar.textContent = "Atualizar";
      const erro = !r.ok ? r.erro : !m.ok ? m.erro : !c.ok ? c.erro : null;
      if (erro) {
        if (erro.includes("sessão")) return aoPerderSessao(erro);
        if (conta) avisar(erro, true);
        else lista.replaceChildren(h("p", { class: "erro-campo" }, erro));
        return;
      }
      if (r.ok) conta = r.dados;
      if (m.ok) midias = m.dados;
      if (c.ok) produtos = c.dados;
      ordemDosFavoritos = f.ok ? f.dados.map((x) => x.id) : [];
      desenhar();
      if (manual) avisar("Lista atualizada.");
    })().finally(() => {
      if (emCurso === agora) emCurso = null;
    });
    emCurso = agora;
    return agora;
  }

  campo.addEventListener("input", () => {
    visiveis = POR_VEZ;
    desenhar();
  });
  const el = h(
    "div",
    { class: "secao" },
    cartaoSugestao,
    h("div", { class: "busca" }, icone("busca"), campo, h("kbd", { class: "tecla" }, "/")),
    lista,
  );

  // "/" com o foco no painel (fora de um campo) vai para a busca
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "/" || el.hidden || !el.isConnected) return;
    const alvo = ev.target as HTMLElement | null;
    if (alvo?.closest("input, textarea, select, [contenteditable]")) return;
    ev.preventDefault();
    campo.focus();
  });

  return {
    el,
    carregar,
    focar: () => campo.focus(),
    carregou: () => conta !== null,
    parar: soltarAudio,
    estado(novo: EstadoDaAba | null) {
      const mudou = JSON.stringify([novo?.sugestao, novo?.conversa?.nome]) !== JSON.stringify([estado?.sugestao, estado?.conversa?.nome]);
      estado = novo;
      if (mudou) desenharSugestao();
    },
  };
}
