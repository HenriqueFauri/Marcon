// Motor dos fluxos contra um WhatsApp falso, um banco falso (com as travas da 0079) e um relógio que
// só anda quando o teste manda. Conta cada envio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTIVO, type FluxoAtivo } from "../src/motor.ts";
import { LIMITE_ENVIOS_EXECUCAO, type Grafo } from "../../src/lib/fluxos.ts";
import { emLinha, esvaziar, montar, msgCliente, msgMinha } from "./motor-falsos.ts";

const C1 = "5511999990001@c.us";
const C2 = "5511999990002@c.us";

function fluxo(grafo: Grafo, id = "f1", reiniciarHoras = 24): FluxoAtivo {
  return { id, titulo: `Fluxo ${id}`, grafo, reiniciarHoras };
}

async function preparar(grafo: Grafo, opcoes = {}, fluxos?: FluxoAtivo[]) {
  const s = montar(opcoes);
  const lista = fluxos ?? [fluxo(grafo)];
  for (const f of lista) s.banco.ativos.add(f.id);
  const motor = s.criar();
  await motor.abrir(true, lista);
  return { ...s, motor, lista };
}

const linhaSimples = () => emLinha({}, ["texto", { texto: "Oi! {negocio}" }], ["esperar", { modo: "fixo", segundos: 10, ate: 30 }], ["texto", { texto: "Segue o catálogo" }]);

test("palavra-chave começa o fluxo; outra mensagem não", async () => {
  const { motor, wa, relogio } = await preparar(linhaSimples());
  await motor.receber(msgCliente(relogio, "bom dia"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 0);
  await motor.receber(msgCliente(relogio, "Qual o PREÇO?"));
  await relogio.passar(0);
  assert.deepEqual(wa.textos(), ["Oi! Loja Teste"]);
  await relogio.passar(9_000);
  assert.equal(wa.envios.length, 1, "a espera de 10 s ainda não acabou");
  await relogio.passar(1_000);
  assert.deepEqual(wa.textos(), ["Oi! Loja Teste", "Segue o catálogo"]);
  assert.equal(motor.execucoes().length, 0, "terminou");
});

test("intervalo mínimo entre envios e a conta inteira numa fila", async () => {
  const g = emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }], ["texto", { texto: "c" }]);
  const { motor, wa, relogio } = await preparar(g, { intervaloEnviosS: 5 });
  await motor.receber(msgCliente(relogio, "preço", C1));
  await motor.receber(msgCliente(relogio, "preço", C2));
  await relogio.passar(120_000);
  assert.equal(wa.envios.length, 6);
  for (let i = 1; i < wa.envios.length; i++) assert.ok(wa.envios[i].em - wa.envios[i - 1].em >= 5000, `envio ${i} cedo demais`);
});

test("aguardar resposta: respondeu, ramo por palavra e não respondeu", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}, ["texto", { texto: "Quer o catálogo?" }]).nos,
      { id: "ag", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 300, ramos: [{ id: "s", modo: "contem", texto: "sim" }] } },
      { id: "sim", tipo: "texto", x: 0, y: 0, dados: { texto: "Mandando!" } },
      { id: "outra", tipo: "texto", x: 0, y: 0, dados: { texto: "Não entendi" } },
      { id: "nada", tipo: "texto", x: 0, y: 0, dados: { texto: "Estou por aqui" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "p1" },
      { id: "b", de: "p1", saida: "proximo", para: "ag" },
      { id: "c", de: "ag", saida: "ramo:s", para: "sim" },
      { id: "d", de: "ag", saida: "respondeu", para: "outra" },
      { id: "e", de: "ag", saida: "nao_respondeu", para: "nada" },
    ],
  };
  const { motor, wa, relogio } = await preparar(g, {}, [fluxo(g, "f1")]);
  await motor.receber(msgCliente(relogio, "preço", C1));
  await relogio.passar(1000);
  assert.equal(motor.execucoes()[0].estado, "aguardando");
  await motor.receber(msgCliente(relogio, "Sim por favor", C1));
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(C1), ["Quer o catálogo?", "Mandando!"]);

  await motor.receber(msgCliente(relogio, "preço", C2));
  await relogio.passar(10_000);
  await motor.receber(msgCliente(relogio, "talvez", C2));
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(C2), ["Quer o catálogo?", "Não entendi"]);

  const C3 = "5511999990003@c.us";
  await motor.receber(msgCliente(relogio, "preço", C3));
  await relogio.passar(299_000);
  assert.deepEqual(wa.textos(C3), ["Quer o catálogo?"]);
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(C3), ["Quer o catálogo?", "Estou por aqui"]);
});

