// Prévia do painel fora da extensão (página de simulação): troca o chrome.* por respostas falsas,
// para conferir o visual e o fluxo da tela sem instalar nada. Nunca entra no build da extensão.
import type { ProdutoBusca } from "../src/formatar.ts";
import type { Pedido } from "../src/mensagens.ts";
import type { MidiaPainel } from "../src/midias-db.ts";
import { preencherVariaveis, type DadosDaConta, type RespostaPronta } from "../src/respostas.ts";
import { armazenamentoFalso } from "./armazenamento-falso.ts";
import type { MidiaDaResposta } from "../src/respostas-db.ts";
import type { EstadoDaAba } from "../src/mensagens.ts";
import { OfertasDaConversa, sugerirProduto, type ModoPainel } from "../src/regras-painel.ts";

const produtos: ProdutoBusca[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    nome: "Torneira Gourmet Flexível Preta com Bica Alta e Filtro",
    marca: "Lorenzetti",
    sku: "TG01",
    codigoBarras: "7890000000001",
    preco: 49,
    custo: 22,
    estoque: 2,
    naVitrine: true,
    capa: null,
    variacoes: [],
    link: "https://marcon-staging.vercel.app/loja/loja-de-teste?p=00000000-0000-4000-8000-000000000001",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    nome: "Relógio Tomi",
    marca: null,
    sku: null,
    codigoBarras: null,
    preco: 119,
    custo: 55,
    estoque: 0,
    naVitrine: true,
    capa: null,
    variacoes: [
      { id: "00000000-0000-4000-8000-000000000011", nome: "Preto", preco: 119, custo: 55, estoque: 0, sku: null, fotoPath: "dono/relogio-preto.jpg" },
      { id: "00000000-0000-4000-8000-000000000012", nome: "Prata", preco: 129, custo: 60, estoque: 1, sku: null, fotoPath: "dono/relogio-prata.jpg" },
    ],
    link: "https://marcon-staging.vercel.app/loja/loja-de-teste?p=00000000-0000-4000-8000-000000000002",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    nome: "Garrafa Térmica 500ml",
    marca: "Termolar",
    sku: "GT500",
    codigoBarras: null,
    preco: 39.9,
    custo: 18,
    estoque: 0,
    naVitrine: false,
    capa: null,
    variacoes: [],
    link: null,
  },
];

// miniatura falsa (quadrado colorido), sem rede
function quadrado(cor: string, letra: string) {
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${cor}"/><text x="40" y="50" font-size="28" text-anchor="middle" fill="#fff">${letra}</text></svg>`)}`;
}
produtos[0].capa = quadrado("#d45f30", "1");
produtos[0].capaPath = "dono/foto1.jpg";
produtos[0].totalFotos = 3;
produtos[1].capa = quadrado("#636366", "R");
produtos[1].capaPath = "dono/relogio.jpg";
produtos[1].totalFotos = 1;

const base = { path: "dono/x", mime: "application/pdf", resposta_id: null, origem: "arquivo" as const, duracao: null, miniatura: null };
const midiasFalsas: MidiaPainel[] = [
  { ...base, id: "m1", tipo: "documento", titulo: "Catálogo de Natal", nome_arquivo: "Catálogo de Natal.pdf", tamanho: 2_300_000 },
  { ...base, id: "m2", tipo: "audio", titulo: "Como funciona a garantia", nome_arquivo: "Como funciona a garantia.m4a", mime: "audio/mp4", tamanho: 310_000, duracao: 42 },
  { ...base, id: "m3", tipo: "imagem", titulo: "Tabela de medidas", nome_arquivo: "Tabela de medidas.jpg", mime: "image/jpeg", tamanho: 180_000, miniatura: quadrado("#1f7a4d", "T"), resposta_id: "r2", favorito: true },
  // 0077: vídeo MP4 e documento Word
  { ...base, id: "m4", tipo: "video", titulo: "Vídeo do vestido", nome_arquivo: "Vídeo do vestido.mp4", path: "dono/v.mp4", mime: "video/mp4", tamanho: 6_400_000, duracao: 18 },
  { ...base, id: "m5", tipo: "documento", titulo: "Contrato de consignado", nome_arquivo: "Contrato de consignado.docx", path: "dono/c.docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", tamanho: 52_000 },
];
midiasFalsas[1].favorito = true;

