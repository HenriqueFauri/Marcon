// Prévia do painel fora da extensão (página de simulação): troca o chrome.* por respostas falsas,
// para conferir o visual e o fluxo da tela sem instalar nada. Nunca entra no build da extensão.
import type { ProdutoBusca } from "../src/formatar.ts";
import type { Pedido } from "../src/mensagens.ts";
import type { MidiaPainel } from "../src/midias-db.ts";
import { ERRO_ATALHO_REPETIDO, conferirResposta, preencherVariaveis, type DadosDaConta, type RespostaPronta } from "../src/respostas.ts";
import { armazenamentoFalso } from "./armazenamento-falso.ts";
import type { MidiaDaResposta } from "../src/respostas-db.ts";
import { conferirPasso, conferirTituloSequencia, type PassoSequencia, type Sequencia } from "../src/sequencias.ts";
import { FORMATOS, conferirArquivo, conferirTituloMidia, tituloDoArquivo } from "../src/midias.ts";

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
      { id: "00000000-0000-4000-8000-000000000011", nome: "Preto", preco: 119, custo: 55, estoque: 0, sku: null },
      { id: "00000000-0000-4000-8000-000000000012", nome: "Prata", preco: 129, custo: 60, estoque: 1, sku: null },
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

let logado = false;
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

// estado das respostas e sequências (muda com criar, editar, apagar e ordenar no painel)
const conta: { respostas: RespostaPronta[]; dados: DadosDaConta; midias: MidiaDaResposta[]; sequencias: Sequencia[]; passos: PassoSequencia[] } = {
  respostas: [
    { id: "r1", titulo: "Saudação", atalho: "oi", ordem: 0, favorito: true, texto: "Oi! Aqui é da {negocio}, tudo bem?\nComo posso te ajudar?" },
    { id: "r2", titulo: "Pix", atalho: "pix", ordem: 1, texto: "Pode pagar no Pix.\nChave: {pix}\nAssim que pagar, me manda o comprovante." },
    { id: "r3", titulo: "Retirada", atalho: "retirada", ordem: 2, texto: "Dá pra retirar aqui.\nEndereço: {endereco}\nMe avisa o horário." },
    { id: "r4", titulo: "Ainda disponível", atalho: "disponivel", ordem: 3, texto: "Tá disponível, sim!\nVeja mais coisas na loja: {vitrine}" },
  ],
  // sem endereço de propósito: a linha some
  dados: { negocio: "Loja de Teste", pix: "pix@lojadeteste.com", endereco: null, telefone: null, vitrine: "https://marcon-staging.vercel.app/loja/loja-de-teste" },
  midias: [{ id: "m3", tipo: "imagem", titulo: "Tabela de medidas", resposta_id: "r2" }],
  // parte 4: "Primeiro contato" tem um passo de texto com arquivo e um passo vazio (arquivo apagado)
  sequencias: [
    { id: "s1", titulo: "Primeiro contato", ordem: 0, favorito: true },
    { id: "s2", titulo: "Fechar venda", ordem: 1 },
  ],
  passos: [
    { id: "q1", sequencia_id: "s1", ordem: 0, texto: "Oi! Aqui é da {negocio}. Vou te mandar o catálogo.", resposta_id: null, midia_id: null },
    { id: "q2", sequencia_id: "s1", ordem: 1, texto: null, resposta_id: null, midia_id: "m3" },
    { id: "q3", sequencia_id: "s1", ordem: 2, texto: "Esse áudio explica a garantia:", resposta_id: null, midia_id: "m2" },
    { id: "q4", sequencia_id: "s1", ordem: 3, texto: null, resposta_id: null, midia_id: "apagado" },
    { id: "q5", sequencia_id: "s1", ordem: 4, texto: null, resposta_id: "r2", midia_id: null },
  ],
};

const fluxosFalsos = {
  ligado: false,
  lista: [
    { id: "fl1", titulo: "Preço", ativo: true },
    { id: "fl2", titulo: "Catálogo", ativo: true },
    { id: "fl3", titulo: "Rascunho", ativo: false },
  ],
};