test("aleatório segue o caminho sorteado", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}).nos,
      { id: "al", tipo: "aleatorio", x: 0, y: 0, dados: { caminhos: 2 } },
      { id: "x", tipo: "texto", x: 0, y: 0, dados: { texto: "caminho 1" } },
      { id: "y", tipo: "texto", x: 0, y: 0, dados: { texto: "caminho 2" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "al" },
      { id: "b", de: "al", saida: "c1", para: "x" },
      { id: "c", de: "al", saida: "c2", para: "y" },
    ],
  };
  const um = await preparar(g, { sorteio: () => 0.1 });
  await um.motor.receber(msgCliente(um.relogio, "preço"));
  await um.relogio.passar(1000);
  assert.deepEqual(um.wa.textos(), ["caminho 1"]);
  const dois = await preparar(g, { sorteio: () => 0.9 });
  await dois.motor.receber(msgCliente(dois.relogio, "preço"));
  await dois.relogio.passar(1000);
  assert.deepEqual(dois.wa.textos(), ["caminho 2"]);
});

test("uma execução por conversa e sem reinício antes do intervalo", async () => {
  const { motor, wa, relogio } = await preparar(linhaSimples());
  await motor.receber(msgCliente(relogio, "preço"));
  await motor.receber(msgCliente(relogio, "preço de novo"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 2, "só um fluxo rodou");
  await motor.receber(msgCliente(relogio, "preço?"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 2, "não recomeça antes de 24 h");
  await relogio.passar(24 * 3600_000);
  await motor.receber(msgCliente(relogio, "preço?"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 4, "depois de 24 h pode");
});

test("o banco também barra o reinício (outro navegador, estado local apagado)", async () => {
  const s = await preparar(linhaSimples());
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(60_000);
  s.guardado.valor = null; // outro computador, sem a memória local
  const outro = s.criar();
  await outro.abrir(true, s.lista);
  await outro.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(60_000);
  assert.equal(s.wa.envios.length, 2);
});

test("o dono escrever pausa; o eco do próprio envio não; retomar não repete", async () => {
  const g = emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }], ["texto", { texto: "três" }]);
  const { motor, wa, relogio, banco } = await preparar(g);
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(1000);
  assert.equal(motor.execucoes()[0].estado, "esperando", "o eco de 'um' não pausou");
  await motor.receber(msgMinha(relogio, "deixa que eu respondo"));
  assert.equal(motor.execucoes()[0].estado, "pausada");
  assert.equal(banco.estadoDa(C1), "pausada");
  await relogio.passar(120_000);
  assert.deepEqual(wa.textos(), ["um"], "pausado não envia");
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(), ["um"], "pausado não recomeça");
  await motor.retomar(C1);
  await relogio.passar(60_000);
  assert.deepEqual(wa.textos(), ["um", "dois", "três"]);
});

test("pausa no meio do envio não repete o passo ao retomar", async () => {
  const g = emLinha({}, ["texto", { texto: "um" }], ["texto", { texto: "dois" }]);
  const s = await preparar(g);
  // o dono escreve enquanto o "um" está saindo: a mensagem dele chega depois do eco
  s.wa.eco = (m) => {
    void s.motor.receber(m);
    setImmediate(() => void s.motor.receber(msgMinha(s.relogio, "oi, eu mesmo")));
  };
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(2000);
  const e = s.motor.execucoes()[0];
  assert.equal(e?.estado, "pausada");
  assert.equal(e?.no, "p2", "o ponteiro já está depois do 'um'");
  await s.motor.retomar(C1);
  await s.relogio.passar(30_000);
  assert.deepEqual(s.wa.textos(), ["um", "dois"]);
});

test("parar a conversa e desligar tudo", async () => {
  const g = emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]);
  const { motor, wa, relogio, banco } = await preparar(g);
  await motor.receber(msgCliente(relogio, "preço", C1));
  await motor.receber(msgCliente(relogio, "preço", C2));
  await relogio.passar(10_000);
  await motor.parar(C1);
  assert.equal(banco.estadoDa(C1), "interrompida");
  await relogio.passar(60_000);
  assert.deepEqual(wa.textos(C1), ["um"]);
  assert.deepEqual(wa.textos(C2), ["um", "dois"]);

  const C3 = "5511999990003@c.us";
  await motor.receber(msgCliente(relogio, "preço", C3));
  await relogio.passar(1000);
  await motor.ligar(false);
  assert.equal(banco.estadoDa(C3), "interrompida");
  assert.equal(banco.execucoes.find((x) => x.conversa === C3)?.motivo, MOTIVO.desligado);
  await motor.receber(msgCliente(relogio, "preço", "5511999990004@c.us"));
  await relogio.passar(60_000);
  assert.deepEqual(wa.textos(C3), ["um"]);
  assert.deepEqual(wa.textos("5511999990004@c.us"), [], "desligado não começa nada");
});

test("grupo só se ligado de propósito; status e lista nunca; mensagem antiga não", async () => {
  const g = linhaSimples();
  const { motor, wa, relogio } = await preparar(g);
  await motor.receber(msgCliente(relogio, "preço", "120363000000000000@g.us"));
  await motor.receber(msgCliente(relogio, "preço", "status@broadcast"));
  await motor.receber(msgCliente(relogio, "preço", "1700000000@broadcast"));
  await motor.receber(msgCliente(relogio, "preço", C1, { em: relogio.agora() - 10 * 60_000 }));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 0);

  const comGrupo = emLinha({ grupos: true }, ["texto", { texto: "oi grupo" }]);
  const s = await preparar(comGrupo);
  await s.motor.receber(msgCliente(s.relogio, "preço", "120363000000000000@g.us"));
  await s.relogio.passar(1000);
  assert.deepEqual(s.wa.textos(), ["oi grupo"]);
});

