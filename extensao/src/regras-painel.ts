// Regras puras do painel de 288/48 px (sem DOM nem chrome, testadas em teste/regras-painel.test.ts):
// modo de abertura, tema, sugestão pela última mensagem do cliente, cliente da conversa, "Você
// ofereceu agora", Desfazer, textos de linha e a ordem da paleta "/".
import { estoqueTotal, formatarPreco, type ProdutoBusca } from "./formatar.ts";
import { formatarDuracao, formatarTamanho, rotuloDaMidia, semAcento, type TipoMidia } from "../../src/lib/midias.ts";
import type { ClienteBusca } from "../../src/lib/venda-rapida.ts";

export const LARGURA_LATERAL = 288;
export const LARGURA_TRILHO = 48;
// abaixo disto, quem nunca escolheu um modo abre Recolhido
export const LIMITE_LATERAL = 1500;
// Desfazer some depois disto
export const PRAZO_DESFAZER_MS = 5000;

export type Site = "whatsapp" | "facebook";
export type ModoPainel = "lateral" | "recolhido" | "caixa";

export function modoValido(v: unknown, site: Site): ModoPainel | null {
  if (v === "lateral" || v === "recolhido") return v;
  // "Só na caixa" não existe no Facebook
  return v === "caixa" && site === "whatsapp" ? v : null;
}

export function modoInicial(largura: number, escolha: unknown, site: Site): ModoPainel {
  return modoValido(escolha, site) ?? (largura < LIMITE_LATERAL ? "recolhido" : "lateral");
}

export function chaveDoModo(site: Site) {
  return `marcon_modo_${site}`;
}

// ---------------------------------------------------------------------------------------------
// Tema

export type EscolhaTema = "auto" | "light" | "dark";
export type Tema = "light" | "dark";

// escolha: o que o dono marcou no menu novo. antigo: o tema salvo pela versão anterior, em que
// "light" era o padrão (vira Automático) e "dark" só existia por escolha (continua Escuro).
export function escolhaDeTema(escolha: unknown, antigo?: unknown): EscolhaTema {
  if (escolha === "auto" || escolha === "light" || escolha === "dark") return escolha;
  return antigo === "dark" ? "dark" : "auto";
}

export function temaEfetivo(escolha: EscolhaTema, siteEscuro: boolean): Tema {
  if (escolha === "auto") return siteEscuro ? "dark" : "light";
  return escolha;
}

// ---------------------------------------------------------------------------------------------
// Sugestão de produto pela última mensagem do cliente (local: nada vai a servidor)

const VAZIAS = new Set(
  (
    "que tem para pra pro quanto qual quais como com sem por pelo pela uma uns umas dos das nos nas aos essa esse isso esta este isto " +
    "voce voces vcs ola bom boa dia tarde noite tudo bem sim nao mais muito pouco ainda ja aqui ali sai custa valor preco quero queria " +
    "gostaria pode posso ver foto fotos disponivel entrega entregar aceita pix cartao dinheiro obrigado obrigada favor algum alguma seu sua " +
    "meu minha dele dela eles elas ele ela foi ser estar estou esta vai vou fica ficou outro outra novo nova"
  ).split(" "),
);

export function palavrasDaMensagem(texto: string): { norma: string; original: string }[] {
  return (texto.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((original) => ({ norma: semAcento(original), original }))
    .filter((p) => p.norma.length >= 3 && !VAZIAS.has(p.norma));
}

export interface Sugestao<P = ProdutoBusca> {
  produto: P;
  // a palavra como o cliente escreveu (em minúsculas)
  palavra: string;
}

function temPreco(p: ProdutoBusca) {
  return p.variacoes.length > 0 ? p.variacoes.some((v) => v.preco > 0) : p.preco > 0;
}

// O produto com mais palavras em comum no nome e na marca; empate, o primeiro por nome. Zerado ou sem
// preço não sugere.
export function sugerirProduto<P extends ProdutoBusca>(texto: string, produtos: P[]): Sugestao<P> | null {
  const palavras = palavrasDaMensagem(texto);
  if (palavras.length === 0) return null;
  let melhor: { produto: P; palavra: string; pontos: number } | null = null;
  for (const p of produtos) {
    if (estoqueTotal(p) <= 0 || !temPreco(p)) continue;
    const alvo = new Set(palavrasDaMensagem(`${p.nome} ${p.marca ?? ""}`).map((x) => x.norma));
    const casadas = palavras.filter((w) => alvo.has(w.norma));
    const pontos = new Set(casadas.map((w) => w.norma)).size;
    if (pontos === 0) continue;
    if (!melhor || pontos > melhor.pontos || (pontos === melhor.pontos && p.nome.localeCompare(melhor.produto.nome, "pt-BR") < 0)) {
      melhor = { produto: p, palavra: casadas[0].original, pontos };
    }
  }
  return melhor ? { produto: melhor.produto, palavra: melhor.palavra } : null;
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] || "Cliente";
}

// ---------------------------------------------------------------------------------------------
// Cliente da conversa, pelo telefone

// DDD e número, sem o 55 e sem o nono dígito (o WhatsApp às vezes guarda o número sem ele)
function telefoneCurto(t: string | null | undefined): string {
  let d = (t ?? "").replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
  return d.length === 10 ? d : "";
}

export function casarCliente<C extends ClienteBusca>(clientes: C[], numero: string | null | undefined): C | null {
  const alvo = telefoneCurto(numero);
  if (!alvo) return null;
  return clientes.find((c) => telefoneCurto(c.telefone) === alvo) ?? null;
}

// ---------------------------------------------------------------------------------------------
// "Você ofereceu agora"