// ?logado na URL abre direto no painel
let logado = location.search.includes("logado");
// o que o script da aba diria: ?recolhido e ?conversa=Nome mudam o ponto de partida
const parametros = new URLSearchParams(location.search);
const noFacebook = parametros.get("site") === "facebook" || location.search.includes("facebook");
const ofertas = new OfertasDaConversa();
ofertas.trocar("5511987654321@c.us");
let modoPainel: ModoPainel = parametros.has("recolhido") ? "recolhido" : "lateral";
let podeDesfazer = false;
const ouvintes: ((recado: unknown, remetente: unknown) => void)[] = [];
const avisarAba = () => setTimeout(() => ouvintes.forEach((f) => f({ tipo: "abaMudou" }, { id: "sim", tab: { id: 1 } })), 0);
const mensagemDoCliente = parametros.get("cliente") ?? "oi, quanto sai a torneira?";
function estadoFalso(): EstadoDaAba {
  const conversa = parametros.has("semconversa") ? null : { id: "5511987654321@c.us", nome: "João da Silva", individual: true, numero: "5511987654321" };
  return {
    site: noFacebook ? "facebook" : "whatsapp",
    modo: modoPainel,
    conversa,
    sugestao: conversa && !noFacebook ? sugerirProduto(mensagemDoCliente, produtos) : null,
    ofertas: ofertas.lista(),
    desfazer: podeDesfazer,
  };
}
let semProdutos = false;
(globalThis as unknown as { marconSemProdutos: unknown }).marconSemProdutos = (v: boolean) => (semProdutos = v);
// áudio de voz falso: a conversa aberta e o que foi "enviado"
let conversaFalsa: { id: string; nome: string } | null = { id: "5511999990000@c.us", nome: "Cliente Teste" };
const vozes: { conversa: string; bytes: number }[] = [];
(globalThis as unknown as { marconVoz: unknown }).marconVoz = { vozes, conversa: (c: typeof conversaFalsa) => (conversaFalsa = c) };
function wavCurto(): string {
  const taxa = 8000;
  const n = taxa; // 1 segundo
  const b = new Uint8Array(44 + n * 2);
  const v = new DataView(b.buffer);
  const txt = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  txt(8, "WAVE");
  txt(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  txt(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 330 * i) / taxa) * 9000), true);
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  return btoa(bin);
}
// vendas falsas por chave: repetir a chave devolve a mesma venda (como a registrar_venda_unica)
const vendas = new Map<string, { vendaId: string; reciboToken: string; total: number }>();
let falharRede = true; // a primeira venda com cliente "Rede" entra, mas a resposta "se perde"
(globalThis as unknown as { marconVendas: unknown }).marconVendas = vendas;
function novaVenda(chave: string, itens: { quantidade: number; preco_unitario: number }[]) {
  const total = Math.round(itens.reduce((s, i) => s + i.quantidade * i.preco_unitario * 100, 0)) / 100;
  const nova = { vendaId: `venda-${vendas.size + 1}`, reciboToken: `tok-${vendas.size + 1}`, total };
  vendas.set(chave, nova);
  return nova;
}
// cada pedido de inserir ou anexar que o painel faz (a simulação confere: um por clique)
const acoes: string[] = [];
const ultimo: { texto?: string; anexo?: string; acoes: string[] } = { acoes };