test("limite do dia: o banco recusa e nada sai", async () => {
  const { motor, wa, relogio, banco } = await preparar(linhaSimples());
  banco.enviosHoje = banco.limiteDia;
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 0);
  assert.equal(banco.execucoes[0].motivo, MOTIVO.limiteDia);
  assert.equal(motor.execucoes().length, 0);
});

test(`limite de ${LIMITE_ENVIOS_EXECUCAO} envios por execução num fluxo que dá voltas com espera`, async () => {
  const g = emLinha({}, ["texto", { texto: "lembrete" }], ["esperar", { modo: "fixo", segundos: 60 }]);
  g.ligacoes.push({ id: "volta", de: "p2", saida: "proximo", para: "p1" });
  const { motor, wa, relogio } = await preparar(g);
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(4 * 3600_000);
  assert.equal(wa.envios.length, LIMITE_ENVIOS_EXECUCAO);
  assert.equal(motor.execucoes().length, 0);
});

test("item apagado é pulado; falha do WhatsApp encerra sem tentar de novo", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const g = emLinha({}, ["audio", { midiaId: id }], ["texto", { texto: "depois do áudio" }]);
  const s = await preparar(g);
  s.banco.apagados.add(id);
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(10_000);
  assert.deepEqual(s.wa.textos(), ["depois do áudio"]);

  const f = await preparar(emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }]));
  f.wa.falhar = true;
  await f.motor.receber(msgCliente(f.relogio, "preço"));
  await f.relogio.passar(60_000);
  assert.equal(f.wa.envios.length, 0);
  assert.equal(f.banco.reservas.length, 1, "uma tentativa só");
  assert.equal(f.banco.estadoDa(C1), "erro");
});

test("banco fora do ar: não envia sem registrar", async () => {
  const s = await preparar(linhaSimples());
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  s.banco.cairRede = true;
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(), ["Oi! Loja Teste"]);
  assert.equal(s.motor.execucoes().length, 0);
});

test("áudio, foto e documento saem com o tipo certo", async () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const g = emLinha({}, ["audio", { midiaId: a }], ["midia", { midiaId: a, legenda: "olha" }], ["documento", { midiaId: a }], ["produto", { produtoId: a }]);
  const s = await preparar(g, { intervaloEnviosS: 2 });
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(60_000);
  assert.deepEqual(
    s.wa.envios.map((e) => (e.conteudo.tipo === "arquivo" ? `${e.conteudo.como}:${e.conteudo.legenda}` : e.conteudo.tipo)),
    ["voz", "image:olha", "document:", "texto"],
  );
});

// ---------------------------------------------------------------------------------------------
// Recarregar a página

test("recarregar no meio do envio encerra sem reenviar", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }]));
  let segurar: (() => void) | null = null;
  const enviarDeVerdade = s.wa.enviar.bind(s.wa);
  s.wa.enviar = (c, x) => new Promise((ok) => (segurar = () => void enviarDeVerdade(c, x).then(ok))); // o envio nunca responde: a página "fecha" aqui
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  assert.ok(segurar, "o envio começou");
  assert.equal(s.guardado.valor?.execucoes[0].enviando, "p1");
  // página nova: outro motor, o mesmo estado guardado
  s.wa.enviar = enviarDeVerdade;
  const novo = s.criar();
  await novo.abrir(true, s.lista);
  await s.relogio.passar(60_000);
  assert.equal(s.wa.envios.length, 0, "não reenviou");
  assert.equal(s.banco.execucoes[0].motivo, MOTIVO.recarregouEnviando);
  assert.equal(novo.execucoes().length, 0);
});

test("recarregar durante a espera retoma e envia uma vez só", async () => {
  const s = montar();
  s.banco.ativos.add("f1");
  const g = linhaSimples();
  const m1 = s.criar();
  await m1.abrir(true, [fluxo(g)]);
  await m1.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(3000);
  assert.deepEqual(s.wa.textos(), ["Oi! Loja Teste"]);
  // a página fecha no meio da espera de 10 s (o motor velho some com ela) e abre 1 minuto depois
  const s2 = montar();
  s2.banco.execucoes = s.banco.execucoes;
  s2.banco.reservas = s.banco.reservas;
  s2.banco.ativos.add("f1");
  s2.relogio.t = s.relogio.t + 60_000;
  s2.guardado.valor = structuredClone(s.guardado.valor!);
  const m2 = s2.criar();
  await m2.abrir(true, [fluxo(g)]);
  await s2.relogio.passar(60_000);
  assert.deepEqual(s2.wa.textos(), ["Segue o catálogo"], "só o passo que faltava, uma vez");
  assert.equal(s2.banco.reservas.filter((r) => r.noId === "p1").length, 1, "o primeiro texto não foi registrado de novo");
  assert.equal(s2.banco.estadoDa(C1), "concluida");
});

