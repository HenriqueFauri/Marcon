import assert from "node:assert/strict";
import { test } from "node:test";
import { escolherCaixa, mensagemDeFalhaFb, nomeDaConversa, REGIOES, semMarcasDoWhatsApp } from "../src/conversa-fb.ts";
import { escolherAba, ondeFica } from "../src/destino.ts";
import { codificarWav } from "../src/wav.ts";
import { canalPadrao } from "../../src/lib/venda-rapida.ts";

const wa = { id: 1, url: "https://web.whatsapp.com/" };
const fb = { id: 2, url: "https://www.facebook.com/marketplace/inbox/" };
const outra = { id: 3, url: "https://exemplo.com/" };

test("onde fica a aba: só os endereços exatos do WhatsApp Web e do Facebook", () => {
  assert.equal(ondeFica(wa.url), "whatsapp");
  assert.equal(ondeFica(fb.url), "facebook");
  assert.equal(ondeFica("https://www.facebook.com.golpe.io/x"), null);
  assert.equal(ondeFica("https://web.whatsapp.com.golpe.io/"), null);
  assert.equal(ondeFica("http://www.facebook.com/"), null);
  assert.equal(ondeFica(undefined), null);
});

test("destino: a aba à vista ganha", () => {
  assert.deepEqual(escolherAba(fb, [wa, fb]), { ok: true, id: 2, onde: "facebook" });
  assert.deepEqual(escolherAba(wa, [wa, fb]), { ok: true, id: 1, onde: "whatsapp" });
});

test("destino: outra aba à vista e só um tipo aberto", () => {
  assert.deepEqual(escolherAba(outra, [wa]), { ok: true, id: 1, onde: "whatsapp" });
  assert.deepEqual(escolherAba(outra, [fb]), { ok: true, id: 2, onde: "facebook" });
  // duas abas do Facebook podem ter conversas diferentes: sem nenhuma à vista, não escolhe
  assert.deepEqual(escolherAba(outra, [fb, { id: 4, url: "https://www.facebook.com/" }]), { ok: false, motivo: "varias-abas" });
});

test("destino: WhatsApp e Facebook abertos e nenhum à vista, não escolhe", () => {
  assert.deepEqual(escolherAba(outra, [wa, fb]), { ok: false, motivo: "duas" });
  assert.deepEqual(escolherAba(null, []), { ok: false, motivo: "sem-aba" });
  assert.deepEqual(escolherAba(outra, [outra]), { ok: false, motivo: "sem-aba" });
});

test("caixa: com mais de uma conversa aberta, só vale a que o dono clicou", () => {
  const [a, b] = [{ n: "a" }, { n: "b" }];
  assert.deepEqual(escolherCaixa([], null), { ok: false, motivo: "sem-conversa" });
  assert.deepEqual(escolherCaixa([a], null), { ok: true, caixa: a });
  assert.deepEqual(escolherCaixa([a, b], b), { ok: true, caixa: b });
  assert.deepEqual(escolherCaixa([a, b], null), { ok: false, motivo: "varias" });
  // a clicada fechou: não cai em outra, nem quando só resta uma
  assert.deepEqual(escolherCaixa([a, b], { n: "fechada" }), { ok: false, motivo: "varias" });
  assert.deepEqual(escolherCaixa([b], a), { ok: false, motivo: "varias" });
});

test("região da conversa: comentário e publicação não entram (nenhum seletor solto de caixa de texto)", () => {
  for (const s of REGIOES) assert.ok(!/textbox|contenteditable/.test(s), s);
  assert.ok(REGIOES.some((s) => s.includes("Compositor do Threads")));
});

test("nome da conversa vem do rótulo da caixa", () => {
  assert.equal(nomeDaConversa("Escrever para Henrique Alves"), "Henrique Alves");
  assert.equal(nomeDaConversa("Write to Maria"), "Maria");
  assert.equal(nomeDaConversa("Mensagem"), "");
  assert.equal(nomeDaConversa(null), "");
});

test("mensagens de falha sem travessão", () => {
  for (const m of ["sem-conversa", "varias", "layout", "nao-entrou", "nao-abriu", "mudou", "ocupado"] as const) {
    for (const anexo of [true, false]) assert.ok(!/[—–]| - /.test(mensagemDeFalhaFb(m, anexo)));
  }
});

test("WAV: cabeçalho PCM mono e amostras limitadas", () => {
  const buf = codificarWav(new Float32Array([0, 1, -1, 2, -2]), 24000);
  const v = new DataView(buf);
  const txt = (p: number) => String.fromCharCode(...new Uint8Array(buf, p, 4));
  assert.equal(txt(0), "RIFF");
  assert.equal(txt(8), "WAVE");
  assert.equal(txt(36), "data");
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 24000);
  assert.equal(v.getUint32(40, true), 10);
  assert.equal(buf.byteLength, 54);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => v.getInt16(44 + i * 2, true)), [0, 32767, -32768, 32767, -32768]);
});

test("canal da venda: no Facebook, Marketplace antes de Facebook; sem canal combinando, nenhum", () => {
  const canais = [
    { id: "w", nome: "WhatsApp" },
    { id: "f", nome: "Facebook" },
    { id: "m", nome: "Market place" },
  ];
  assert.equal(canalPadrao(canais, "facebook")?.id, "m");
  assert.equal(canalPadrao(canais.slice(0, 2), "facebook")?.id, "f");
  assert.equal(canalPadrao(canais)?.id, "w");
  assert.equal(canalPadrao([canais[0]], "facebook"), null);
});

test("Facebook não recebe os sinais de formatação do WhatsApp", () => {
  assert.equal(semMarcasDoWhatsApp("*Carregador de bateria*\nR$ 50,00\nDisponível"), "Carregador de bateria\nR$ 50,00\nDisponível");
  assert.equal(semMarcasDoWhatsApp("Chave _Pix_: ~antiga~ (*nova*)."), "Chave Pix: antiga (nova).");
  const link = "https://usemarcon.com/loja/minha_loja_nova?p=a_b";
  assert.equal(semMarcasDoWhatsApp(link), link);
  assert.equal(semMarcasDoWhatsApp("2 * 3 = 6 e 4 * 5"), "2 * 3 = 6 e 4 * 5");
  assert.equal(semMarcasDoWhatsApp("a_b_c"), "a_b_c");
});
