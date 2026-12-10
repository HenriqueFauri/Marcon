// Painel do Marcon (painel lateral do navegador ou embutido no WhatsApp). Tela simples em DOM puro:
// todo texto vindo do banco entra por textContent, nunca como HTML.
import { BASE_LOJA } from "./config.ts";
import { estoqueTotal, formatarPreco, type ProdutoBusca } from "./formatar.ts";
import { pedir, type EstadoDaAba, type Sessao } from "./mensagens.ts";
import {
  assinaturaDaVenda,
  canalPadrao,
  CANAIS_SUGERIDOS,
  emCentavos,
  filtrarClientes,
  FORMAS_SUGERIDAS,
  hojeBrasilISO,
  lerPreco,
  mascaraDinheiro,
  MAX_PARCELAS,
  MAX_QUANTIDADE,
  semAcento,
  soDigitos,
  somarMeses,
  sugestoesExtras,
  totalDaVenda,
  validarVendaRapida,
  type ClienteBusca,
  type DadosDaVenda,
  type ItemVendaRapida,
  type Opcao,
  type RespostaVenda,
  type TipoPagamento,
  type VendaFeita,
  type VendaRapida,
} from "./venda.ts";
import type { DadosConta } from "./conta-db.ts";
import { icone, iconeGoogle, type NomeIcone } from "./icones.ts";
import { avisar, botaoTexto, cabecalhoEditor, confirmarApagar, criarAviso, grupo, h, menuFlutuante, segmentado } from "./ui.ts";
import { seloAmbiente } from "./cabeca.ts";
import { secaoFluxos } from "./painel-fluxos.ts";
import { atualizarDestino, inserirNaConversa } from "./acoes.ts";
import { CHAVE_FLUXOS_LIGADOS, gravarAjustes, gravarEscolhaDeTema, lerAjustes, lerEscolhaDeTema, seguirTema } from "./ajustes.ts";
import { casarCliente, ofertaVendavel, type EscolhaTema, type Oferta, type Site } from "./regras-painel.ts";
import { aoPerderASessao, capa, imagemOuIcone, inicialDe, linhaProduto } from "./painel-linhas.ts";
import { secaoResponder } from "./painel-responder.ts";
import { estadoDaAba, iniciarEstado, lerEstado, ouvirEstado } from "./painel-estado.ts";

const app = document.getElementById("app")!;
const parametros = new URLSearchParams(location.search);
const embutido = parametros.get("modo") === "embutido";
const site: Site = parametros.get("site") === "facebook" ? "facebook" : "whatsapp";

// Tema: Automático (segue o site), Claro ou Escuro
seguirTema(site);

// Topo antes de entrar (ou enquanto carrega): a marca do Marcon
function topo() {
  return h(
    "header",
    { class: "topo" },
    h("div", { class: "marca-inicial", "aria-hidden": "true" }, "M"),
    h("div", { class: "marca-textos" }, h("p", { class: "marca-negocio" }, "UseMarcon")),
    seloAmbiente(),
    botaoFechar(),
  );
}

function botaoFechar() {
  return embutido ? h("button", { class: "fechar", type: "button", "aria-label": "Fechar painel", on: { click: () => pedir({ tipo: "fecharPainel" }) } }, icone("fechar")) : null;
}