test("página fechada tempo demais: encerra sem enviar", async () => {
  const s = montar();
  s.banco.ativos.add("f1");
  const g = linhaSimples();
  const m1 = s.criar();
  await m1.abrir(true, [fluxo(g)]);
  await m1.receber(msgCliente(s.relogio, "preço"));
  await esvaziar();
  await esvaziar();
  // a página fecha: só o estado guardado sobra. Volta 2 horas depois.
  const estado = structuredClone(s.guardado.valor!);
  const s2 = montar();
  s2.banco.execucoes = s.banco.execucoes;
  s2.banco.ativos.add("f1");
  s2.relogio.t = s.relogio.t + 2 * 3600_000;
  s2.guardado.valor = estado;
  const m2 = s2.criar();
  await m2.abrir(true, [fluxo(g)]);
  await s2.relogio.passar(60_000);
  assert.equal(s2.wa.envios.length, 0);
  assert.equal(s2.banco.execucoes[0].motivo, MOTIVO.foraDoAr);
});

test("recarregar durante o aguardo: resposta que chegou com a página fechada segue o caminho", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}, ["texto", { texto: "Quer?" }]).nos,
      { id: "ag", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 600, ramos: [] } },
      { id: "r", tipo: "texto", x: 0, y: 0, dados: { texto: "Respondeu" } },
      { id: "n", tipo: "texto", x: 0, y: 0, dados: { texto: "Não respondeu" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "p1" },
      { id: "b", de: "p1", saida: "proximo", para: "ag" },
      { id: "c", de: "ag", saida: "respondeu", para: "r" },
      { id: "d", de: "ag", saida: "nao_respondeu", para: "n" },
    ],
  };
  const s = montar();
  s.banco.ativos.add("f1");
  const m1 = s.criar();
  await m1.abrir(true, [fluxo(g)]);
  await m1.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  const estado = structuredClone(s.guardado.valor!);
  assert.equal(estado.execucoes[0].estado, "aguardando");
  // página nova, mesmo banco, 2 minutos depois; o cliente respondeu enquanto estava fechada
  const s2 = montar();
  s2.banco.execucoes = s.banco.execucoes;
  s2.banco.ativos.add("f1");
  s2.relogio.t = s.relogio.t + 120_000;
  s2.guardado.valor = estado;
  s2.wa.respostasGuardadas.set(C1, "sim");
  const m2 = s2.criar();
  await m2.abrir(true, [fluxo(g)]);
  await s2.relogio.passar(10_000);
  assert.deepEqual(s2.wa.textos(), ["Respondeu"]);
});

test("abrir com Fluxos desligados encerra o que estava guardado", async () => {
  const s = await preparar(linhaSimples());
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(2000);
  const novo = s.criar();
  await novo.abrir(false, s.lista);
  assert.equal(novo.execucoes().length, 0);
  assert.equal(s.banco.estadoDa(C1), "interrompida");
});

test("fluxo inválido nunca roda, mesmo ligado", async () => {
  const g = emLinha({}, ["texto", { texto: "" }]);
  const { motor, wa, relogio } = await preparar(g);
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 0);
});

test("página fechada e o dono atendeu pelo celular: ao reabrir pausa e não manda nada", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}, ["texto", { texto: "Quer?" }]).nos,
      { id: "ag", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 7200, ramos: [] } },
      { id: "r", tipo: "texto", x: 0, y: 0, dados: { texto: "Respondeu" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "p1" },
      { id: "b", de: "p1", saida: "proximo", para: "ag" },
      { id: "c", de: "ag", saida: "respondeu", para: "r" },
    ],
  };
  const s = montar();
  s.banco.ativos.add("f1");
  const m1 = s.criar();
  await m1.abrir(true, [fluxo(g)]);
  await m1.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  const estado = structuredClone(s.guardado.valor!);
  const s2 = montar();
  s2.banco.execucoes = s.banco.execucoes;
  s2.banco.ativos.add("f1");
  s2.relogio.t = s.relogio.t + 3600_000;
  s2.guardado.valor = estado;
  s2.wa.respostasGuardadas.set(C1, "sim");
  s2.wa.donoEscreveuFechado.add(C1);
  const m2 = s2.criar();
  await m2.abrir(true, [fluxo(g)]);
  await s2.relogio.passar(60_000);
  assert.equal(s2.wa.envios.length, 0);
  assert.equal(m2.execucoes()[0]?.estado, "pausada");
  assert.equal(s2.banco.estadoDa(C1), "pausada");
});

test("figurinha do dono enquanto o motor manda um áudio pausa; o eco do áudio não", async () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const g = emLinha({}, ["audio", { midiaId: a }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "depois" }]);
  const s = await preparar(g);
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  assert.equal(s.motor.execucoes()[0].estado, "esperando", "o eco do áudio pausou");
  await s.motor.receber({ ...msgMinha(s.relogio, ""), tipo: "sticker" });
  assert.equal(s.motor.execucoes()[0].estado, "pausada");
  await s.relogio.passar(60_000);
  assert.equal(s.wa.envios.length, 1);
});

