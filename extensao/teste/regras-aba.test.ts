// Regras da ponte com o WhatsApp e da aba (src/regras-aba.ts) e o estado do interruptor no app
// (src/lib/fluxos.ts). Toda dúvida falha fechada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerMensagensDesde, lidDoNumero, numeroDoLid, passaAdiante, proximaEspera, salvoDoContato, tentarSemDesistir, vistoDaPagina } from "../src/regras-aba.ts";
import { estadoDoInterruptor, mudarLigadoDoEditor } from "../../src/lib/fluxos.ts";

test("mensagem minha passa em qualquer tipo, menos aviso do sistema; do cliente, só conteúdo", () => {
  for (const t of ["chat", "ptv", "poll_creation", "product", "order", "tipo_novo", "", undefined]) assert.ok(passaAdiante(t, true), `dono ${String(t)}`);
  for (const t of ["e2e_notification", "notification_template", "gp2", "protocol", "ciphertext", "call_log"]) assert.ok(!passaAdiante(t, true), `aviso ${t}`);
  for (const t of ["chat", "image", "video", "document", "ptt", "audio", "sticker", "location", "vcard"]) assert.ok(passaAdiante(t, false), `cliente ${t}`);
  for (const t of ["ptv", "poll_creation", "product", "e2e_notification", "", undefined]) assert.ok(!passaAdiante(t, false), `cliente ${String(t)}`);
});

test("@lid: salvo só pela agenda; isMyContact do modelo não vale; sem certeza, null", () => {
  const lid = "123456789012345@lid";
  assert.equal(salvoDoContato(lid, { isMyContact: false }, undefined), null);
  assert.equal(salvoDoContato(lid, { isMyContact: false }, { contact: {} }), null);
  assert.equal(salvoDoContato(lid, { isMyContact: true }, { contact: { name: "  " } }), null);
  assert.equal(salvoDoContato(lid, undefined, { contact: { syncToAddressbook: true } }), true);
  assert.equal(salvoDoContato("5511999990000@c.us", { isMyContact: false }, undefined), false);
  assert.equal(salvoDoContato("5511999990000@c.us", { isMyContact: true }, undefined), true);
  assert.equal(salvoDoContato("5511999990000@c.us", {}, undefined), null);
  assert.equal(salvoDoContato("5511999990000@c.us", undefined, undefined), null);
});

test("número do @lid só quando o WhatsApp deu um número válido", () => {
  assert.equal(numeroDoLid({ phoneNumber: { _serialized: "5511999990000@c.us" } }), "5511999990000@c.us");
  assert.equal(numeroDoLid({ phoneNumber: { _serialized: "abc@c.us" } }), null);
  assert.equal(numeroDoLid({}), null);
  assert.equal(numeroDoLid(undefined), null);
});

test("ler a conversa ao reabrir: falha vira null (e o motor pausa); dono em qualquer tipo, menos aviso", () => {
  assert.equal(lerMensagensDesde(undefined, 0, []), null);
  assert.equal(lerMensagensDesde("erro", 0, []), null);
  const m = (id: string, fromMe: boolean, type: string, t: number) => ({ id: { _serialized: id, fromMe }, type, t });
  const lista = [
    m("antiga", true, "chat", 10),
    m("motor", true, "chat", 200),
    m("aviso", true, "e2e_notification", 210),
    m("cli-aviso", false, "gp2", 215),
    m("cli", false, "chat", 220),
  ];
  assert.deepEqual(lerMensagensDesde(lista, 100_000, ["motor"]), { cliente: lista[4], dono: false });
  for (const tipo of ["ptv", "poll_creation", "product"]) {
    const r = lerMensagensDesde([...lista, m(`dono-${tipo}`, true, tipo, 230)], 100_000, ["motor"]);
    assert.equal(r?.dono, true, tipo);
  }
  assert.equal(lerMensagensDesde([m("x", true, "chat", 50)], 100_000, [])?.dono, false, "antes de 'desde' não conta");
});

test("resposta da página sem ok: o dono escreveu (pausa)", () => {
  assert.deepEqual(vistoDaPagina({ ok: false }), { cliente: null, dono: true });
  assert.deepEqual(vistoDaPagina({ ok: true, texto: "sim", dono: false }), { cliente: "sim", dono: false });
  assert.deepEqual(vistoDaPagina({ ok: true }), { cliente: null, dono: false });
});

