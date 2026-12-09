// Regras do painel de 288/48 px: abertura, tema, sugestão, cliente da conversa, "Você ofereceu agora",
// Desfazer, ordem da paleta e a legenda do "Foto e texto".
// Uso (na pasta extensao): npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatarMensagem, type ProdutoBusca } from "../src/formatar.ts";
import {
  OfertasDaConversa,
  casarCliente,
  desfazerValendo,
  escolhaDeTema,
  modoInicial,
  modoValido,
  ofertaVendavel,
  ordemDaPaleta,
  palavrasDaMensagem,
  sugerirProduto,
  temaEfetivo,
  type ItemDaPaleta,
} from "../src/regras-painel.ts";

function produto(id: string, nome: string, extra: Partial<ProdutoBusca> = {}): ProdutoBusca {
  return { id, nome, marca: null, sku: null, codigoBarras: null, preco: 50, custo: 20, estoque: 3, naVitrine: true, capa: null, variacoes: [], link: null, ...extra };
}

test("abertura: abaixo de 1500 px nasce Recolhido, e a escolha do dono vale depois", () => {
  assert.equal(modoInicial(1366, undefined, "whatsapp"), "recolhido");
  assert.equal(modoInicial(1499, undefined, "facebook"), "recolhido");
  assert.equal(modoInicial(1500, undefined, "whatsapp"), "lateral");
  assert.equal(modoInicial(1366, "lateral", "whatsapp"), "lateral");
  assert.equal(modoInicial(1920, "caixa", "whatsapp"), "caixa");
  // "Só na caixa" não existe no Facebook
  assert.equal(modoValido("caixa", "facebook"), null);
  assert.equal(modoInicial(1920, "caixa", "facebook"), "lateral");
});

test("tema: Automático é o padrão; o claro antigo vira Automático e o escuro continua", () => {
  assert.equal(escolhaDeTema(undefined), "auto");
  assert.equal(escolhaDeTema(undefined, "light"), "auto");
  assert.equal(escolhaDeTema(undefined, "dark"), "dark");
  assert.equal(escolhaDeTema("light", "dark"), "light");
  assert.equal(temaEfetivo("auto", true), "dark");
  assert.equal(temaEfetivo("light", true), "light");
});

test("sugestão: casa sem acento, ignora palavra vazia, zerado e sem preço", () => {
  const produtos = [
    produto("1", "Relógio Digital"),
    produto("2", "Fone Bluetooth", { marca: "KZ" }),
    produto("3", "Ventilador", { estoque: 0 }),
    produto("4", "Chaleira", { preco: 0 }),
  ];
  assert.equal(sugerirProduto("Quanto sai o RELOGIO?", produtos)?.produto.id, "1");
  // a palavra volta como o cliente escreveu, em minúsculas
  assert.equal(sugerirProduto("tem Relogio?", produtos)?.palavra, "relogio");
  assert.equal(sugerirProduto("quanto sai para entrega", produtos), null);
  assert.equal(sugerirProduto("tem ventilador?", produtos), null);
  assert.equal(sugerirProduto("tem chaleira?", produtos), null);
  assert.deepEqual(palavrasDaMensagem("oi, que tem de bom?"), []);
});

test("sugestão: vale o produto com mais palavras em comum; empate, o primeiro por nome", () => {
  const produtos = [produto("1", "Fone Zeta"), produto("2", "Fone Alfa"), produto("3", "Fone Bluetooth KZ")];
  assert.equal(sugerirProduto("fone bluetooth", produtos)?.produto.id, "3");
  assert.equal(sugerirProduto("tem fone?", produtos)?.produto.id, "2");
});

test("cliente da conversa: casa o telefone com ou sem 55 e nono dígito", () => {
  const clientes = [{ id: "a", nome: "João", telefone: "(11) 98765-4321" }, { id: "b", nome: "Maria", telefone: null }];
  assert.equal(casarCliente(clientes, "5511987654321")?.id, "a");
  assert.equal(casarCliente(clientes, "551187654321")?.id, "a");
  assert.equal(casarCliente(clientes, "5521987654321"), null);
  assert.equal(casarCliente(clientes, null), null);
});

test("Você ofereceu agora: entra uma vez, zera ao trocar de conversa e ao registrar a venda", () => {
  const o = new OfertasDaConversa();
  o.trocar("a");
  const oferta = ofertaVendavel(produto("1", "Fone"))!;
  assert.equal(o.registrar(oferta), true);
  assert.equal(o.registrar(oferta), false);
  assert.equal(o.lista().length, 1);
  assert.equal(o.trocar("a"), false);
  assert.equal(o.trocar("b"), true);
  assert.deepEqual(o.lista(), []);
  o.registrar(oferta);
  o.limpar();
  assert.deepEqual(o.lista(), []);
});

test("oferta: variação sem escolha ou zerada não entra", () => {
  const p = produto("1", "Fone", { variacoes: [{ id: "v1", nome: "Preto", preco: 40, custo: 10, estoque: 0, sku: null }, { id: "v2", nome: "Azul", preco: 45, custo: 12, estoque: 2, sku: null }] });
  assert.equal(ofertaVendavel(p), null);
  assert.equal(ofertaVendavel(p, "v1"), null);
  assert.equal(ofertaVendavel(p, "v2")?.preco, 45);
});

test("Desfazer: some depois de 5 s, ao digitar, enviar ou trocar de conversa", () => {
  const d = { em: 1000, conversa: "a", depois: "oi" };
  assert.equal(desfazerValendo(d, 2000, "a", "oi"), true);
  assert.equal(desfazerValendo(d, 6000, "a", "oi"), false);
  assert.equal(desfazerValendo(d, 2000, "a", "oi!"), false);
  assert.equal(desfazerValendo(d, 2000, "a", ""), false);
  assert.equal(desfazerValendo(d, 2000, "b", "oi"), false);
});

test("paleta: atalho exato, favoritos, mensagens, mídias e produtos", () => {
  const item = (tipo: ItemDaPaleta["tipo"], id: string, titulo: string, extra: Partial<ItemDaPaleta> = {}): ItemDaPaleta => ({ tipo, id, titulo, detalhe: "", busca: "", ...extra });
  const itens = [
    item("produto", "p", "Pix de brinquedo"),
    item("audio", "a", "Pix em áudio"),
    item("mensagem", "m", "Pix completo"),
    item("audio", "f", "Pix favorito", { favorito: true }),
    item("mensagem", "x", "Pagamento", { atalho: "pix" }),
  ];
  assert.deepEqual(ordemDaPaleta(itens, "pix", 6).map((i) => i.id), ["x", "f", "m", "a", "p"]);
  assert.equal(ordemDaPaleta(itens, "pix", 2).length, 2);
  assert.deepEqual(ordemDaPaleta(itens, "zzz", 6), []);
});

test("Foto e texto: a legenda vem de formatarMensagem, sem número de estoque", () => {
  const legenda = formatarMensagem(produto("1", "Fone", { estoque: 7 }));
  assert.match(legenda, /Disponível/);
  assert.doesNotMatch(legenda, /\b7\b/);
  assert.match(formatarMensagem(produto("2", "Fone", { estoque: 0 })), /Sob consulta/);
});