test("pausado há mais de um dia encerra com a aba aberta", async () => {
  const { motor, relogio, banco } = await preparar(linhaSimples());
  await motor.receber(msgCliente(relogio, "preço"));
  await relogio.passar(1000);
  await motor.receber(msgMinha(relogio, "eu respondo"));
  await relogio.passar(25 * 3600_000);
  await motor.varrer();
  assert.equal(motor.execucoes().length, 0);
  assert.equal(banco.execucoes[0].motivo, MOTIVO.pausaExpirou);
});

// ---------------------------------------------------------------------------------------------
// Falha fechada (revisão do chat mestre)

async function comReservaSegura(acaoNoMeio: (s: Awaited<ReturnType<typeof preparar>>) => Promise<void>) {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["texto", { texto: "dois" }]));
  let soltar!: () => void;
  s.banco.segurarReserva = new Promise<void>((ok) => (soltar = ok));
  const comecou = new Promise<void>((ok) => (s.banco.reservaComecou = ok));
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await comecou; // a reserva do "um" está no banco, esperando
  await acaoNoMeio(s);
  s.banco.segurarReserva = null;
  soltar();
  await s.relogio.passar(60_000);
  return s;
}

test("banco lento: o dono escreve durante a reserva e nada sai; fica pausado", async () => {
  const s = await comReservaSegura(async (x) => x.motor.receber(msgMinha(x.relogio, "deixa comigo")));
  assert.equal(s.wa.envios.length, 0);
  assert.equal(s.motor.execucoes()[0]?.estado, "pausada");
  assert.equal(s.banco.estadoDa(C1), "pausada");
  assert.equal(s.motor.execucoes()[0]?.no, "p1", "retomar manda o passo que não saiu");
});

test("banco lento: desligar durante a reserva e nada sai", async () => {
  const s = await comReservaSegura(async (x) => x.motor.ligar(false));
  assert.equal(s.wa.envios.length, 0);
  assert.equal(s.banco.estadoDa(C1), "interrompida");
});

test("banco lento: parar a conversa durante a reserva e nada sai", async () => {
  const s = await comReservaSegura(async (x) => x.motor.parar(C1));
  assert.equal(s.wa.envios.length, 0);
});

test("reserva volta 'parada' com a execução pausada aqui: continua pausada com o motivo do dono", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }]));
  let soltar!: () => void;
  s.banco.segurarReserva = new Promise<void>((ok) => (soltar = ok));
  const comecou = new Promise<void>((ok) => (s.banco.reservaComecou = ok));
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await comecou;
  await s.motor.receber(msgMinha(s.relogio, "eu"));
  s.banco.segurarReserva = null;
  soltar(); // o banco já tem a execução pausada: a reserva volta "parada"
  await s.relogio.passar(10_000);
  assert.equal(s.wa.envios.length, 0);
  assert.equal(s.motor.execucoes()[0]?.estado, "pausada");
  assert.equal(s.banco.execucoes[0].motivo, MOTIVO.dono);
});

test("aviso do sistema não começa fluxo nem pausa", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", C2), tipo: "e2e_notification" });
  await s.motor.receber({ ...msgCliente(s.relogio, "preço"), tipo: "chat" });
  await s.relogio.passar(1000);
  await s.motor.receber({ ...msgMinha(s.relogio, ""), tipo: "notification_template" });
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(C1), ["um", "dois"]);
  assert.deepEqual(s.wa.textos(C2), []);
});

test("a mesma pessoa como @lid e como @c.us é uma conversa só", async () => {
  const s = await preparar(linhaSimples());
  const lid = "123456789012345@lid";
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", lid), chave: C1 });
  await s.relogio.passar(1000);
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", C1), chave: C1 });
  await s.relogio.passar(60_000);
  assert.equal(s.banco.execucoes.length, 1);
  assert.equal(s.wa.envios.length, 2);
  assert.ok(s.wa.envios.every((e) => e.conversa === lid), "envia para a conversa onde começou");
});

test("contato que não dá para saber se é salvo não dispara Iniciar só de não salvos", async () => {
  const s = await preparar(emLinha({ salvos: false }, ["texto", { texto: "um" }]));
  await s.motor.receber({ ...msgCliente(s.relogio, "preço"), salvo: null });
  await s.relogio.passar(10_000);
  assert.equal(s.wa.envios.length, 0);
});

test("a aba perde o WhatsApp: fecha sem encerrar, outra aba assume e continua sem repetir", async () => {
  const s = await preparar(linhaSimples());
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(3000);
  s.motor.fecharSemEncerrar();
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(), ["Oi! Loja Teste"], "a aba fechada não manda mais nada");
  assert.equal(s.banco.estadoDa(C1), "esperando", "e não encerrou");
  const outra = s.criar();
  await outra.abrir(true, s.lista);
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(), ["Oi! Loja Teste", "Segue o catálogo"]);
});

test("reserva recusada porque o fluxo foi desligado: encerra sem enviar", async () => {
  const s = await preparar(linhaSimples());
  s.banco.reservarEnvio = (async () => ({ ok: false as const, motivo: "fluxo-desligado" as const })) as never;
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(10_000);
  assert.equal(s.wa.envios.length, 0);
  assert.equal(s.banco.execucoes[0].motivo, MOTIVO.fluxoDesligado);
});