let proximo = 100;
const novoId = () => `00000000-0000-4000-8000-${String(++proximo).padStart(12, "0")}`;
const gravacoes: string[] = [];
(globalThis as unknown as { marconGestao: unknown }).marconGestao = { conta, midias: midiasFalsas, gravacoes };
function reordenar<T extends { id: string; ordem: number }>(lista: T[], ids: string[]) {
  ids.forEach((id, n) => {
    const x = lista.find((y) => y.id === id);
    if (x) x.ordem = n;
  });
  lista.sort((a, b) => a.ordem - b.ordem);
}
function gestao(p: Pedido): unknown {
  gravacoes.push(p.tipo);
  switch (p.tipo) {
    case "salvarResposta": {
      const c = conferirResposta(p);
      if (!c.ok) return { ok: false, erro: c.erro };
      if (c.dados.atalho && conta.respostas.some((r) => r.atalho === c.dados.atalho && r.id !== p.id)) return { ok: false, erro: ERRO_ATALHO_REPETIDO };
      if (p.id) {
        const r = conta.respostas.find((x) => x.id === p.id);
        if (!r) return { ok: false, erro: "Resposta não encontrada. Atualize a lista." };
        Object.assign(r, c.dados);
        return { ok: true, dados: { id: r.id } };
      }
      const id = novoId();
      conta.respostas.push({ id, ordem: conta.respostas.length, ...c.dados });
      return { ok: true, dados: { id } };
    }
    case "apagarResposta":
      conta.respostas = conta.respostas.filter((r) => r.id !== p.id);
      for (const m of midiasFalsas) if (m.resposta_id === p.id) m.resposta_id = null;
      return { ok: true, dados: null };
    case "reordenarRespostas":
      reordenar(conta.respostas, p.ids);
      return { ok: true, dados: null };
    case "salvarSequencia": {
      const c = conferirTituloSequencia(p.titulo);
      if (!c.ok) return { ok: false, erro: c.erro };
      if (p.id) {
        const x = conta.sequencias.find((y) => y.id === p.id);
        if (x) x.titulo = c.titulo;
        return { ok: true, dados: { id: p.id } };
      }
      const id = novoId();
      conta.sequencias.push({ id, titulo: c.titulo, ordem: conta.sequencias.length });
      return { ok: true, dados: { id } };
    }
    case "apagarSequencia":
      conta.sequencias = conta.sequencias.filter((x) => x.id !== p.id);
      conta.passos = conta.passos.filter((x) => x.sequencia_id !== p.id);
      return { ok: true, dados: null };
    case "reordenarSequencias":
      reordenar(conta.sequencias, p.ids);
      return { ok: true, dados: null };
    case "salvarPasso": {
      // os ids falsos (r1, m3) não são uuid: confere com um uuid no lugar e devolve o id falso
      const u = "00000000-0000-4000-8000-000000000000";
      const c = conferirPasso({ ...p, respostaId: p.respostaId ? u : "", midiaId: p.midiaId ? u : "" });
      if (!c.ok) return { ok: false, erro: c.erro };
      c.dados.resposta_id = c.dados.resposta_id ? p.respostaId : null;
      c.dados.midia_id = c.dados.midia_id ? p.midiaId : null;
      if (p.id) {
        const x = conta.passos.find((y) => y.id === p.id);
        if (x) Object.assign(x, c.dados);
        return { ok: true, dados: { id: p.id } };
      }
      const daSeq = conta.passos.filter((x) => x.sequencia_id === p.sequenciaId);
      if (daSeq.length >= 20) return { ok: false, erro: "Limite de 20 passos por sequência." };
      const id = novoId();
      conta.passos.push({ id, sequencia_id: p.sequenciaId, ordem: daSeq.length, ...c.dados });
      return { ok: true, dados: { id } };
    }
    case "apagarPasso":
      conta.passos = conta.passos.filter((x) => x.id !== p.id);
      return { ok: true, dados: null };
    case "reordenarPassos":
      reordenar(conta.passos, p.ids);
      return { ok: true, dados: null };
    case "subirMidia": {
      const c = conferirArquivo(p.nome, p.mime, Math.floor((p.base64.length * 3) / 4));
      if (!c.ok) return { ok: false, erro: c.erro };
      const nova: MidiaPainel = { ...base, id: novoId(), tipo: FORMATOS[c.ext].tipo, titulo: tituloDoArquivo(p.nome), nome_arquivo: p.nome, mime: FORMATOS[c.ext].mime, tamanho: 1000, duracao: p.duracao };
      midiasFalsas.unshift(nova);
      return { ok: true, dados: nova };
    }
    case "salvarMidia": {
      const c = conferirTituloMidia(p.titulo);
      if (!c.ok) return { ok: false, erro: c.erro };
      const m = midiasFalsas.find((x) => x.id === p.id);
      if (!m) return { ok: false, erro: "Arquivo não encontrado. Atualize a lista." };
      m.titulo = c.titulo;
      m.resposta_id = p.respostaId;
      return { ok: true, dados: { id: m.id, titulo: m.titulo } };
    }
    case "ligarMidia": {
      const m = midiasFalsas.find((x) => x.id === p.id);
      if (!m) return { ok: false, erro: "Arquivo não encontrado. Atualize a lista." };
      m.resposta_id = p.respostaId;
      return { ok: true, dados: null };
    }
    case "favoritar": {
      const lista: { id: string; favorito?: boolean }[] = p.qual === "mensagem" ? conta.respostas : p.qual === "midia" ? midiasFalsas : conta.sequencias;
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
        ],
      };
    }
    case "apagarMidia": {
      const n = midiasFalsas.findIndex((x) => x.id === p.id);
      if (n >= 0) midiasFalsas.splice(n, 1);
      for (const x of conta.passos) if (x.midia_id === p.id) x.midia_id = null;
      return { ok: true, dados: null };
    }
    default:
      return undefined;
  }
}