export interface Oferta {
  chave: string; // produto ou produto:variação
  produtoId: string;
  variacaoId: string | null;
  nome: string;
  rotulo: string | null;
  preco: number;
  custo: number;
  estoque: number;
  foto: string | null;
  fotoPath: string | null;
}

export function ofertaDe(p: ProdutoBusca, variacaoId?: string): Oferta {
  const v = variacaoId ? p.variacoes.find((x) => x.id === variacaoId) : undefined;
  return {
    chave: v ? `${p.id}:${v.id}` : p.id,
    produtoId: p.id,
    variacaoId: v?.id ?? null,
    nome: p.nome,
    rotulo: v?.nome ?? null,
    preco: v ? v.preco : p.preco,
    custo: v ? (v.custo ?? p.custo ?? 0) : (p.custo ?? 0),
    estoque: v ? v.estoque : p.estoque,
    foto: p.capa,
    fotoPath: p.capaPath ?? null,
  };
}

// Entra o que dá para vender direto: produto sem variação ou a variação escolhida, com estoque.
export function ofertaVendavel(p: ProdutoBusca, variacaoId?: string): Oferta | null {
  if (p.variacoes.length > 0 && !p.variacoes.some((v) => v.id === variacaoId)) return null;
  const o = ofertaDe(p, variacaoId);
  return o.estoque > 0 ? o : null;
}

export class OfertasDaConversa {
  private conversa: string | null = null;
  private itens = new Map<string, Oferta>();

  // trocou de conversa: zera. true quando mudou algo.
  trocar(conversa: string | null): boolean {
    if (conversa === this.conversa) return false;
    this.conversa = conversa;
    const tinha = this.itens.size > 0;
    this.itens.clear();
    return tinha;
  }
  // true quando a oferta é nova (o Desfazer só tira o que entrou por aquele Inserir)
  registrar(o: Oferta): boolean {
    if (this.itens.has(o.chave)) return false;
    this.itens.set(o.chave, o);
    return true;
  }
  tirar(chave: string) {
    this.itens.delete(chave);
  }
  limpar() {
    this.itens.clear();
  }
  lista(): Oferta[] {
    return [...this.itens.values()];
  }
}

// ---------------------------------------------------------------------------------------------
// Desfazer: vale por 5 s e some se o dono digitar, enviar ou trocar de conversa

export interface Desfazivel {
  em: number;
  conversa: string | null;
  // o que ficou na caixa logo depois de inserir: qualquer mudança (digitar ou enviar) cancela
  depois: string;
}

export function desfazerValendo(d: Desfazivel, agora: number, conversa: string | null, textoAgora: string): boolean {
  return agora - d.em < PRAZO_DESFAZER_MS && d.conversa === conversa && d.depois === textoAgora;
}

// ---------------------------------------------------------------------------------------------
// Textos das linhas

export function precoDoProduto(p: ProdutoBusca): string {
  if (p.variacoes.length === 0) return formatarPreco(p.preco);
  const precos = p.variacoes.map((v) => v.preco);
  const menor = Math.min(...precos);
  const maior = Math.max(...precos);
  return menor === maior ? formatarPreco(menor) : `${formatarPreco(menor)} a ${formatarPreco(maior)}`;
}

export function detalheDoProduto(p: ProdutoBusca): string {
  if (p.variacoes.length > 0) {
    const n = p.variacoes.length;
    return `${precoDoProduto(p)} · ${n} ${n === 1 ? "opção" : "opções"}`;
  }
  return `${formatarPreco(p.preco)} · ${p.estoque > 0 ? "Disponível" : "Zerado"}`;
}

export function detalheDaVariacao(v: { preco: number; estoque: number }): string {
  return v.estoque > 0 ? `${formatarPreco(v.preco)} · Disponível` : "Zerado";
}

export function detalheDoArquivo(m: { tipo: TipoMidia; tamanho: number; duracao: number | null; mime?: string | null; path?: string | null }): string {
  if (m.tipo === "audio") return m.duracao ? `Áudio, ${formatarDuracao(m.duracao)}` : `Áudio, ${formatarTamanho(m.tamanho)}`;
  const rotulo = m.tipo === "imagem" ? "Imagem" : rotuloDaMidia(m);
  return `${rotulo}, ${formatarTamanho(m.tamanho)}`;
}

// ---------------------------------------------------------------------------------------------
// Paleta "/": mensagens, mídias e produtos. Ordem: atalho exato, favoritos, mensagens, mídias, produtos.

export const MAX_PALETA = 6;

export interface ItemDaPaleta {
  tipo: "mensagem" | TipoMidia | "produto";
  id: string;
  titulo: string;
  detalhe: string;
  atalho?: string | null;
  favorito?: boolean;
  // o que mais a busca olha (texto, marca, SKU, tipo)
  busca: string;
}

const GRUPO_DA_PALETA = (i: ItemDaPaleta) => (i.favorito ? 0 : i.tipo === "mensagem" ? 1 : i.tipo === "produto" ? 3 : 2);

export function ordemDaPaleta<T extends ItemDaPaleta>(itens: T[], termo: string, limite = MAX_PALETA): T[] {
  const t = semAcento(termo).trim();
  const palavras = t.split(/\s+/).filter(Boolean);
  const casa = (i: T) => {
    if (t && i.atalho && i.atalho.startsWith(t)) return true;
    const alvo = semAcento(`${i.titulo} ${i.busca}`);
    return palavras.every((p) => alvo.includes(p));
  };
  const exato = (i: T) => (t && i.atalho === t ? 0 : 1);
  return itens
    .map((i, k) => ({ i, k }))
    .filter((x) => casa(x.i))
    .sort((a, b) => exato(a.i) - exato(b.i) || GRUPO_DA_PALETA(a.i) - GRUPO_DA_PALETA(b.i) || a.k - b.k)
    .slice(0, limite)
    .map((x) => x.i);
}