test("a chave muda depois de recarregar (o número do @lid apareceu): o dono escrevendo ainda pausa", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  const lid = "123456789012345@lid";
  await s.motor.receber(msgCliente(s.relogio, "preço", lid)); // começou sem saber o número: chave = o próprio @lid
  await s.relogio.passar(1000);
  await s.motor.receber({ ...msgMinha(s.relogio, "eu respondo", lid), chave: C1 }); // agora a página sabe o número
  assert.equal(s.motor.execucoes()[0]?.estado, "pausada");
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(), ["um"]);
});

test("mensagem sem tipo não começa nem pausa (falha fechada)", async () => {
  const s = await preparar(linhaSimples());
  await s.motor.receber({ ...msgCliente(s.relogio, "preço"), tipo: undefined });
  await s.relogio.passar(10_000);
  assert.equal(s.wa.envios.length, 0);
});

test("dono manda vídeo redondo, enquete ou produto: pausa; aviso do sistema não", async () => {
  for (const tipo of ["ptv", "poll_creation", "product"]) {
    const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
    await s.motor.receber(msgCliente(s.relogio, "preço"));
    await s.relogio.passar(1000);
    await s.motor.receber({ ...msgMinha(s.relogio, ""), tipo: "e2e_notification" });
    assert.equal(s.motor.execucoes()[0].estado, "esperando", "aviso do sistema pausou");
    await s.motor.receber({ ...msgMinha(s.relogio, ""), tipo });
    assert.equal(s.motor.execucoes()[0].estado, "pausada", tipo);
    await s.relogio.passar(60_000);
    assert.deepEqual(s.wa.textos(), ["um"], tipo);
  }
});

test("mensagem minha sem tipo pausa (falha fechada)", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(1000);
  await s.motor.receber({ ...msgMinha(s.relogio, "x"), tipo: undefined });
  assert.equal(s.motor.execucoes()[0].estado, "pausada");
});

test("começou pela chave do número e depois chega só pelo @lid (sem número): acha e pausa", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  const lid = "123456789012345@lid";
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", lid), chave: C1 });
  await s.relogio.passar(1000);
  await s.motor.receber(msgMinha(s.relogio, "eu", lid)); // a página não conseguiu o número desta vez
  assert.equal(s.motor.execucoes()[0]?.estado, "pausada");
});

test("a aba fecha enquanto busca o conteúdo: nada sai", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }]));
  let soltar!: () => void;
  s.banco.segurarConteudo = new Promise<void>((ok) => (soltar = ok));
  const comecou = new Promise<void>((ok) => (s.banco.conteudoComecou = ok));
  await s.motor.receber(msgCliente(s.relogio, "preço"));
  await comecou;
  s.motor.fecharSemEncerrar();
  s.banco.segurarConteudo = null;
  soltar();
  await s.relogio.passar(10_000);
  assert.equal(s.wa.envios.length, 0);
  assert.equal(s.banco.reservas.length, 0, "nem registrou");
});

test("a aba fecha enquanto o banco registra o envio: nada sai", async () => {
  const s = await comReservaSegura(async (x) => x.motor.fecharSemEncerrar());
  assert.equal(s.wa.envios.length, 0);
});

test("outra aba usou 'Usar aqui' (conexão fora do MAIN): não envia, pausa, e nada fica na fila", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["texto", { texto: "dois" }]));
  s.wa.conectadaValor = false;
  await s.motor.receber(msgCliente(s.relogio, "preço", C1));
  await s.motor.receber(msgCliente(s.relogio, "preço", C2));
  await s.relogio.passar(30_000);
  assert.equal(s.wa.envios.length, 0);
  assert.ok(s.wa.perguntasDeConexao >= 2, "conferiu antes de cada envio");
  assert.deepEqual(s.motor.execucoes().map((e) => e.estado), ["pausada", "pausada"]);
  assert.equal(s.banco.execucoes[0].motivo, MOTIVO.desconectado);
  // a conexão volta: nada sai sozinho (a fila não guardou envio); só com Retomar
  s.wa.conectadaValor = true;
  await s.relogio.passar(120_000);
  assert.equal(s.wa.envios.length, 0);
  await s.motor.retomar(C1);
  await s.relogio.passar(30_000);
  assert.deepEqual(s.wa.textos(C1), ["um", "dois"]);
  assert.deepEqual(s.wa.textos(C2), []);
});

test("começou no número com o @lid como apelido: mensagem minha pelo @lid acha e pausa", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  const lid = "123456789012345@lid";
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", C1), apelido: lid });
  await s.relogio.passar(1000);
  await s.motor.receber(msgMinha(s.relogio, "eu", lid)); // sem número: chave = o próprio @lid
  assert.equal(s.motor.execucoes()[0]?.estado, "pausada");
  await s.relogio.passar(60_000);
  assert.deepEqual(s.wa.textos(), ["um"]);
});