// A conta num lugar só: o botão com a inicial do negócio abre o menu com nome do negócio e do dono,
// email (uma vez), Seu plano, o tema (Automático, Claro ou Escuro), Gerenciar, Ajustes e Sair.
function menuDaConta(email: string, aoSair: () => Promise<void>, aoAjustes: () => void) {
  const negocio = h("p", { class: "marca-negocio" }, "Marcon");
  const dono = h("p", { class: "marca-dono", hidden: "" }, "");
  const cabeca = h("div", { class: "menu-cabeca" }, negocio, dono);
  const emailNoMenu = h("p", { class: "menu-email" }, email);
  const selo = h("span", { class: "selo-plano" }, "...");
  const plano = h("a", { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/assinatura`, target: "_blank", rel: "noopener" }, h("span", {}, "Seu plano"), selo);
  const temas: [EscolhaTema, string, NomeIcone][] = [
    ["auto", "Automático", "contraste"],
    ["light", "Claro", "sol"],
    ["dark", "Escuro", "lua"],
  ];
  const botoesTema = temas.map(([valor, rotulo, nomeIcone]) => {
    const b = h("button", { type: "button", "aria-pressed": "false", "data-tema": valor }, icone(nomeIcone, 14), rotulo);
    b.addEventListener("click", () => {
      marcarTema(valor);
      void gravarEscolhaDeTema(valor);
    });
    return b;
  });
  const marcarTema = (valor: EscolhaTema) => {
    for (const b of botoesTema) b.setAttribute("aria-pressed", String(b.dataset.tema === valor));
  };
  void lerEscolhaDeTema().then(marcarTema);
  const temaLinha = h("div", { class: "menu-tema" }, h("div", { class: "tema", role: "group", "aria-label": "Tema" }, ...botoesTema));
  const gerenciar = h(
    "a",
    { class: "menu-linha", role: "menuitem", href: `${BASE_LOJA}/zap`, target: "_blank", rel: "noopener" },
    h("span", { class: "com-icone" }, icone("externo"), "Gerenciar no Marcon"),
  );
  const ajustes = h("button", { class: "menu-linha", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("ajustes"), "Ajustes"));
  const sair = h("button", { class: "menu-linha sair", type: "button", role: "menuitem" }, h("span", { class: "com-icone" }, icone("sair"), "Sair"));
  const menu = h("div", { class: "menu-conta menu-do-dono", role: "menu", "aria-label": "Conta", hidden: "" }, cabeca, emailNoMenu, plano, temaLinha, gerenciar, ajustes, sair);

  // dois botões abrem o mesmo menu: o da linha Quem recebe e o do Recolhido
  const botoes: HTMLButtonElement[] = [];
  const fechadores: (() => void)[] = [];
  const fechar = () => {
    for (const f of fechadores) f();
  };
  function botao(classe: string) {
    const b = h("button", { class: classe, type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": "Conta", title: "Conta" }, "M");
    botoes.push(b);
    fechadores.push(menuFlutuante(b, menu).fechar);
    return b;
  }
  gerenciar.addEventListener("click", () => fechar());
  ajustes.addEventListener("click", () => {
    fechar();
    aoAjustes();
  });
  sair.addEventListener("click", async () => {
    sair.disabled = true;
    fechar();
    await aoSair();
  });
  // no Recolhido o quadro alarga enquanto o menu está aberto
  new MutationObserver(() => {
    const recolhido = document.body.classList.contains("recolhido");
    document.body.classList.toggle("menu-aberto", !menu.hidden && recolhido);
    if (recolhido || menu.hidden) void pedir({ tipo: "menuRecolhido", aberto: !menu.hidden && recolhido });
  }).observe(menu, { attributes: true, attributeFilter: ["hidden"] });

  return {
    botao,
    menu,
    fechar,
    mostrar(conta: DadosConta | null) {
      if (!conta) {
        plano.remove();
        return;
      }
      negocio.textContent = conta.nomeNegocio;
      for (const b of botoes) b.textContent = conta.nomeNegocio.trim().charAt(0).toUpperCase() || "M";
      const temNome = Boolean(conta.nome) && conta.nome !== conta.email;
      dono.hidden = !temNome;
      dono.textContent = temNome ? conta.nome : "";
      emailNoMenu.textContent = conta.email || email;
      if (!conta.plano) plano.remove();
      else {
        selo.textContent = conta.plano.texto;
        selo.className = `selo-plano tom-${conta.plano.tom}`;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Entrar

function telaEntrar(erroInicial?: string) {
  document.body.classList.remove("lateral", "recolhido", "menu-aberto");
  const email = h("input", { class: "campo-linha", type: "email", placeholder: "Email", autocomplete: "username", "aria-label": "Email" });
  const senha = h("input", { class: "campo-linha", type: "password", placeholder: "Senha", autocomplete: "current-password", "aria-label": "Senha" });
  const erro = h("p", { class: "erro-campo", role: "alert" }, erroInicial ?? "");
  const botao = h("button", { class: "btn btn-principal", type: "submit" }, "Entrar");
  const mostrar = h("button", { class: "mostrar-senha", type: "button", "aria-label": "Mostrar senha", "aria-pressed": "false" }, "Mostrar");
  const volta = (visivel: boolean) => {
    senha.type = visivel ? "text" : "password";
    mostrar.textContent = visivel ? "Ocultar" : "Mostrar";
    mostrar.setAttribute("aria-label", visivel ? "Ocultar senha" : "Mostrar senha");
    mostrar.setAttribute("aria-pressed", String(visivel));
  };
  mostrar.addEventListener("click", () => {
    volta(senha.type === "password");
    senha.focus();
  });
  const textoGoogle = h("span", {}, "Continuar com Google");
  // fora do form: Enter nos campos envia o email, não abre o Google
  const google = h(
    "button",
    {
      class: "btn btn-google",
      type: "button",
      on: {
        click: async () => {
          google.disabled = true;
          textoGoogle.textContent = "Aguarde...";
          erro.textContent = "";
          const r = await pedir<Sessao | "aba">({ tipo: "entrarGoogle" });
          google.disabled = false;
          textoGoogle.textContent = "Continuar com Google";
          if (!r.ok) erro.textContent = r.erro;
          else if (r.dados === "aba") erro.textContent = "Termine o login na aba que abriu. Depois volte aqui.";
          else telaPrincipal(r.dados);
        },
      },
    },
    iconeGoogle(),
    textoGoogle,
  );

  const form = h(
    "form",
    {
      class: "form-entrar",
      on: {
        submit: async (e) => {
          e.preventDefault();
          if (!email.value.trim() || !senha.value) {
            erro.textContent = "Preencha email e senha.";
            return;
          }
          botao.disabled = true;
          botao.textContent = "Entrando...";
          erro.textContent = "";
          const r = await pedir<Sessao>({ tipo: "entrar", email: email.value, senha: senha.value });
          senha.value = "";
          volta(false);
          botao.disabled = false;
          botao.textContent = "Entrar";
          if (r.ok) telaPrincipal(r.dados);
          else erro.textContent = r.erro;
        },
      },
    },
    h("div", { class: "cartao" }, email, h("div", { class: "campo-senha" }, senha, mostrar)),
    erro,
    botao,
  );

  app.replaceChildren(
    topo(),
    h(
      "section",
      { class: "tela-entrar" },
      h("h1", { class: "titulo-editor" }, "Entrar"),
      google,
      h("div", { class: "divisor-ou", role: "separator" }, h("span", { class: "divisor-linha" }), h("span", { class: "divisor-texto" }, "ou com email"), h("span", { class: "divisor-linha" })),
      form,
      h("a", { class: "link-discreto", href: `${BASE_LOJA}/login`, target: "_blank", rel: "noopener" }, "Criar conta ou recuperar senha"),
    ),
  );
  email.focus();
}

// ---------------------------------------------------------------------------------------------
function rotuloEstoque(qtd: number) {
  if (qtd <= 0) return h("span", { class: "estado-aviso" }, "Zerado");
  return h("span", { class: "estado-positivo" }, qtd === 1 ? "1 em estoque" : `${qtd} em estoque`);
}

// switch verde do iOS (o Interruptor do app)
function interruptor(titulo: string, ligado: boolean, aoMudar: (v: boolean) => void, ajuda?: string, compacto = false) {
  const entrada = h("input", { type: "checkbox", role: "switch" });
  entrada.checked = ligado;
  entrada.addEventListener("change", () => aoMudar(entrada.checked));
  return h(
    "label",
    { class: compacto ? "interruptor compacto" : "interruptor" },
    h("span", { class: "info" }, h("span", { class: "nome" }, titulo), ajuda ? h("span", { class: "detalhe" }, ajuda) : null),
    entrada,
    h("span", { class: "trilho", "aria-hidden": "true" }),
  );
}

// ---------------------------------------------------------------------------------------------
// Vender: espelho de "Nova venda" do app (lista inicial, variações recolhidas, carrinho com
// máscara de centavos, À vista / A prazo, Forma/Canal com sugestões, Desconto, Outros gastos, Data,
// lucro estimado e chave idempotente).

interface ItemCarrinho {
  chave: string; // produto ou produto:variação
  produtoId: string;
  variacaoId: string | null;
  nome: string;
  rotulo: string | null;
  foto: string | null;
  fotoPath: string | null;
  custo: number;
  estoque: number;
  quantidade: number;
  preco: string; // como está no campo ("49,90")
}

// "Você ofereceu agora": o que o dono mandou nesta conversa entra na venda com 1 un, a menos que tire
const foraDaVenda = new Set<string>();
let oferecidos: Oferta[] = [];

// A venda em andamento é da conta que a montou. Se a sessão cai e a mesma conta volta, tudo fica
// (carrinho, cliente e chave: tentar de novo não duplica). Outra conta ou Sair limpa tudo.
const carrinho: ItemCarrinho[] = [];
let tentativa: { chave: string; assinatura: string } | null = null;
// daConversa: id da conversa que preencheu o campo (null quando o dono digitou)
let clienteDaVenda: { escolhido: ClienteBusca | null; texto: string; daConversa: string | null } = { escolhido: null, texto: "", daConversa: null };
let conversaDaVenda: string | null = null;
let contaDaVenda: string | null = null;

function limparVenda() {
  carrinho.length = 0;
  tentativa = null;
  clienteDaVenda = { escolhido: null, texto: "", daConversa: null };
  conversaDaVenda = null;
  foraDaVenda.clear();
  oferecidos = [];
}

function vendaDaConta(email: string) {
  if (contaDaVenda !== email) limparVenda();
  contaDaVenda = email;
}

function precoNoCampo(valor: number) {
  return (Math.round(valor * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function secaoVender(aoPerderSessao: (erro: string) => void) {
  const el = h("div", { class: "secao" });
  let dados: DadosDaVenda | null = null;
  let carregando: Promise<void> | null = null;
  let enviando = false;

  // Estado dos campos de pagamento e resumo
  let tipoPagamento: TipoPagamento = "a_vista";
  let formaEscolhida = false;
  let canalEscolhido = false;
  let vencimentoEditado = false;

  // Lista inicial de produtos (página 0, mostra 8 e soma 20 a cada "Mostrar mais produtos")
  let catalogo: ProdutoBusca[] = [];
  let paginaCatalogo = 0;
  let temMaisCatalogo = false;
  let visiveisCatalogo = 8;
  let carregandoProdutos = false;
  const abertasVars = new Set<string>();

  const campoBusca = h("input", { type: "search", placeholder: "Produto, marca ou SKU", "aria-label": "Buscar produto para vender", autocomplete: "off" });
  const listaProdutosEl = h("div", { class: "grupo" });
  const itensEl = h("section", { class: "grupo" });
  const oferecidosEl = h("section", { class: "grupo", hidden: "" });

  // SelectOuTexto: cadastrados + sugestões ainda não cobertas + "Outro (digitar)"
  function criarSelectOuTexto(rotulo: string, placeholderOutro: string, sugestoesLista: readonly string[], aoMudar: () => void) {
    const sel = h("select", { class: "seletor", "aria-label": rotulo });
    const outroInput = h("input", { class: "campo", type: "text", placeholder: placeholderOutro, "aria-label": `${rotulo} (digitar)`, maxlength: "60", hidden: "" });
    let opcoesAtuais: Opcao[] = [];

    function popular(opcoes: Opcao[], valorInicial?: { id?: string | null; sug?: string | null }) {
      opcoesAtuais = opcoes;
      const extras = sugestoesExtras(opcoes, sugestoesLista);
      const antes = sel.value;
      sel.replaceChildren(
        h("option", { value: "" }, "Escolher"),
        ...opcoes.map((o) => h("option", { value: o.id }, o.nome)),
        ...extras.map((n) => h("option", { value: `sug:${n}` }, n)),
        h("option", { value: "__outro" }, "Outro (digitar)"),
      );
      if (valorInicial?.id && opcoes.some((o) => o.id === valorInicial.id)) sel.value = valorInicial.id;
      else if (valorInicial?.sug && extras.includes(valorInicial.sug)) sel.value = `sug:${valorInicial.sug}`;
      else if (valorInicial) sel.value = "";
      else if ([...sel.options].some((o) => o.value === antes)) sel.value = antes;
      outroInput.hidden = sel.value !== "__outro";
    }

    sel.addEventListener("change", () => {
      outroInput.hidden = sel.value !== "__outro";
      if (!outroInput.hidden) outroInput.focus();
      aoMudar();
    });
    outroInput.addEventListener("input", aoMudar);

    function ler(): { id: string | null; nome: string | null } {
      if (sel.value === "__outro") return { id: null, nome: outroInput.value.replace(/\s+/g, " ").trim() || null };
      if (sel.value.startsWith("sug:")) return { id: null, nome: sel.value.slice(4) };
      if (sel.value && opcoesAtuais.some((o) => o.id === sel.value)) return { id: sel.value, nome: null };
      return { id: null, nome: null };
    }

    function resetar() {
      sel.value = "";
      outroInput.value = "";
      outroInput.hidden = true;
    }

    const linha = h("div", {}, h("label", { class: "linha-seletor" }, h("span", {}, rotulo), sel), h("div", { class: "linha", hidden: "" }, outroInput));
    const wrapOutro = linha.lastElementChild as HTMLElement;
    const atualizarVisibilidadeOutro = () => (wrapOutro.hidden = sel.value !== "__outro");
    sel.addEventListener("change", atualizarVisibilidadeOutro);

    return {
      linha,
      sel,
      popular(opcoes: Opcao[], valorInicial?: { id?: string | null; sug?: string | null }) {
        popular(opcoes, valorInicial);
        atualizarVisibilidadeOutro();
      },
      ler,
      resetar() {
        resetar();
        atualizarVisibilidadeOutro();
      },
    };
  }

  const forma = criarSelectOuTexto("Forma", "Como o cliente pagou", FORMAS_SUGERIDAS, () => {
    formaEscolhida = true;
    atualizarResumo();
  });
  const canal = criarSelectOuTexto("Canal", "Onde você vendeu", CANAIS_SUGERIDOS, () => {
    canalEscolhido = true;
    atualizarResumo();
  });

  window.addEventListener("marcon-destino", (ev) => {
    const onde = (ev as CustomEvent<string | null>).detail;
    if (!dados || canalEscolhido || !onde || linhasDaVenda().length > 0) return;
    const isFb = onde === "facebook";
    const sugerido = canalPadrao(dados.canais, isFb ? "facebook" : "whatsapp");
    canal.popular(dados.canais, sugerido ? { id: sugerido.id } : { sug: isFb ? "Facebook Marketplace" : "WhatsApp" });
  });

  // Campos À prazo
  const entradaInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Entrada (R$)" });
  entradaInput.addEventListener("input", () => {
    entradaInput.value = mascaraDinheiro(entradaInput.value);
    atualizarResumo();
  });
  const parcelasInput = h("input", { class: "seletor", type: "number", min: "1", max: String(MAX_PARCELAS), step: "1", inputmode: "numeric", value: "2", "aria-label": "Parcelas" });
  parcelasInput.addEventListener("input", atualizarResumo);
  const vencimentoInput = h("input", { class: "seletor", type: "date", "aria-label": "Primeiro vencimento" });
  vencimentoInput.value = somarMeses(hojeBrasilISO(), 1);
  vencimentoInput.addEventListener("input", () => {
    vencimentoEditado = true;
    atualizarResumo();
  });
  const blocoPrazo = h(
    "div",
    { class: "grupo", hidden: "" },
    h(
      "div",
      { class: "cartao" },
      h("label", { class: "linha-seletor" }, h("span", {}, "Entrada (R$)"), entradaInput),
      h("label", { class: "linha-seletor" }, h("span", {}, "Parcelas"), parcelasInput),
      h("label", { class: "linha-seletor com-data" }, h("span", {}, "Primeiro vencimento"), vencimentoInput),
    ),
  );

  // Desconto, Outros gastos, Data da venda
  const descontoInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Desconto (R$)" });
  descontoInput.addEventListener("input", () => {
    descontoInput.value = mascaraDinheiro(descontoInput.value);
    atualizarResumo();
  });
  const outrosGastosInput = h("input", { class: "seletor", type: "text", inputmode: "numeric", placeholder: "0,00", "aria-label": "Outros gastos (R$)" });
  outrosGastosInput.addEventListener("input", () => {
    outrosGastosInput.value = mascaraDinheiro(outrosGastosInput.value);
    atualizarResumo();
  });
  let dataEditada = false;
  const dataInput = h("input", { class: "seletor", type: "date", max: hojeBrasilISO(), "aria-label": "Data da venda" });
  dataInput.value = hojeBrasilISO();
  dataInput.addEventListener("input", () => {
    dataEditada = true;
    if (!vencimentoEditado) vencimentoInput.value = somarMeses(dataInput.value || hojeBrasilISO(), 1);
    atualizarResumo();
  });

  // Mais opções: Desconto, Outros gastos e Data da venda ficam recolhidos; abre sozinho quando algum tem valor
  const linhaDesconto = h("label", { class: "linha-seletor" }, h("span", {}, "Desconto (R$)"), descontoInput);
  const linhaOutros = h("label", { class: "linha-seletor" }, h("span", {}, "Outros gastos (R$)"), outrosGastosInput);
  const linhaData = h("label", { class: "linha-seletor com-data" }, h("span", {}, "Data da venda"), dataInput);
  const detalheMaisEl = h("span", { class: "detalhe" });
  const linhaMais = h("button", { class: "linha-mais", type: "button", "aria-expanded": "false", "aria-controls": "vender-extras" }, h("span", {}, "Mais opções"), detalheMaisEl, icone("abaixo", 16));
  const extrasEl = h("div", { class: "cartao", id: "vender-extras", hidden: "" }, linhaDesconto, linhaOutros, linhaData);
  let extrasFechadosPeloDono = false;
  function mostrarExtras(aberto: boolean) {
    extrasEl.hidden = !aberto;
    linhaMais.setAttribute("aria-expanded", String(aberto));
  }
  linhaMais.addEventListener("click", () => {
    extrasFechadosPeloDono = !extrasEl.hidden;
    mostrarExtras(extrasEl.hidden);
    atualizarMais();
  });
  // o que está valendo, para nada ficar escondido sem aviso
  function atualizarMais() {
    const valendo: string[] = [];
    if (emCentavos(lerCampoDinheiro(descontoInput)) > 0) valendo.push("Desconto");
    if (emCentavos(lerCampoDinheiro(outrosGastosInput)) > 0) valendo.push("Outros gastos");
    if (dataEditada) valendo.push("Data");
    if (valendo.length === 0) extrasFechadosPeloDono = false;
    else if (extrasEl.hidden && !extrasFechadosPeloDono) mostrarExtras(true);
    detalheMaisEl.textContent = extrasEl.hidden ? valendo.join(", ") : "";
  }

  // Cliente
  const campoCliente = h("input", { class: "campo-linha", type: "text", placeholder: "Nome ou telefone (opcional)", "aria-label": "Cliente", autocomplete: "off", maxlength: "120" });
  const sugestoes = h("div", { class: "sugestoes-cliente", hidden: "" });
  const clienteRodape = h("p", { class: "grupo-rodape", hidden: "" }, "");

  // Resumo e rodapé; Cliente, Pagamento, Resumo e rodapé só aparecem com item no carrinho
  const resumoGrupoEl = h("section", { class: "grupo" });
  const erroEl = h("p", { class: "erro-campo", role: "alert" });
  const confirmar = h("button", { class: "btn btn-principal", type: "button" }, "Registrar venda");
  const grupoCliente = h("section", { class: "grupo" });
  const grupoPagamento = h("section", { class: "grupo" });
  const rodapeEl = h("div", { class: "rodape-venda glass" }, erroEl, confirmar);

  // ---- busca e catálogo de produtos
  let ultimo = 0;
  let timer: number | undefined;
  let resultadosBusca: ProdutoBusca[] | null = null;

  async function carregarCatalogo(pagina: number) {
    if (carregandoProdutos) return;
    carregandoProdutos = true;
    if (pagina === 0 && catalogo.length === 0) listaProdutosEl.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
    const r = await pedir<{ produtos: ProdutoBusca[]; temMais: boolean }>({ tipo: "listarProdutos", pagina });
    carregandoProdutos = false;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      if (pagina === 0) listaProdutosEl.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      else avisar(r.erro, true);
      return;
    }
    catalogo = pagina === 0 ? r.dados.produtos : [...catalogo, ...r.dados.produtos];
    paginaCatalogo = pagina;
    temMaisCatalogo = r.dados.temMais;
    desenharProdutos();
  }

  async function buscar() {
    const termo = campoBusca.value.trim();
    const n = ++ultimo;
    if (termo.length < 2) {
      resultadosBusca = null;
      desenharProdutos();
      return;
    }
    const r = await pedir<ProdutoBusca[]>({ tipo: "buscar", termo });
    if (n !== ultimo) return;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      return listaProdutosEl.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
    }
    resultadosBusca = r.dados;
    desenharProdutos();
  }

  campoBusca.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(buscar, 250);
  });
  campoBusca.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      buscar();
    }
  });

  function qtdNoCarrinho(chave: string): number {
    return carrinho.find((i) => i.chave === chave)?.quantidade ?? 0;
  }

  function desenharProdutos() {
    const lista = resultadosBusca ?? catalogo.slice(0, visiveisCatalogo);
    if (resultadosBusca === null && catalogo.length === 0) {
      if (carregandoProdutos) return;
      listaProdutosEl.replaceChildren(
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nenhum produto ainda"),
            "Cadastre no Marcon e eles aparecem aqui.",
            h("div", { class: "vazio-acao" }, h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/produtos/novo`, target: "_blank", rel: "noopener" }, "Cadastrar produto")),
          ),
        ),
      );
      return;
    }
    if (resultadosBusca !== null && resultadosBusca.length === 0) {
      listaProdutosEl.replaceChildren(
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra, o SKU ou o código de barras.")),
      );
      return;
    }

    const linhas: Node[] = [];
    for (const p of lista) {
      const totalEst = estoqueTotal(p);
      const miniatura = capa(p);

      if (p.variacoes.length === 0) {
        const zerado = p.estoque <= 0;
        const noCarr = qtdNoCarrinho(p.id);
        const btn = h(
          "button",
          { class: `linha-item linha-produto-vender${zerado ? " zerado" : ""}`, type: "button", ...(zerado ? { disabled: "" } : {}) },
          miniatura,
          h("div", { class: "info" }, h("span", { class: "nome" }, p.nome), h("span", { class: "detalhe" }, `${formatarPreco(p.preco)} · `, rotuloEstoque(p.estoque))),
          noCarr > 0 ? h("span", { class: "selo-plano tom-positive" }, String(noCarr)) : icone("mais", 18),
        );
        if (!zerado) btn.addEventListener("click", () => adicionar(p));
        linhas.push(btn);
      } else {
        const aberta = abertasVars.has(p.id);
        const precos = p.variacoes.map((v) => v.preco);
        const menor = Math.min(...precos);
        const faixa = menor === Math.max(...precos) ? formatarPreco(menor) : `A partir de ${formatarPreco(menor)}`;
        const btnPai = h(
          "button",
          { class: `linha-item linha-produto-vender${totalEst <= 0 ? " zerado" : ""}`, type: "button", "aria-expanded": String(aberta) },
          miniatura,
          h("div", { class: "info" }, h("span", { class: "nome" }, p.nome), h("span", { class: "detalhe" }, `${faixa} · ${p.variacoes.length} ${p.variacoes.length === 1 ? "opção" : "opções"}`)),
          icone(aberta ? "acima" : "abaixo", 16),
        );
        btnPai.addEventListener("click", () => {
          if (abertasVars.has(p.id)) abertasVars.delete(p.id);
          else abertasVars.add(p.id);
          desenharProdutos();
        });
        linhas.push(btnPai);
        if (aberta) {
          for (const v of p.variacoes) {
            const zerado = v.estoque <= 0;
            const noCarr = qtdNoCarrinho(`${p.id}:${v.id}`);
            const btnVar = h(
              "button",
              { class: `linha-item linha-produto-vender variacao-vender${zerado ? " zerado" : ""}`, type: "button", ...(zerado ? { disabled: "" } : {}) },
              h("div", { class: "info" }, h("span", { class: "nome" }, v.nome), h("span", { class: "detalhe" }, `${formatarPreco(v.preco)} · `, rotuloEstoque(v.estoque))),
              noCarr > 0 ? h("span", { class: "selo-plano tom-positive" }, String(noCarr)) : icone("mais", 18),
            );
            if (!zerado) btnVar.addEventListener("click", () => adicionar(p, v.id));
            linhas.push(btnVar);
          }
        }
      }
    }

    const temMaisVisivel = resultadosBusca === null && (visiveisCatalogo < catalogo.length || temMaisCatalogo);
    const mais = temMaisVisivel ? h("button", { class: "btn btn-secundario", type: "button" }, "Mostrar mais produtos") : null;
    mais?.addEventListener("click", async () => {
      visiveisCatalogo += 20;
      if (visiveisCatalogo > catalogo.length && temMaisCatalogo) {
        mais.disabled = true;
        mais.textContent = "Carregando...";
        await carregarCatalogo(paginaCatalogo + 1);
      } else {
        desenharProdutos();
      }
    });

    listaProdutosEl.replaceChildren(
      h("div", { class: "cartao" }, ...linhas),
      ...(mais ? [mais] : []),
    );
  }

  function adicionar(p: ProdutoBusca, variacaoId?: string) {
    const v = variacaoId ? p.variacoes.find((x) => x.id === variacaoId) : undefined;
    if ((v ? v.estoque : p.estoque) <= 0) return;
    const chave = v ? `${p.id}:${v.id}` : p.id;
    const existente = carrinho.find((i) => i.chave === chave);
    if (existente) existente.quantidade += 1;
    else
      carrinho.push({
        chave,
        produtoId: p.id,
        variacaoId: v?.id ?? null,
        nome: p.nome,
        rotulo: v?.nome ?? null,
        foto: p.capa,
        fotoPath: p.capaPath ?? null,
        custo: v ? (v.custo ?? p.custo ?? 0) : (p.custo ?? 0),
        estoque: v ? v.estoque : p.estoque,
        quantidade: 1,
        preco: precoNoCampo(v ? v.preco : p.preco),
      });
    desenharProdutos();
    desenharItens();
  }

  // ---- itens no carrinho
  function desenharItens() {
    const titulo = carrinho.length === 0 ? "Carrinho" : carrinho.length === 1 ? "Carrinho · 1 item" : `Carrinho · ${carrinho.length} itens`;
    if (carrinho.length === 0) {
      itensEl.replaceChildren();
      itensEl.hidden = true;
    } else {
      itensEl.hidden = false;
      itensEl.replaceChildren(
        h("h2", { class: "grupo-titulo" }, titulo),
        h("div", { class: "cartao" }, ...carrinho.map(linhaCarrinho)),
      );
    }
    atualizarResumo();
  }

  function linhaCarrinho(item: ItemCarrinho) {
    const qtd = h("input", { class: "qtd", type: "number", min: "1", step: "1", inputmode: "numeric", "aria-label": `Quantidade de ${item.nome}` });
    qtd.value = String(item.quantidade);
    const preco = h("input", { class: "preco-campo", type: "text", inputmode: "numeric", "aria-label": `Preço de ${item.nome}` });
    preco.value = item.preco;
    const aviso = h("span", { class: "detalhe" });
    const subtotal = h("span", { class: "subtotal" });
    const btnMenos = h("button", { type: "button", "aria-label": item.quantidade <= 1 ? `Tirar ${item.nome}` : `Diminuir ${item.nome}` }, icone(item.quantidade <= 1 ? "lixo" : "menos", 16));

    function refletir() {
      const p = lerPreco(item.preco);
      subtotal.textContent = Number.isFinite(p) ? formatarPreco(totalDaVenda([{ quantidade: item.quantidade, preco_unitario: p }])) : "";
      preco.toggleAttribute("aria-invalid", !Number.isFinite(p));
      if (item.quantidade > item.estoque) {
        aviso.replaceChildren(h("span", { class: "estado-aviso" }, item.estoque <= 0 ? "Zerado" : `Só ${item.estoque} em estoque`));
      } else aviso.replaceChildren(rotuloEstoque(item.estoque));
      btnMenos.setAttribute("aria-label", item.quantidade <= 1 ? `Tirar ${item.nome}` : `Diminuir ${item.nome}`);
      btnMenos.replaceChildren(icone(item.quantidade <= 1 ? "lixo" : "menos", 16));
      atualizarResumo();
    }
    const mudarQtd = (n: number) => {
      if (n < 1) {
        carrinho.splice(carrinho.indexOf(item), 1);
        desenharProdutos();
        desenharItens();
        return;
      }
      item.quantidade = Math.min(MAX_QUANTIDADE, Math.trunc(n) || 1);
      qtd.value = String(item.quantidade);
      desenharProdutos();
      refletir();
    };
    btnMenos.addEventListener("click", () => mudarQtd(item.quantidade - 1));
    qtd.addEventListener("change", () => mudarQtd(Number(qtd.value)));
    preco.addEventListener("input", () => {
      const mascarado = mascaraDinheiro(preco.value);
      preco.value = item.preco = mascarado || "0,00";
      refletir();
    });
    refletir();

    const miniatura = item.foto ? imagemOuIcone(item.foto, () => inicialDe(item.nome), "capa", item.fotoPath ? `produto-fotos/${item.fotoPath}` : undefined) : inicialDe(item.nome);

    return h(
      "div",
      { class: "item-venda" },
      h(
        "div",
        { class: "item-topo" },
        miniatura,
        h("div", { class: "info" }, h("span", { class: "nome" }, item.rotulo ? `${item.nome} (${item.rotulo})` : item.nome), aviso),
      ),
      h(
        "div",
        { class: "controles" },
        h(
          "div",
          { class: "passo" },
          btnMenos,
          qtd,
          h("button", { type: "button", "aria-label": `Aumentar ${item.nome}`, on: { click: () => mudarQtd(item.quantidade + 1) } }, icone("mais", 16)),
        ),
        h("label", { class: "preco-rotulo" }, "R$", preco, icone("lapis", 14)),
      ),
      h(
        "div",
        { class: "item-rodape" },
        h(
          "button",
          {
            class: "texto-perigo pequeno",
            type: "button",
            "aria-label": `Tirar ${item.nome}`,
            on: {
              click: () => {
                carrinho.splice(carrinho.indexOf(item), 1);
                desenharProdutos();
                desenharItens();
              },
            },
          },
          "Tirar",
        ),
        subtotal,
      ),
    );
  }

  // ---- "Você ofereceu agora"
  const naVenda = () => oferecidos.filter((o) => !carrinho.some((i) => i.chave === o.chave));
  // o carrinho mais os oferecidos que continuam marcados
  function linhasDaVenda(): ItemCarrinho[] {
    return [
      ...carrinho,
      ...naVenda()
        .filter((o) => !foraDaVenda.has(o.chave))
        .map((o) => ({ ...o, quantidade: 1, preco: precoNoCampo(o.preco) })),
    ];
  }
  function desenharOferecidos() {
    const lista = naVenda();
    oferecidosEl.hidden = lista.length === 0;
    if (lista.length === 0) return oferecidosEl.replaceChildren();
    oferecidosEl.replaceChildren(
      h("h2", { class: "grupo-titulo" }, "Você ofereceu agora"),
      h(
        "div",
        { class: "cartao" },
        ...lista.map((o) => {
          const dentro = !foraDaVenda.has(o.chave);
          const nome = o.rotulo ? `${o.nome} (${o.rotulo})` : o.nome;
          const marcar = h("button", { class: "marcar", type: "button", "aria-pressed": String(dentro), "aria-label": `Incluir ${nome} na venda` }, icone("confere", 16));
          marcar.addEventListener("click", () => {
            if (foraDaVenda.has(o.chave)) foraDaVenda.delete(o.chave);
            else foraDaVenda.add(o.chave);
            desenharOferecidos();
            atualizarResumo();
          });
          return h(
            "div",
            { class: "linha-lista" },
            capa({ nome: o.nome, capa: o.foto, capaPath: o.fotoPath }),
            h("div", { class: "info" }, h("span", { class: "nome", title: nome }, nome), h("span", { class: "detalhe" }, `1 un · ${formatarPreco(o.preco)}`)),
            h("div", { class: "acoes-lista" }, marcar),
          );
        }),
      ),
    );
  }

  // ---- cliente: a conversa à vista preenche o campo (no WhatsApp, casa o telefone com o cadastro)
  function clienteDaConversa(e: EstadoDaAba | null) {
    const c = e?.conversa ?? null;
    if (!c?.individual) {
      // grupo ou nenhuma conversa: tira o que veio da conversa anterior
      if (!clienteDaVenda.daConversa) return;
      clienteDaVenda = { escolhido: null, texto: "", daConversa: null };
    } else {
      const achado = dados ? casarCliente(dados.clientes, c.numero) : null;
      clienteDaVenda = { escolhido: achado, texto: achado?.nome ?? c.nome, daConversa: c.id };
    }
    campoCliente.value = clienteDaVenda.texto;
    desenharSugestoes();
    atualizarResumo();
  }
  function receberEstado(e: EstadoDaAba | null) {
    const id = e?.conversa?.id ?? null;
    const trocou = id !== conversaDaVenda;
    if (trocou) {
      conversaDaVenda = id;
      foraDaVenda.clear();
    }
    const antes = JSON.stringify(oferecidos);
    oferecidos = e?.ofertas ?? [];
    // o telefone pode chegar depois do nome
    const faltaCasar = !trocou && !!id && clienteDaVenda.daConversa === id && !clienteDaVenda.escolhido && !!e?.conversa?.numero;
    if (trocou || faltaCasar) clienteDaConversa(e);
    if (trocou || antes !== JSON.stringify(oferecidos)) {
      desenharOferecidos();
      atualizarResumo();
    }
  }

  campoCliente.value = clienteDaVenda.texto;
  campoCliente.addEventListener("input", () => {
    clienteDaVenda.escolhido = null;
    clienteDaVenda.daConversa = null;
    clienteDaVenda.texto = campoCliente.value;
    desenharSugestoes();
    atualizarResumo();
  });
  function atualizarRodapeCliente() {
    const daConversa = clienteDaVenda.daConversa ? "Desta conversa" : "";
    if (clienteDaVenda.escolhido) {
      const cadastro = clienteDaVenda.escolhido.telefone ? `Cliente cadastrado · ${clienteDaVenda.escolhido.telefone}` : "Cliente cadastrado";
      clienteRodape.textContent = daConversa ? `${daConversa} · ${cadastro}` : cadastro;
      clienteRodape.hidden = false;
      return;
    }
    if (daConversa) {
      clienteRodape.textContent = daConversa;
      clienteRodape.hidden = false;
      return;
    }
    const termo = campoCliente.value;
    const lista = dados ? filtrarClientes(dados.clientes, termo, 5) : [];
    const soNumero = soDigitos(termo).length > 0 && !/\p{L}/u.test(termo);
    if (tipoPagamento === "a_prazo") {
      clienteRodape.textContent = !termo.trim()
        ? "Obrigatório na venda a prazo."
        : soNumero && lista.length === 0
          ? "Nenhum cliente com esse telefone. Digite o nome."
          : lista.length > 0
            ? "Toque no cliente ou siga com o nome digitado."
            : "Obrigatório na venda a prazo.";
      clienteRodape.hidden = false;
      return;
    }
    clienteRodape.textContent = !termo.trim()
      ? ""
      : soNumero && lista.length === 0
        ? "Nenhum cliente com esse telefone. Digite o nome para vender avulsa."
        : lista.length > 0
          ? "Toque no cliente ou siga com o nome digitado (avulsa)."
          : "Sem cadastro: o nome vai só nesta venda.";
    clienteRodape.hidden = !clienteRodape.textContent;
  }

  function desenharSugestoes() {
    const termo = campoCliente.value;
    // preenchido pela conversa: a lista de cadastrados só abre quando o dono digitar
    if (clienteDaVenda.escolhido || clienteDaVenda.daConversa) {
      sugestoes.replaceChildren();
      sugestoes.hidden = true;
      atualizarRodapeCliente();
      return;
    }
    const lista = dados ? filtrarClientes(dados.clientes, termo, 5) : [];
    sugestoes.replaceChildren(
      ...lista.map((c) =>
        h(
          "button",
          {
            class: "sugestao",
            type: "button",
            on: {
              click: () => {
                clienteDaVenda.escolhido = c;
                clienteDaVenda.daConversa = null;
                campoCliente.value = clienteDaVenda.texto = c.nome;
                desenharSugestoes();
                atualizarResumo();
              },
            },
          },
          h("span", { class: "nome" }, c.nome),
          c.telefone ? h("span", { class: "detalhe" }, c.telefone) : null,
        ),
      ),
    );
    sugestoes.hidden = lista.length === 0;
    atualizarRodapeCliente();
  }

  function lerCampoDinheiro(input: HTMLInputElement): number {
    const p = lerPreco(input.value || "0");
    return Number.isFinite(p) ? p : 0;
  }

  function montarVenda(): Omit<VendaRapida, "chave"> | string {
    const linhas = linhasDaVenda();
    if (linhas.length === 0) return "Adicione pelo menos um produto.";
    const itens: ItemVendaRapida[] = [];
    for (const i of linhas) {
      const p = lerPreco(i.preco);
      if (!Number.isFinite(p)) return `Confira o preço de ${i.nome}.`;
      itens.push({ produto_id: i.produtoId, variacao_id: i.variacaoId, quantidade: i.quantidade, preco_unitario: p });
    }
    const falta = linhas.find((i) => i.quantidade > i.estoque);
    if (falta) {
      return falta.estoque <= 0
        ? `${falta.nome} está zerado.`
        : `Só ${falta.estoque} de ${falta.nome} em estoque. Ajuste a quantidade.`;
    }
    const f = forma.ler();
    const c = canal.ler();
    const nomeLivre = campoCliente.value.replace(/\s+/g, " ").trim();
    const desconto = lerCampoDinheiro(descontoInput);
    const outrosGastos = lerCampoDinheiro(outrosGastosInput);
    const entrada = tipoPagamento === "a_prazo" ? lerCampoDinheiro(entradaInput) : 0;
    const numeroParcelas = tipoPagamento === "a_prazo" ? Number(parcelasInput.value) || 0 : 1;
    const primeiroVencimento = tipoPagamento === "a_prazo" ? vencimentoInput.value || null : null;
    const data = dataEditada ? dataInput.value || null : null;
    return {
      itens,
      formaPagamentoId: f.id,
      formaNome: f.nome,
      canalId: c.id,
      canalNome: c.nome,
      clienteId: clienteDaVenda.escolhido?.id ?? null,
      clienteNome: clienteDaVenda.escolhido ? clienteDaVenda.escolhido.nome : /\p{L}/u.test(nomeLivre) ? nomeLivre : null,
      desconto,
      outrosGastos,
      tipoPagamento,
      numeroParcelas,
      primeiroVencimento,
      entrada,
      data,
    };
  }

  function atualizarResumo() {
    const linhas = linhasDaVenda();
    const itens = linhas.map((i) => ({ quantidade: i.quantidade, preco_unitario: lerPreco(i.preco), custo: i.custo }));
    const validos = itens.every((i) => Number.isFinite(i.preco_unitario));
    const subtotalCent = validos ? Math.round(totalDaVenda(itens) * 100) : 0;
    const descontoCent = emCentavos(lerCampoDinheiro(descontoInput));
    const gastosCent = emCentavos(lerCampoDinheiro(outrosGastosInput));
    const totalCent = Math.max(0, subtotalCent - descontoCent);
    const custoCent = itens.reduce((s, i) => s + i.quantidade * emCentavos(i.custo), 0);
    const lucroCent = totalCent - custoCent - gastosCent;
    const total = totalCent / 100;

    // carrinho vazio: só a busca e os produtos; o resto fica guardado, escondido
    const vazio = linhas.length === 0;
    grupoCliente.hidden = vazio;
    grupoPagamento.hidden = vazio;
    resumoGrupoEl.hidden = vazio;
    rodapeEl.hidden = vazio;
    atualizarMais();

    const linhasResumo: HTMLElement[] = [
      h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Subtotal"), h("span", {}, formatarPreco(subtotalCent / 100))),
    ];
    if (descontoCent > 0) {
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Desconto"), h("span", {}, formatarPreco(descontoCent / 100))));
    }
    if (gastosCent > 0) {
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Outros gastos"), h("span", {}, formatarPreco(gastosCent / 100))));
    }
    linhasResumo.push(
      h("div", { class: "linha-resumo destaque" }, h("span", {}, "Total"), h("span", {}, formatarPreco(total))),
      h(
        "div",
        { class: "linha-resumo" },
        h("span", { class: "detalhe" }, lucroCent < 0 ? "Prejuízo estimado" : "Lucro estimado"),
        h("span", { class: lucroCent < 0 ? "erro-campo" : "estado-positivo" }, formatarPreco(Math.abs(lucroCent) / 100)),
      ),
    );
    if (tipoPagamento === "a_prazo" && linhas.length > 0 && validos) {
      const entCent = emCentavos(lerCampoDinheiro(entradaInput));
      const nParc = Math.max(1, Math.min(MAX_PARCELAS, Math.trunc(Number(parcelasInput.value)) || 1));
      const restanteCent = Math.max(0, totalCent - entCent);
      const parcTexto = `${nParc}x de ${formatarPreco(restanteCent / 100 / nParc)}`;
      const detalhePrazo = entCent > 0 ? `Entrada de ${formatarPreco(entCent / 100)} hoje. ${parcTexto}` : parcTexto;
      linhasResumo.push(h("div", { class: "linha-resumo" }, h("span", { class: "detalhe" }, "Parcelas"), h("span", {}, detalhePrazo)));
    }
    resumoGrupoEl.replaceChildren(h("h2", { class: "grupo-titulo" }, "Resumo"), h("div", { class: "cartao" }, ...linhasResumo));

    if (!enviando) {
      confirmar.disabled = linhas.length === 0 || !validos;
      confirmar.textContent = linhas.length === 0 ? "Registrar venda" : validos ? `Registrar venda · ${formatarPreco(total)}` : "Confira os preços";
    }
    erroEl.textContent = "";
  }

  function resetarFormularioVenda() {
    limparVenda();
    tipoPagamento = "a_vista";
    formaEscolhida = false;
    canalEscolhido = false;
    vencimentoEditado = false;
    campoCliente.value = "";
    descontoInput.value = "";
    outrosGastosInput.value = "";
    entradaInput.value = "";
    parcelasInput.value = "2";
    dataEditada = false;
    extrasFechadosPeloDono = false;
    mostrarExtras(false);
    dataInput.max = hojeBrasilISO();
    dataInput.value = hojeBrasilISO();
    vencimentoInput.value = somarMeses(dataInput.value, 1);
    forma.resetar();
    canal.resetar();
    campoBusca.value = "";
    resultadosBusca = null;
  }

  confirmar.addEventListener("click", async () => {
    if (enviando) return;
    const venda = montarVenda();
    if (typeof venda === "string") {
      erroEl.textContent = venda;
      return;
    }
    const assinatura = assinaturaDaVenda(venda);
    if (!tentativa || tentativa.assinatura !== assinatura) tentativa = { chave: crypto.randomUUID(), assinatura };
    const validada = validarVendaRapida({ ...venda, chave: tentativa.chave });
    if (!validada.ok) {
      erroEl.textContent = validada.erro;
      return;
    }

    const zerados = linhasDaVenda().filter((i) => emCentavos(lerPreco(i.preco)) === 0);
    if (zerados.length > 0) {
      const texto = zerados.length === 1 ? `${zerados[0].nome} está com preço zerado.` : `${zerados.length} itens estão com preço zerado.`;
      if (!(await confirmarApagar("Registrar com preço R$ 0,00?", texto, "Registrar assim mesmo", false))) return;
    }

    enviando = true;
    confirmar.disabled = true;
    confirmar.textContent = "Registrando...";
    erroEl.textContent = "";
    const r = (await pedir<VendaFeita>({ tipo: "vender", venda: validada.dados })) as RespostaVenda;
    enviando = false;
    if (r.ok) {
      resetarFormularioVenda();
      // a oferta virou venda: sai da lista desta conversa
      void pedir({ tipo: "vendaFeita" });
      desenharOferecidos();
      telaFeita(r.dados);
      return;
    }
    if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
    atualizarResumo();
    erroEl.textContent = r.erro; // com "incerto", a chave fica: tentar de novo não duplica
  });

  // ---- depois da venda
  function telaFeita(v: VendaFeita) {
    const recibo = `${BASE_LOJA}/r/${v.reciboToken}`;
    el.replaceChildren(
      grupo(
        null,
        h(
          "div",
          { class: "feita" },
          h("strong", {}, v.criada ? "Venda registrada" : "Venda já registrada"),
          h("span", { class: "total" }, formatarPreco(v.total)),
          v.criada ? h("span", { class: "detalhe" }, "Estoque e caixa atualizados.") : h("span", { class: "detalhe" }, "Ela já tinha entrado. Nada foi duplicado."),
        ),
      ),
      h(
        "div",
        { class: "grupo" },
        h(
          "button",
          {
            class: "btn btn-principal",
            type: "button",
            on: {
              click: async (ev) => {
                const botao = ev.currentTarget as HTMLButtonElement;
                if (botao.disabled) return;
                botao.disabled = true;
                await inserirNaConversa(`Recibo da sua compra: ${recibo}`, aoPerderSessao);
                botao.disabled = false;
              },
            },
          },
          "Inserir link do recibo",
        ),
        h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/vendas/${encodeURIComponent(v.vendaId)}`, target: "_blank", rel: "noopener" }, "Abrir no Marcon"),
      ),
      h("div", {}, h("button", { class: "texto-marca", type: "button", on: { click: () => (montar(), receberEstado(estadoDaAba())) } }, "Nova venda")),
    );
  }

  async function carregar() {
    const r = await pedir<DadosDaVenda>({ tipo: "dadosVenda" });
    if (!r.ok) {
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      avisar(r.erro, true);
      return;
    }
    const primeira = dados === null;
    dados = r.dados;
    const pix = dados.formas.find((f) => semAcento(f.nome).trim() === "pix");
    forma.popular(dados.formas, primeira || !formaEscolhida ? (pix ? { id: pix.id } : { sug: "Pix" }) : undefined);
    const noFacebook = (await pedir<string | null>({ tipo: "destino" }).then((d) => (d.ok ? d.dados : null))) === "facebook";
    const sugerido = canalPadrao(dados.canais, noFacebook ? "facebook" : "whatsapp");
    canal.popular(dados.canais, primeira || !canalEscolhido ? (sugerido ? { id: sugerido.id } : { sug: noFacebook ? "Facebook Marketplace" : "WhatsApp" }) : undefined);
    // com o cadastro carregado, o telefone da conversa acha o cliente
    if (primeira && clienteDaVenda.daConversa) clienteDaConversa(estadoDaAba());
    desenharSugestoes();
  }

  function montar() {
    erroEl.textContent = "";
    const tipoSeg = segmentado<TipoPagamento>(
      "Tipo de pagamento",
      [
        { valor: "a_vista", rotulo: "À vista" },
        { valor: "a_prazo", rotulo: "A prazo" },
      ],
      tipoPagamento,
      (v) => {
        tipoPagamento = v;
        blocoPrazo.hidden = v !== "a_prazo";
        atualizarRodapeCliente();
        atualizarResumo();
      },
    );
    blocoPrazo.hidden = tipoPagamento !== "a_prazo";
    grupoCliente.replaceChildren(h("h2", { class: "grupo-titulo" }, "Cliente"), h("div", { class: "cartao cartao-cliente" }, campoCliente, sugestoes), clienteRodape);
    grupoPagamento.replaceChildren(
      h("h2", { class: "grupo-titulo" }, "Pagamento"),
      tipoSeg,
      blocoPrazo,
      h("div", { class: "cartao" }, forma.linha, canal.linha),
      linhaMais,
      extrasEl,
    );

    el.replaceChildren(
      oferecidosEl,
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Produtos"), h("div", { class: "busca" }, icone("busca"), campoBusca), listaProdutosEl),
      itensEl,
      grupoCliente,
      grupoPagamento,
      resumoGrupoEl,
      rodapeEl,
    );
    desenharOferecidos();
    desenharItens();
    desenharProdutos();
    carregando = carregar().finally(() => (carregando = null));
    if (catalogo.length === 0) void carregarCatalogo(0);
  }

  ouvirEstado(receberEstado);

  return {
    el,
    abrir: () => {
      if (carrinho.length === 0 && !dataEditada) {
        const hoje = hojeBrasilISO();
        dataInput.max = hoje;
        dataInput.value = hoje;
        if (!vencimentoEditado) vencimentoInput.value = somarMeses(hoje, 1);
      }
      if (!el.firstChild) montar();
      else if (!carregando && !enviando && el.contains(campoBusca)) {
        carregando = carregar().finally(() => (carregando = null));
        if (catalogo.length === 0) void carregarCatalogo(0);
      }
      if (el.contains(campoBusca)) campoBusca.focus();
    },
  };
}

// trocar de aba (WhatsApp ou Facebook) acerta o rótulo dos botões de áudio
let olhadoEm = 0;
const olharDestino = () => {
  if (Date.now() - olhadoEm < 400) return;
  olhadoEm = Date.now();
  void atualizarDestino();
};
window.addEventListener("focus", olharDestino);
// só quando o mouse entra no painel, não em cada elemento
document.documentElement.addEventListener("mouseenter", olharDestino);
chrome.tabs?.onActivated?.addListener(olharDestino);
chrome.tabs?.onUpdated?.addListener((_id, mudou) => {
  if (mudou.status === "complete") olharDestino();
});
olharDestino();

// voltar ao painel (ou à aba do WhatsApp, no painel embutido) traz a lista nova do app
let recarregarRespostas: (() => void) | null = null;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") recarregarRespostas?.();
});

// o modo vem do script da aba; antes da primeira resposta, a largura do quadro diz qual é
function aplicarModo(e: EstadoDaAba | null) {
  const recolhido = embutido && (e ? e.modo === "recolhido" : window.innerWidth > 0 && window.innerWidth < 100);
  document.body.classList.toggle("recolhido", recolhido);
  document.body.classList.toggle("lateral", !recolhido);
}

const ABAS = [
  ["responder", "Responder", "responder"],
  ["produtos", "Produtos", "caixa"],
  ["vender", "Vender", "recibo"],
  ["fluxos", "Fluxos", "raio"],
] as const;
type Aba = (typeof ABAS)[number][0];

// a aba salva pelo painel antigo ("itens", "respostas", "midia") vira Responder
const abaSalva = (v: unknown): Aba => (ABAS.some(([a]) => a === v) ? (v as Aba) : "responder");

function telaPrincipal(sessao: Sessao) {
  vendaDaConta(sessao.email);
  const campo = h("input", { type: "search", placeholder: "Produto, marca ou SKU", "aria-label": "Buscar produto", autocomplete: "off" });
  const resultados = h("div", { class: "grupo" });
  const avisoEl = criarAviso();

  let ultimo = 0;
  let timer: number | undefined;
  const cartaoDe = (produtos: ProdutoBusca[]) => h("div", { class: "cartao lista-linhas" }, ...produtos.map(linhaProduto));

  // Busca vazia: os produtos da conta em ordem de nome, 30 por vez, com Mostrar mais
  let lista: ProdutoBusca[] = [];
  async function listar(pagina: number, n = ++ultimo) {
    if (pagina === 0 && lista.length === 0) resultados.replaceChildren(h("p", { class: "vazio" }, "Carregando..."));
    const r = await pedir<{ produtos: ProdutoBusca[]; temMais: boolean }>({ tipo: "listarProdutos", pagina });
    if (n !== ultimo) return;
    if (!r.ok) {
      if (r.erro.includes("sessão")) return telaEntrar(r.erro);
      // erro no Mostrar mais: a lista que já está na tela fica, e o botão volta
      if (pagina > 0) {
        const mais = [...resultados.querySelectorAll("button")].find((b) => b.textContent === "Carregando...");
        if (mais) {
          mais.disabled = false;
          mais.textContent = "Mostrar mais";
        }
        return avisar(r.erro, true);
      }
      resultados.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    lista = pagina === 0 ? r.dados.produtos : [...lista, ...r.dados.produtos];
    if (lista.length === 0) {
      resultados.replaceChildren(
        h(
          "div",
          { class: "cartao" },
          h(
            "div",
            { class: "vazio" },
            h("strong", {}, "Nenhum produto ainda"),
            "Cadastre no Marcon e eles aparecem aqui.",
            h("div", { class: "vazio-acao" }, h("a", { class: "btn btn-secundario", href: `${BASE_LOJA}/produtos/novo`, target: "_blank", rel: "noopener" }, "Cadastrar produto")),
          ),
        ),
      );
      return;
    }
    const mais = r.dados.temMais ? h("button", { class: "btn btn-secundario", type: "button" }, "Mostrar mais") : null;
    mais?.addEventListener("click", () => {
      mais.disabled = true;
      mais.textContent = "Carregando...";
      listar(pagina + 1);
    });
    resultados.replaceChildren(h("h2", { class: "grupo-titulo" }, "Produtos"), cartaoDe(lista), ...(mais ? [mais] : []));
  }

  async function buscar() {
    const termo = campo.value.trim();
    const n = ++ultimo;
    if (termo.length < 2) return listar(0, n);
    const r = await pedir<ProdutoBusca[]>({ tipo: "buscar", termo });
    if (n !== ultimo) return; // chegou resposta de uma busca antiga
    if (!r.ok) {
      if (r.erro.includes("sessão")) return telaEntrar(r.erro);
      resultados.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    if (r.dados.length === 0) {
      resultados.replaceChildren(
        h("div", { class: "cartao" }, h("div", { class: "vazio" }, h("strong", {}, "Nada encontrado"), "Tente outra palavra, o SKU ou o código de barras.")),
      );
      return;
    }
    resultados.replaceChildren(h("h2", { class: "grupo-titulo" }, "Produtos"), cartaoDe(r.dados));
  }
  campo.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(buscar, 250);
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      buscar();
    }
  });

  async function sair() {
    responder.parar();
    await pedir({ tipo: "sair" });
    limparVenda();
    contaDaVenda = null;
    telaEntrar();
  }

  const sairDaSessao = (erro: string) => {
    responder.parar();
    telaEntrar(erro);
  };
  aoPerderASessao(sairDaSessao);
  const produtos = h("div", { class: "secao" }, h("div", { class: "busca" }, icone("busca"), campo), resultados);
  const responder = secaoResponder(sairDaSessao);
  const vender = secaoVender(sairDaSessao);
  const fluxos = secaoFluxos(sairDaSessao);
  const secoes: Record<Aba, HTMLElement> = { responder: responder.el, produtos, vender: vender.el, fluxos: fluxos.el };
  const corpo = h("div", { class: "corpo" }, ...Object.values(secoes));

  let abaAtual: Aba = "responder";
  let ajustesAbertos: HTMLElement | null = null;
  let scrollAjustes = 0;

  const modo = (novo: "lateral" | "recolhido" | "caixa") => void pedir({ tipo: "modoPainel", modo: novo }).then(() => lerEstado());

  function fecharAjustes(restaurarScroll = false) {
    if (!ajustesAbertos) return;
    ajustesAbertos.remove();
    ajustesAbertos = null;
    if (restaurarScroll) window.scrollTo(0, scrollAjustes);
  }

  function abrirAjustes() {
    if (document.body.classList.contains("recolhido")) modo("lateral");
    if (ajustesAbertos) return;
    scrollAjustes = window.scrollY;
    for (const s of Object.values(secoes)) s.hidden = true;
    fluxos.fechar();
    marcarAbas(null);
    ajustesAbertos = telaAjustes(() => {
      fecharAjustes(true);
      mostrar(abaAtual);
    });
    corpo.append(ajustesAbertos);
    window.scrollTo(0, 0);
  }

  const conta = menuDaConta(sessao.email, sair, abrirAjustes);

  function marcarAbas(aba: Aba | null) {
    for (const [nome, b] of [...Object.entries(abas), ...Object.entries(abasRecolhidas)]) b.setAttribute("aria-selected", String(nome === aba));
  }

  function mostrar(aba: Aba) {
    fecharAjustes();
    abaAtual = aba;
    for (const [nome, s] of Object.entries(secoes)) s.hidden = nome !== aba;
    if (aba === "fluxos") fluxos.abrir();
    else fluxos.fechar();
    marcarAbas(aba);
    chrome.storage?.local?.set({ marcon_aba: aba }).catch(() => {});
    // no Recolhido a seção está escondida: nada de roubar o foco da conversa
    if (document.body.classList.contains("recolhido")) return;
    if (aba === "responder") {
      if (!responder.carregou()) void responder.carregar();
    } else if (aba === "vender") vender.abrir();
  }

  // Lateral: segmentado de ícones; a ativa mostra o nome
  const abas = Object.fromEntries(
    ABAS.map(([nome, rotulo, nomeIcone]) => {
      const b = h("button", { type: "button", role: "tab", "aria-selected": "false", "aria-label": rotulo, title: rotulo }, icone(nomeIcone, 16), h("span", {}, rotulo));
      b.addEventListener("click", () => mostrar(nome));
      return [nome, b];
    }),
  ) as Record<Aba, HTMLButtonElement>;
  const barraDeAbas = h("div", { class: "abas", role: "tablist", "aria-label": "Seções" }, ...Object.values(abas));

  // Recolhido: coluna de ícones
  const seloAuto = h("span", { class: "selo-auto", hidden: "" }, "AUTO");
  const abasRecolhidas = Object.fromEntries(
    ABAS.map(([nome, rotulo, nomeIcone]) => {
      const b = h("button", { class: "trilho-btn", type: "button", role: "tab", "aria-selected": "false", "aria-label": rotulo, title: rotulo }, icone(nomeIcone, 19), nome === "fluxos" ? seloAuto : null);
      b.addEventListener("click", () => {
        document.body.classList.remove("recolhido");
        document.body.classList.add("lateral");
        mostrar(nome);
        modo("lateral");
      });
      return [nome, b];
    }),
  ) as Record<Aba, HTMLButtonElement>;
  const comSeta = (b: HTMLElement, seta: "ArrowRight" | "ArrowDown", lista: HTMLButtonElement[]) =>
    b.addEventListener("keydown", (e) => {
      const passo = e.key === seta ? 1 : e.key === (seta === "ArrowRight" ? "ArrowLeft" : "ArrowUp") ? -1 : 0;
      const i = lista.indexOf(document.activeElement as HTMLButtonElement);
      if (!passo || i < 0) return;
      e.preventDefault();
      lista[(i + passo + lista.length) % lista.length].focus();
    });
  comSeta(barraDeAbas, "ArrowRight", Object.values(abas));

  const botaoTrilho = (rotulo: string, nomeIcone: NomeIcone, fazer: () => void) =>
    h("button", { class: "trilho-btn", type: "button", "aria-label": rotulo, title: rotulo, on: { click: fazer } }, icone(nomeIcone, 19));
  const trilhoAbas = h("div", { class: "trilho-abas", role: "tablist", "aria-orientation": "vertical", "aria-label": "Seções" }, ...Object.values(abasRecolhidas));
  comSeta(trilhoAbas, "ArrowDown", Object.values(abasRecolhidas));
  const trilho = h(
    "nav",
    { class: "trilho-nav", "aria-label": "Navegação" },
    conta.botao("conta-inicial"),
    trilhoAbas,
    h(
      "div",
      { class: "trilho-pe" },
      botaoTrilho("Abrir painel", "painelAbrir", () => modo("lateral")),
      site === "whatsapp"
        ? botaoTrilho("Esconder painel", "painel", () => modo("caixa"))
        : botaoTrilho("Fechar painel", "fechar", () => void pedir({ tipo: "fecharPainel" })),
    ),
  );

  // Quem recebe: sempre à vista, no topo
  const ponto = h("span", { class: "ponto", "aria-hidden": "true" });
  const nomeConversa = h("span", { class: "quem-nome" }, "Nenhuma conversa aberta");
  const canalConversa = h("span", { class: "quem-canal", hidden: "" }, "");
  const recolher = h("button", { class: "btn-icone recolher", type: "button", "aria-label": "Recolher painel", title: "Recolher painel", on: { click: () => modo("recolhido") } }, icone("painelFechar", 18));
  recolher.hidden = !embutido;
  const quem = h("div", { class: "quem", "aria-label": "Quem recebe" }, ponto, nomeConversa, canalConversa, seloAmbiente(), conta.botao("conta-inicial pequena"), recolher);

  ouvirEstado((e) => {
    aplicarModo(e);
    const c = e?.conversa ?? null;
    ponto.classList.toggle("ativo", !!c);
    nomeConversa.textContent = c?.nome ?? "Nenhuma conversa aberta";
    nomeConversa.title = c?.nome ?? "";
    canalConversa.hidden = !c;
    canalConversa.textContent = site === "facebook" ? "Facebook" : "WhatsApp";
    responder.estado(e);
    // Facebook: o Desfazer do aviso some se o dono digitou, enviou ou trocou de conversa
    if (e && site === "facebook" && !e.desfazer && avisoEl.querySelector(".aviso-acao")?.textContent === "Desfazer") avisoEl.hidden = true;
  });

  const marcarAuto = (ligados: unknown) => (seloAuto.hidden = ligados !== true);
  chrome.storage?.local
    ?.get(CHAVE_FLUXOS_LIGADOS)
    .then((r) => marcarAuto(r?.[CHAVE_FLUXOS_LIGADOS]))
    .catch(() => {});
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && mudou[CHAVE_FLUXOS_LIGADOS]) marcarAuto(mudou[CHAVE_FLUXOS_LIGADOS].newValue);
  });

  recarregarRespostas = () => {
    if (responder.carregou() && document.body.contains(responder.el)) void responder.carregar();
  };

  aplicarModo(estadoDaAba());
  app.replaceChildren(h("header", { class: "cabeca-painel" }, quem, barraDeAbas), trilho, conta.menu, corpo, avisoEl);
  mostrar("responder");
  void responder.carregar();
  chrome.storage?.local
    ?.get("marcon_aba")
    .then((d) => {
      const salva = abaSalva(d?.marcon_aba);
      if (salva !== "responder") mostrar(salva);
    })
    .catch(() => {});
  void buscar(); // busca vazia: já abre com a lista de produtos
  iniciarEstado();

  // nome do negócio, do dono e o plano chegam depois; o painel já está usável
  pedir<DadosConta>({ tipo: "conta" }).then((r) => {
    if (!document.body.contains(trilho)) return;
    conta.mostrar(r.ok ? r.dados : null);
  });
}

// ---------------------------------------------------------------------------------------------
// Ajustes deste navegador: perguntar antes do áudio de voz, a barra de favoritos e o tema

function telaAjustes(aoVoltar: () => void) {
  const corpo = h("div", { class: "ajustes-tela" }, cabecalhoEditor("Voltar", "Ajustes", aoVoltar));
  lerAjustes().then((a) => {
    const perguntar = interruptor(
      "Perguntar antes de enviar áudio",
      a.perguntarAudio,
      (v) => gravarAjustes({ perguntarAudio: v }),
      "Mostra a conversa antes de mandar a voz.",
    );
    const barra = interruptor("Barra de favoritos no WhatsApp", a.barra, (v) => gravarAjustes({ barra: v }));
    const fluxosBarra = interruptor("Fluxos na barra", a.barraFluxos, (v) => gravarAjustes({ barraFluxos: v }), undefined, true);
    fluxosBarra.hidden = !a.barra;
    barra.querySelector("input")?.addEventListener("change", (e) => {
      fluxosBarra.hidden = !(e.target as HTMLInputElement).checked;
    });
    corpo.append(
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Áudio de voz"), h("div", { class: "cartao" }, perguntar)),
      h("section", { class: "grupo" }, h("h2", { class: "grupo-titulo" }, "Barra de favoritos"), h("div", { class: "cartao" }, barra, fluxosBarra)),
    );
  });
  return corpo;
}

// ---------------------------------------------------------------------------------------------

async function iniciar() {
  app.replaceChildren(topo(), h("p", { class: "vazio" }, "Carregando..."));
  const r = await pedir<Sessao | null>({ tipo: "sessao" });
  if (r.ok && r.dados) telaPrincipal(r.dados);
  else telaEntrar();
}

// Login pelo Google numa aba (plano B): quando a sessão chega, o painel aberto se atualiza.
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area !== "local") return;
  if (Object.keys(mudou).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))) {
    if (!document.querySelector(".busca")) iniciar();
  }
});

iniciar();