// estado das respostas (muda com criar, editar, apagar e ordenar no painel)
const conta: { respostas: RespostaPronta[]; dados: DadosDaConta; midias: MidiaDaResposta[] } = {
  respostas: [
    { id: "r1", titulo: "Saudação", atalho: "oi", ordem: 0, favorito: true, texto: "Oi! Aqui é da {negocio}, tudo bem?\nComo posso te ajudar?" },
    { id: "r2", titulo: "Pix", atalho: "pix", ordem: 1, texto: "Pode pagar no Pix.\nChave: {pix}\nAssim que pagar, me manda o comprovante." },
    { id: "r3", titulo: "Retirada", atalho: "retirada", ordem: 2, texto: "Dá pra retirar aqui.\nEndereço: {endereco}\nMe avisa o horário." },
    { id: "r4", titulo: "Ainda disponível", atalho: "disponivel", ordem: 3, texto: "Tá disponível, sim!\nVeja mais coisas na loja: {vitrine}" },
  ],
  // sem endereço de propósito: a linha some
  dados: { negocio: "Loja de Teste", pix: "pix@lojadeteste.com", endereco: null, telefone: null, vitrine: "https://marcon-staging.vercel.app/loja/loja-de-teste" },
  midias: [{ id: "m3", tipo: "imagem", titulo: "Tabela de medidas", resposta_id: "r2" }],
};

const fluxosFalsos = {
  ligado: false,
  lista: [
    { id: "fl1", titulo: "Preço", ativo: true },
    { id: "fl2", titulo: "Catálogo", ativo: true },
    { id: "fl3", titulo: "Rascunho", ativo: false },
  ],
};

const gravacoes: string[] = [];
(globalThis as unknown as { marconGestao: unknown }).marconGestao = { conta, midias: midiasFalsas, gravacoes };
function gestao(p: Pedido): unknown {
  gravacoes.push(p.tipo);
  switch (p.tipo) {
    case "favoritar": {
      const lista: { id: string; favorito?: boolean }[] = p.qual === "mensagem" ? conta.respostas : midiasFalsas;
      const x = lista.find((y) => y.id === p.id);
      if (!x) return { ok: false, erro: "Item não encontrado. Atualize a lista." };
      x.favorito = p.favorito;
      return { ok: true, dados: null };
    }
    case "favoritos": {
      const msgs = [...conta.respostas].sort((a, b) => a.ordem - b.ordem).filter((r) => r.favorito);
      const arqs = midiasFalsas.filter((m) => m.favorito);
      return {
        ok: true,
        dados: [
          ...msgs.map((r) => ({ tipo: "mensagem", id: r.id, titulo: r.titulo, texto: preencherVariaveis(r.texto, conta.dados) })),
          ...arqs.map((m) => ({ tipo: m.tipo, id: m.id, titulo: m.titulo })),
          // fluxo favorito e ligado (a simulação do painel mostra o chip)
          { tipo: "fluxo", id: "fl1", titulo: "Preço" },
        ],
      };
    }
    case "dispararFluxo":
      return { ok: true, dados: { ok: true } };
    default:
      return undefined;
  }
}