test("falha fechada: mensagem minha num @lid desconhecido pausa as execuções em número sem apelido", async () => {
  const s = await preparar(emLinha({}, ["texto", { texto: "um" }], ["esperar", { modo: "fixo", segundos: 30 }], ["texto", { texto: "dois" }]));
  await s.motor.receber(msgCliente(s.relogio, "preço", C1)); // sem apelido conhecido
  await s.motor.receber({ ...msgCliente(s.relogio, "preço", C2), apelido: "999999999999999@lid" }); // com apelido
  await s.relogio.passar(8000);
  await s.motor.receber(msgMinha(s.relogio, "eu", "123456789012345@lid"));
  const porConversa = Object.fromEntries(s.motor.execucoes().map((e) => [e.conversa, e.estado]));
  assert.equal(porConversa[C1], "pausada", "a sem apelido pausa");
  assert.equal(porConversa[C2], "esperando", "a com apelido diferente segue");
});

test("reabrir com a leitura da conversa falhando: pausa e não envia", async () => {
  const s = montar();
  s.banco.ativos.add("f1");
  const g = linhaSimples();
  const m1 = s.criar();
  await m1.abrir(true, [fluxo(g)]);
  await m1.receber(msgCliente(s.relogio, "preço"));
  await s.relogio.passar(2000);
  const s2 = montar();
  s2.banco.execucoes = s.banco.execucoes;
  s2.banco.ativos.add("f1");
  s2.relogio.t = s.relogio.t + 60_000;
  s2.guardado.valor = structuredClone(s.guardado.valor!);
  s2.wa.mensagensDesde = async () => {
    throw new Error("getMessages quebrou");
  };
  const m2 = s2.criar();
  await m2.abrir(true, [fluxo(g)]);
  await s2.relogio.passar(60_000);
  assert.equal(s2.wa.envios.length, 0);
  assert.equal(m2.execucoes()[0]?.estado, "pausada");
  assert.equal(s2.banco.estadoDa(C1), "pausada");
});

// ---------------------------------------------------------------------------------------------
// Início à mão (0.7.8): o dono escolhe a conversa e confirma; roda mesmo com o geral desligado

async function prepararManual(grafo: Grafo, opcoes = {}, fluxos?: FluxoAtivo[]) {
  const s = montar(opcoes);
  const lista = fluxos ?? [fluxo(grafo)];
  for (const f of lista) s.banco.ativos.add(f.id);
  const motor = s.criar();
  await motor.abrir(false, lista);
  return { ...s, motor, lista };
}

test("manual com o geral desligado anda por Esperar e envia tudo", async () => {
  const g = linhaSimples();
  const { motor, wa, relogio, lista } = await prepararManual(g);
  const r = await motor.iniciarManual(lista[0], { conversa: C1, nome: "Maria" });
  assert.deepEqual(r, { ok: true });
  await relogio.passar(0);
  assert.deepEqual(wa.textos(), ["Oi! Loja Teste"]);
  assert.equal(motor.execucoes()[0].manual, true);
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(), ["Oi! Loja Teste", "Segue o catálogo"]);
  assert.equal(motor.execucoes().length, 0, "terminou");
});

test("manual com o geral desligado: Aguardar com resposta e sem resposta", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}, ["texto", { texto: "Quer o catálogo?" }]).nos,
      { id: "ag", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 300, ramos: [{ id: "s", modo: "contem", texto: "sim" }] } },
      { id: "sim", tipo: "texto", x: 0, y: 0, dados: { texto: "Mandando!" } },
      { id: "outra", tipo: "texto", x: 0, y: 0, dados: { texto: "Não entendi" } },
      { id: "nada", tipo: "texto", x: 0, y: 0, dados: { texto: "Estou por aqui" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "p1" },
      { id: "b", de: "p1", saida: "proximo", para: "ag" },
      { id: "c", de: "ag", saida: "ramo:s", para: "sim" },
      { id: "d", de: "ag", saida: "respondeu", para: "outra" },
      { id: "e", de: "ag", saida: "nao_respondeu", para: "nada" },
    ],
  };
  const { motor, wa, relogio, lista } = await prepararManual(g);
  await motor.iniciarManual(lista[0], { conversa: C1, nome: "Maria" });
  await relogio.passar(1000);
  assert.equal(motor.execucoes()[0].estado, "aguardando");
  await motor.receber(msgCliente(relogio, "sim, quero", C1));
  await relogio.passar(10_000);
  assert.deepEqual(wa.textos(C1), ["Quer o catálogo?", "Mandando!"]);

  await motor.iniciarManual(lista[0], { conversa: C2, nome: "João" });
  await relogio.passar(10_000);
  await relogio.passar(300_000);
  assert.deepEqual(wa.textos(C2), ["Quer o catálogo?", "Estou por aqui"]);
});

test("manual com o geral desligado: Aleatório segue o caminho sorteado", async () => {
  const g: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({}).nos,
      { id: "al", tipo: "aleatorio", x: 0, y: 0, dados: { caminhos: 2 } },
      { id: "t1", tipo: "texto", x: 0, y: 0, dados: { texto: "caminho um" } },
      { id: "t2", tipo: "texto", x: 0, y: 0, dados: { texto: "caminho dois" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "al" },
      { id: "b", de: "al", saida: "c1", para: "t1" },
      { id: "c", de: "al", saida: "c2", para: "t2" },
    ],
  };
  const { motor, wa, relogio, lista } = await prepararManual(g, { sorteio: () => 0.99 });
  await motor.iniciarManual(lista[0], { conversa: C1, nome: "Maria" });
  await relogio.passar(1000);
  assert.deepEqual(wa.textos(), ["caminho dois"]);
});