test("escutar sem desistir: espera crescente até 1 minuto, e para quando o motor some", async () => {
  assert.deepEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000].map((x, i, a) => (i === 0 ? x : proximaEspera(a[i - 1]))), [2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  const esperas: number[] = [];
  let n = 0;
  const ok = await tentarSemDesistir(
    async () => ++n === 9,
    async (ms) => void esperas.push(ms),
  );
  assert.equal(ok, true);
  assert.deepEqual(esperas, [2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
  let vivo = true;
  let tentativas = 0;
  const parou = await tentarSemDesistir(
    async () => {
      tentativas++;
      if (tentativas === 3) vivo = false;
      return false;
    },
    async () => {},
    () => vivo,
  );
  assert.equal(parou, false);
  assert.equal(tentativas, 3);
});

test("estado do 'Fluxos ligados' com vários navegadores: Sim se algum recente diz Sim, Não só se todos os recentes dizem Não", () => {
  const agora = Date.UTC(2026, 10, 30, 15, 0);
  const ha = (min: number) => new Date(agora - min * 60_000).toISOString();
  const l = (ligado: boolean, min: number) => ({ ligado, atualizadoEm: ha(min) });
  assert.equal(estadoDoInterruptor([], agora).tipo, "nao-sei");
  assert.equal(estadoDoInterruptor([l(true, 5)], agora).tipo, "sim");
  assert.equal(estadoDoInterruptor([l(false, 5)], agora).tipo, "nao");
  // dois navegadores: um ligado, outro desligado, os dois recentes
  assert.equal(estadoDoInterruptor([l(false, 2), l(true, 8)], agora).tipo, "sim");
  assert.equal(estadoDoInterruptor([l(true, 8), l(false, 2)], agora).tipo, "sim");
  // todos os recentes dizem Não (um Sim velho, de um navegador fechado, não conta)
  assert.equal(estadoDoInterruptor([l(false, 2), l(false, 9), l(true, 120)], agora).tipo, "nao");
  // só informação velha
  const velho = estadoDoInterruptor([l(false, 45), l(true, 90)], agora);
  assert.equal(velho.tipo, "nao-sei");
  assert.equal(velho.ultimo, false);
  assert.equal(estadoDoInterruptor([{ ligado: true, atualizadoEm: "lixo" }], agora).tipo, "nao-sei");
});

test("interruptor do editor: volta a desligado quando salvar ou ligar falha", () => {
  const rodar = (p: { mudou: boolean; salvarFalha?: boolean; ligarFalha?: boolean }) => {
    const estados: boolean[] = [];
    mudarLigadoDoEditor(true, {
      mudou: p.mudou,
      setAtivo: (v) => estados.push(v),
      gravar: (depois, seFalhar) => (p.salvarFalha ? seFalhar() : depois()),
      ligar: (_v, seFalhar) => {
        if (p.ligarFalha) seFalhar();
      },
    });
    return estados;
  };
  assert.deepEqual(rodar({ mudou: true, salvarFalha: true }), [true, false], "salvar falhou: volta");
  assert.deepEqual(rodar({ mudou: true, ligarFalha: true }), [true, false], "ligar falhou: volta");
  assert.deepEqual(rodar({ mudou: false, ligarFalha: true }), [true, false]);
  assert.deepEqual(rodar({ mudou: true }), [true], "deu certo: fica ligado");
  let gravou = false;
  mudarLigadoDoEditor(false, { mudou: true, setAtivo: () => {}, gravar: () => (gravou = true), ligar: () => {} });
  assert.equal(gravou, false, "desligar não precisa salvar antes");
});

test("@lid: só syncToAddressbook prova que é salvo; nome sozinho é incerto", () => {
  const lid = "123456789012345@lid";
  assert.equal(salvoDoContato(lid, undefined, { contact: { name: "Maria" } }), null);
  assert.equal(salvoDoContato(lid, undefined, { contact: { name: "Maria", syncToAddressbook: true } }), true);
  assert.equal(salvoDoContato(lid, undefined, { contact: { syncToAddressbook: false } }), null);
});

test("lid de um número só quando o WhatsApp deu um @lid válido", () => {
  assert.equal(lidDoNumero({ lid: { _serialized: "123456789012345@lid" } }), "123456789012345@lid");
  assert.equal(lidDoNumero({ lid: { _serialized: "x@lid" } }), null);
  assert.equal(lidDoNumero(undefined), null);
});
