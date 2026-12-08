import { test } from "node:test";
import assert from "node:assert/strict";
import { assinaturaDaOrdem, favoritosDaBarra, filtrarItens, juntarItens, lerUsoWhatsapp, nomeDaCopia, ordemVisivel, temAlgumItem, totalDeArquivos } from "../../src/lib/itens-whatsapp.ts";

const respostas = [
  { id: "r1", titulo: "Pix", texto: "Chave: {pix}", atalho: "pix", favorito: true },
  { id: "r2", titulo: "Entrega", texto: "Fazemos entrega", atalho: null, favorito: false },
];
const midias = [
  { id: "m1", tipo: "audio" as const, titulo: "Boas-vindas", nome_arquivo: "boas.m4a", favorito: true },
  { id: "m2", tipo: "video" as const, titulo: "Vídeo do vestido", nome_arquivo: "vestido.mp4", favorito: false },
  { id: "m3", tipo: "imagem" as const, titulo: "Tabela de medidas", nome_arquivo: "tabela.jpg", favorito: true },
  { id: "m4", tipo: "documento" as const, titulo: "Catálogo", nome_arquivo: "catalogo.pdf", favorito: false },
];
const sequencias = [{ id: "s1", titulo: "Primeiro contato", favorito: true }];
const itens = juntarItens(respostas, midias, sequencias);

test("junta mensagens, arquivos e sequências numa lista só, na ordem", () => {
  assert.deepEqual(
    itens.map((i) => `${i.tipo}:${i.id}`),
    ["mensagem:r1", "mensagem:r2", "audio:m1", "video:m2", "imagem:m3", "documento:m4", "sequencia:s1"],
  );
});

test("filtro por tipo: fotos e vídeos juntos", () => {
  assert.deepEqual(filtrarItens(itens, "", "fotos").map((i) => i.id), ["m2", "m3"]);
  assert.deepEqual(filtrarItens(itens, "", "mensagens").map((i) => i.id), ["r1", "r2"]);
  assert.deepEqual(filtrarItens(itens, "", "sequencias").map((i) => i.id), ["s1"]);
  assert.equal(filtrarItens(itens, "", "tudo").length, 7);
});

test("só favoritos, junto com o filtro", () => {
  assert.deepEqual(filtrarItens(itens, "", "tudo", true).map((i) => i.id), ["r1", "m1", "m3", "s1"]);
  assert.deepEqual(filtrarItens(itens, "", "fotos", true).map((i) => i.id), ["m3"]);
});

test("busca sem acento no nome, no texto, no tipo e pelo /atalho", () => {
  assert.deepEqual(filtrarItens(itens, "video").map((i) => i.id), ["m2"]);
  assert.deepEqual(filtrarItens(itens, "catalogo").map((i) => i.id), ["m4"]);
  assert.deepEqual(filtrarItens(itens, "entrega").map((i) => i.id), ["r2"]);
  assert.deepEqual(filtrarItens(itens, "/pix").map((i) => i.id), ["r1"]);
  assert.deepEqual(filtrarItens(itens, "sequencia").map((i) => i.id), ["s1"]);
  assert.equal(filtrarItens(itens, "nada disso").length, 0);
});

test("barra de favoritos: sem sequência e com limite", () => {
  assert.deepEqual(favoritosDaBarra(itens).map((i) => i.id), ["r1", "m1", "m3", "s1"]);
  assert.equal(favoritosDaBarra(itens, 2).length, 2);
});

test("nome da cópia não passa do limite do campo", () => {
  assert.equal(nomeDaCopia("Pix", 60), "Pix (cópia)");
  const longo = nomeDaCopia("x".repeat(80), 60);
  assert.equal(longo.length, 60);
  assert.ok(longo.endsWith(" (cópia)"));
});

test("uso da conta lido com segurança", () => {
  const u = lerUsoWhatsapp({ mensagens: 3, audios: "2", imagens: 1, videos: 1, documentos: 0, sequencias: 0, bytes: 1000, arquivos_storage: 4 });
  assert.equal(totalDeArquivos(u), 4);
  assert.ok(temAlgumItem(u));
  const vazio = lerUsoWhatsapp(null);
  assert.equal(totalDeArquivos(vazio), 0);
  assert.equal(temAlgumItem(vazio), false);
  assert.equal(lerUsoWhatsapp({ bytes: -5 }).bytes, 0);
});

test("ordem local de Organizar: some quando a lista do servidor muda (reordenar e depois criar)", () => {
  const servidor = [
    { id: "a", ordem: 0 },
    { id: "b", ordem: 1 },
    { id: "c", ordem: 2 },
  ];
  // o dono subiu "c" para o topo: a tela mostra a ordem nova antes do servidor responder
  const local = { de: assinaturaDaOrdem(servidor), ids: ["c", "a", "b"] };
  assert.deepEqual(ordemVisivel(servidor, local).map((i) => i.id), ["c", "a", "b"]);
  // o servidor devolveu a ordem nova: vale a dele
  const reordenada = [
    { id: "c", ordem: 0 },
    { id: "a", ordem: 1 },
    { id: "b", ordem: 2 },
  ];
  assert.deepEqual(ordemVisivel(reordenada, local).map((i) => i.id), ["c", "a", "b"]);
  // depois de Pronto, o dono cria "d": o item novo aparece e o contador conta 4
  const comNovo = [...reordenada, { id: "d", ordem: 3 }];
  assert.deepEqual(ordemVisivel(comNovo, local).map((i) => i.id), ["c", "a", "b", "d"]);
  // duplicou com a ordem local ainda valendo (mesma lista): o novo vai para o fim, nada some
  assert.deepEqual(ordemVisivel([...servidor, { id: "e", ordem: 3 }], { de: assinaturaDaOrdem([...servidor, { id: "e", ordem: 3 }]), ids: ["c", "a", "b"] }).map((i) => i.id), ["c", "a", "b", "e"]);
  assert.equal(ordemVisivel(servidor, null), servidor);
});

test("nome da cópia numera quando já existe e não empilha (cópia)", () => {
  assert.equal(nomeDaCopia("Seq A", 60, ["Seq A"]), "Seq A (cópia)");
  assert.equal(nomeDaCopia("Seq A", 60, ["Seq A", "Seq A (cópia)"]), "Seq A (cópia 2)");
  assert.equal(nomeDaCopia("Seq A (cópia)", 60, ["Seq A", "seq a (cópia)", "Seq A (cópia 2)"]), "Seq A (cópia 3)");
  assert.ok(nomeDaCopia("x".repeat(80), 60, ["x".repeat(52) + " (cópia)"]).length <= 60);
});