function responder(p: Pedido): unknown {
  const g = gestao(p);
  if (g !== undefined) return g;
  switch (p.tipo) {
    case "estadoAba":
      return { ok: true, dados: estadoFalso() };
    case "modoPainel":
      modoPainel = p.modo;
      avisarAba();
      return { ok: true, dados: true };
    case "menuRecolhido":
    case "fecharVoz":
    case "fecharPainel":
      return { ok: true, dados: true };
    case "confirmarVoz":
      acoes.push(`confirmarVoz:${p.titulo}`);
      return { ok: true, dados: "enviar" };
    case "desfazer":
      podeDesfazer = false;
      acoes.push("desfazer");
      avisarAba();
      return { ok: true, dados: true };
    case "vendaFeita":
      ofertas.limpar();
      avisarAba();
      return { ok: true, dados: true };
    case "catalogo":
      return { ok: true, dados: semProdutos ? [] : produtos };
    case "paleta":
      return {
        ok: true,
        dados: {
          mensagens: conta.respostas.map((r) => ({ id: r.id, titulo: r.titulo, atalho: r.atalho, texto: preencherVariaveis(r.texto, conta.dados), favorito: !!r.favorito })),
          midias: midiasFalsas.map((m) => ({ id: m.id, tipo: m.tipo, titulo: m.titulo, duracao: m.duracao, tamanho: m.tamanho, mime: m.mime, path: m.path, favorito: !!m.favorito })),
          produtos: semProdutos ? [] : produtos,
        },
      };
    case "sessao":
      return { ok: true, dados: logado ? { email: "teste@usemarcon.com", ambiente: "staging" } : null };
    case "entrar":
      if (p.senha !== "certa") return { ok: false, erro: "E-mail ou senha não conferem." };
      logado = true;
      return { ok: true, dados: { email: p.email, ambiente: "staging" } };
    case "entrarGoogle":
      return { ok: false, erro: "Login com Google cancelado." };
    case "sair":
      logado = false;
      return { ok: true, dados: null };
    case "buscar": {
      const t = p.termo.toLowerCase();
      return { ok: true, dados: produtos.filter((x) => `${x.nome} ${x.marca ?? ""} ${x.sku ?? ""}`.toLowerCase().includes(t)) };
    }
    case "respostas":
      return {
        ok: true,
        dados: {
          ...conta,
          respostas: [...conta.respostas].sort((a, b) => a.ordem - b.ordem),
          midias: midiasFalsas.filter((m) => m.resposta_id).map((m) => ({ id: m.id, tipo: m.tipo, titulo: m.titulo, resposta_id: m.resposta_id })),
          arquivos: midiasFalsas.map((m) => ({ id: m.id, tipo: m.tipo, titulo: m.titulo })),
        },
      };
    case "dadosVenda":
      return {
        ok: true,
        dados: {
          formas: [
            { id: "00000000-0000-4000-8000-000000000021", nome: "Dinheiro" },
            { id: "00000000-0000-4000-8000-000000000022", nome: "Pix" },
            { id: "00000000-0000-4000-8000-000000000023", nome: "Cartão" },
          ],
          canais: [
            { id: "00000000-0000-4000-8000-000000000031", nome: "Instagram" },
            { id: "00000000-0000-4000-8000-000000000032", nome: "WhatsApp" },
          ],
          clientes: [
            { id: "00000000-0000-4000-8000-000000000041", nome: "João da Silva", telefone: "(11) 98765-4321" },
            { id: "00000000-0000-4000-8000-000000000042", nome: "Maria Souza", telefone: null },
          ],
        },
      };
    case "vender": {
      const v = p.venda;
      const ja = vendas.get(v.chave);
      if (ja) return { ok: true, dados: { ...ja, criada: false } };
      if (v.clienteNome === "Limite") {
        return { ok: false, erro: "Você chegou ao limite de 30 vendas por mês do plano grátis. Assine o plano Marcon para vender sem limite." };
      }
      const nova = novaVenda(v.chave, v.itens);
      if (v.clienteNome === "Rede" && falharRede) {
        falharRede = false;
        return { ok: false, incerto: true, erro: "Sem resposta do Marcon. Tente de novo: se a venda já entrou, ela não duplica." };
      }
      return { ok: true, dados: { ...nova, criada: true } };
    }
    case "fotosProduto":
      return { ok: true, dados: [1, 2, 3].map((i) => ({ path: `dono/foto${i}.jpg`, url: quadrado(["#d45f30", "#1f7a4d", "#8a5a10"][i - 1], `${i}`), variacao: i === 3 ? "Preto" : null })) };
    case "anexarFoto":
      ultimo.anexo = p.path;
      acoes.push(`foto:${p.path}${p.legenda ? ":legenda" : ""}`);
      if (p.oferta && ofertas.registrar(p.oferta)) avisarAba();
      return { ok: true, dados: { anexou: true, mensagem: "Arquivo na prévia do WhatsApp. Confira e envie." } };
    case "midias":
      return { ok: true, dados: midiasFalsas };
    case "anexarMidia":
      ultimo.anexo = p.id;
      acoes.push(`anexar:${p.id}`);
      // o PDF finge que a prévia não abriu, para conferir o botão Baixar
      return p.id === "m1"
        ? { ok: true, dados: { anexou: false, mensagem: "A prévia do WhatsApp não abriu. Feche o que estiver aberto na conversa ou use Baixar e arraste o arquivo.", arquivo: { base64: "JVBERi0=", mime: "application/pdf", nome: "Catálogo de Natal.pdf" } } }
        : { ok: true, dados: { anexou: true, mensagem: "Arquivo na prévia do WhatsApp. Confira e envie." } };
    case "arquivoMidia":
      // áudio de verdade não há aqui: um WAV curto basta para a conversão
      return { ok: true, dados: { base64: wavCurto(), mime: "audio/wav", nome: "a.wav" } };
    // ?facebook na URL: a conversa à vista é do Facebook (anexa e quem envia é o dono)
    case "destino":
      return { ok: true, dados: location.search.includes("facebook") ? "facebook" : "whatsapp" };
    case "alvo":
      return { ok: true, dados: { ok: true, onde: location.search.includes("facebook") ? "facebook" : "whatsapp", aba: 1, conversa: "c1" } };
    case "anexarAudio":
      return { ok: true, dados: { anexou: true, mensagem: "Anexado na conversa. Confira e envie no Facebook." } };
    case "conversaAberta":
      return conversaFalsa ? { ok: true, dados: conversaFalsa } : { ok: false, erro: "Abra a conversa no WhatsApp e tente de novo." };
    case "enviarVoz":
      vozes.push({ conversa: p.conversa, bytes: p.base64.length });
      return { ok: true, dados: "Áudio de voz enviado." };
    case "conta":
      // ?semnome na URL: conta sem nome (o app usa o e-mail no lugar do nome)
      return { ok: true, dados: { email: "teste@usemarcon.com", nomeNegocio: "Marcon Utilidades", nome: location.search.includes("semnome") ? "teste@usemarcon.com" : "Henrique Alves", plano: { texto: "Teste: 12 dias", tom: "info" } } };
    case "listarProdutos": {
      // 35 produtos falsos: a primeira página traz 30 e o Mostrar mais traz o resto
      const todos = [
        ...produtos,
        ...Array.from({ length: 32 }, (_, i) => ({
          ...produtos[2],
          id: `00000000-0000-4000-8000-${String(i + 200).padStart(12, "0")}`,
          nome: "Produto " + String(i + 1).padStart(2, "0"),
          capa: null,
          capaPath: null,
          totalFotos: 0,
        })),
      ];
      const de = p.pagina * 30;
      return { ok: true, dados: { produtos: semProdutos ? [] : todos.slice(de, de + 30), temMais: !semProdutos && todos.length > de + 30 } };
    }
    case "produtosComFoto": {
      const t = p.termo.toLowerCase();
      const com = produtos.filter((x) => x.capaPath && (t.length < 2 || x.nome.toLowerCase().includes(t)));
      return { ok: true, dados: com.map((x) => ({ id: x.id, nome: x.nome, capa: x.capa, capaPath: x.capaPath, totalFotos: x.totalFotos })) };
    }
    // fluxos automáticos: o painel mostra o interruptor, o que roda agora e o histórico
    case "fluxosPainel": {
      const agora = Date.now();
      return {
        ok: true,
        dados: {
          ligado: fluxosFalsos.ligado,
          motor: {
            ativo: true,
            ligado: fluxosFalsos.ligado,
            escutando: fluxosFalsos.ligado,
            conexao: "MAIN",
            execucoes: fluxosFalsos.ligado
              ? [
                  { conversa: "5511999990001@c.us", nome: "Maria Souza", fluxo: "Preço", estado: "esperando", passo: "Esperando 30 segundos", acordarEm: agora + 25000, enviados: 1, iniciadaEm: agora - 20000 },
                  { conversa: "5511999990002@c.us", nome: "João", fluxo: "Catálogo", estado: "pausada", passo: "Pausado: você escreveu", acordarEm: null, enviados: 2, iniciadaEm: agora - 600000 },
                ]
              : [],
            eventos: fluxosFalsos.ligado ? [{ em: agora - 20000, conversa: "5511999990001@c.us", nome: "Maria Souza", texto: "Enviou: Texto" }] : [],
          },
          historico: {
            fluxos: fluxosFalsos.lista,
            enviosHoje: 12,
            execucoes: [
              { id: "x1", fluxo_titulo: "Preço", contato_nome: "Ana", conversa: "5511999990003@c.us", estado: "concluida", passo_atual: null, motivo: "Fluxo concluído.", iniciada_em: new Date(agora - 3600000).toISOString(), terminada_em: null, enviados: 3 },
              { id: "x2", fluxo_titulo: "Catálogo", contato_nome: null, conversa: "5511999990004@c.us", estado: "interrompida", passo_atual: null, motivo: "Você escreveu na conversa.", iniciada_em: new Date(agora - 7200000).toISOString(), terminada_em: null, enviados: 1 },
            ],
          },
        },
      };
    }
    case "ligarFluxos":
      fluxosFalsos.ligado = p.ligado;
      return { ok: true, dados: null };
    case "ligarFluxo": {
      const f = fluxosFalsos.lista.find((x) => x.id === p.id);
      if (f && p.ativo && f.id === "fl3") return { ok: false, erro: "Arrume o fluxo no app antes de ligar: Falta o Iniciar." };
      if (f) f.ativo = p.ativo;
      return { ok: true, dados: null };
    }
    case "encerrarExecucao":
    case "pararFluxo":
    case "retomarFluxo":
      acoes.push(`${p.tipo}:${"conversa" in p ? p.conversa : p.id}`);
      return { ok: true, dados: null };
    case "inserir":
      ultimo.texto = p.texto;
      acoes.push(`inserir:${p.texto.slice(0, 30)}`);
      if (p.texto.includes("Garrafa")) return { ok: false, erro: "Abra uma conversa no WhatsApp e tente de novo." };
      if (p.oferta && ofertas.registrar(p.oferta)) avisarAba();
      podeDesfazer = true;
      return { ok: true, dados: { mensagem: "Texto inserido", desfazer: noFacebook ? "painel" : "aba" } };
    default:
      return { ok: true, dados: null };
  }
}

(globalThis as unknown as { chrome: unknown; marconUltimo: unknown }).marconUltimo = ultimo;
// a página do WhatsApp falso faz aqui o que o service worker faria: pede ao script da aba
(globalThis as unknown as { marconAba: unknown }).marconAba = (pedido: unknown) =>
  new Promise((resolve) => {
    for (const f of ouvintes) (f as unknown as (p: unknown, r: unknown, ok: (v: unknown) => void) => void)(pedido, { id: "sim" }, resolve);
  });
(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: {
    id: "sim",
    lastError: undefined,
    getURL: (p: string) => `/${p}`,
    // sem callback é um recado do script da aba para os quadros: a simulação não repassa
    sendMessage: (p: Pedido, cb?: (r: unknown) => void) => (cb ? void setTimeout(() => cb(responder(p)), 80) : Promise.resolve()),
    onMessage: { addListener: (f: (recado: unknown, remetente: unknown) => void) => ouvintes.push(f) },
  },
  tabs: { getCurrent: (cb: (t: { id: number }) => void) => cb({ id: 1 }) },
  storage: armazenamentoFalso,
};