test("com o geral desligado, mensagem do cliente não começa fluxo automático", async () => {
  const { motor, wa, relogio } = await prepararManual(linhaSimples());
  await motor.receber(msgCliente(relogio, "preço", C1));
  await relogio.passar(60_000);
  assert.equal(wa.envios.length, 0);
  assert.equal(motor.execucoes().length, 0);
});

test("o dono escrever pausa a execução manual", async () => {
  const { motor, wa, relogio, lista } = await prepararManual(linhaSimples());
  await motor.iniciarManual(lista[0], { conversa: C1, nome: "Maria" });
  await relogio.passar(1000);
  await motor.receber(msgMinha(relogio, "deixa comigo", C1));
  assert.equal(motor.execucoes()[0].estado, "pausada");
  await relogio.passar(60_000);
  assert.deepEqual(wa.textos(), ["Oi! Loja Teste"]);
});

test("ligar(false) encerra a execução manual; abrir(false) mantém a manual e encerra a automática", async () => {
  const s = await preparar(linhaSimples());
  // automática em C2 e manual em C1, as duas esperando
  await s.motor.receber(msgCliente(s.relogio, "preço", C2));
  await s.motor.iniciarManual(s.lista[0], { conversa: C1, nome: "Maria" });
  await s.relogio.passar(2000);
  assert.equal(s.motor.execucoes().length, 2);

  const reaberto = s.criar();
  await reaberto.abrir(false, s.lista);
  assert.deepEqual(reaberto.execucoes().map((e) => e.conversa), [C1], "só a manual segue");
  assert.equal(s.banco.estadoDa(C2), "interrompida");

  await reaberto.ligar(false);
  assert.equal(reaberto.execucoes().length, 0, "desligar o interruptor para tudo");
  assert.equal(s.banco.estadoDa(C1), "interrompida");
  assert.equal(s.banco.execucoes.find((x) => x.conversa === C1)?.motivo, MOTIVO.desligado);
});

test("recusas do início à mão: proibida, grupo, ocupada, repetido, inválido e o motivo do banco", async () => {
  const { motor, relogio, lista, banco } = await prepararManual(linhaSimples());
  const f = lista[0];
  assert.deepEqual(await motor.iniciarManual(f, { conversa: "status@broadcast", nome: "x" }), { ok: false, motivo: "proibida" });
  assert.deepEqual(await motor.iniciarManual(f, { conversa: "120363000000000000@g.us", nome: "Grupo" }), { ok: false, motivo: "grupo" });

  assert.deepEqual(await motor.iniciarManual(f, { conversa: C1, nome: "Maria" }), { ok: true });
  assert.deepEqual(await motor.iniciarManual(f, { conversa: C1, nome: "Maria" }), { ok: false, motivo: "ocupada" });

  await motor.parar(C1);
  assert.deepEqual(await motor.iniciarManual(f, { conversa: C1, nome: "Maria" }), { ok: false, motivo: "repetido" }, "dentro do intervalo do fluxo");
  await relogio.passar(25 * 3600_000);
  assert.deepEqual(await motor.iniciarManual(f, { conversa: C1, nome: "Maria" }), { ok: true });

  const invalido: FluxoAtivo = { id: "fx", titulo: "Quebrado", grafo: { versao: 1, nos: [], ligacoes: [] }, reiniciarHoras: 24 };
  assert.deepEqual(await motor.iniciarManual(invalido, { conversa: C2, nome: "João" }), { ok: false, motivo: "invalido" });

  // o banco recusa (fluxo desligado no app): o motivo volta igual
  const deslig = fluxo(linhaSimples(), "f2");
  assert.deepEqual(await motor.iniciarManual(deslig, { conversa: C2, nome: "João" }), { ok: false, motivo: "desligado" });
  banco.ativos.add("f2");
  banco.cairRede = true;
  assert.deepEqual(await motor.iniciarManual(deslig, { conversa: C2, nome: "João" }), { ok: false, motivo: "erro" });
});

test("manual em grupo vale quando o Iniciar ligou grupos; o resto do Iniciar não filtra", async () => {
  // regras que não bateriam (palavra, dia e horário): à mão, nada disso vale
  const g = emLinha({ grupos: true, regras: [{ modo: "contem", texto: "palavra impossivel" }], dias: [0], de: "03:00", ate: "03:01" }, ["texto", { texto: "oi grupo" }]);
  const { motor, wa, relogio, lista } = await prepararManual(g);
  assert.deepEqual(await motor.iniciarManual(lista[0], { conversa: "120363000000000000@g.us", nome: "Grupo" }), { ok: true });
  await relogio.passar(1000);
  assert.deepEqual(wa.textos(), ["oi grupo"]);
});