function responder(p: Pedido): unknown {
  const g = gestao(p);
  if (g !== undefined) return g;
  switch (p.tipo) {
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
    case "renomearMidia": {
      const m = midiasFalsas.find((x) => x.id === p.id);
      if (!m) return { ok: false, erro: "Arquivo não encontrado. Atualize a lista." };
      m.titulo = p.titulo.trim();
      return { ok: true, dados: { id: m.id, titulo: m.titulo } };
    }
    case "produtosComFoto": {
      const t = p.termo.toLowerCase();
      const com = produtos.filter((x) => x.capaPath && (t.length < 2 || x.nome.toLowerCase().includes(t)));
      return { ok: true, dados: com.map((x) => ({ id: x.id, nome: x.nome, capa: x.capa, capaPath: x.capaPath, totalFotos: x.totalFotos })) };
    }
    case "urlMidia":
      return { ok: false, erro: "Não deu para abrir o áudio." };
    case "salvarGravacao":
      midiasFalsas.unshift({ ...midiasFalsas[1], id: `g${Date.now()}`, titulo: p.titulo, origem: "gravacao", duracao: Math.round(p.duracao) });
      return { ok: true, dados: midiasFalsas[0] };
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
      return p.texto.includes("Garrafa")
        ? { ok: false, erro: "Abra uma conversa no WhatsApp e tente de novo." }
        : { ok: true, dados: "Texto na caixa. Revise e envie." };
    default:
      return { ok: true, dados: null };
  }
}

(globalThis as unknown as { chrome: unknown; marconUltimo: unknown }).marconUltimo = ultimo;
(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: {
    lastError: undefined,
    sendMessage: (p: Pedido, cb: (r: unknown) => void) => setTimeout(() => cb(responder(p)), 80),
  },
  storage: armazenamentoFalso,
};
