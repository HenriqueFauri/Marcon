import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bateIniciar,
  batePalavras,
  bateRegra,
  caminhoSorteado,
  copiarGrafo,
  dentroDoHorario,
  grafoInicial,
  lerGrafo,
  normalizarTexto,
  saidaDaResposta,
  saidasDoNo,
  segundosDaEspera,
  tipoDaConversa,
  validarGrafo,
  type DadosIniciar,
  type Grafo,
  type No,
} from "../../src/lib/fluxos.ts";
import { emLinha } from "./motor-falsos.ts";
import { ehMensagemDeConteudo, temCondicaoPositiva } from "../../src/lib/fluxos.ts";

const erros = (g: Grafo) => {
  const v = validarGrafo(g);
  return v.ok ? [] : v.erros.map((e) => e.mensagem);
};

// ---------------------------------------------------------------------------------------------
// Validador

const inicialPreenchido = () => {
  const g = grafoInicial();
  (g.nos[0] as Extract<No, { tipo: "iniciar" }>).dados.regras[0].texto = "preço";
  return g;
};

test("grafo inicial pede a palavra; preenchido e em linha, válidos", () => {
  assert.ok(erros(grafoInicial()).some((m) => m.includes("palavra")));
  assert.deepEqual(erros(inicialPreenchido()), []);
  assert.deepEqual(erros(emLinha({}, ["texto", { texto: "oi" }], ["esperar", { modo: "fixo", segundos: 5, ate: 30 }], ["texto", { texto: "tchau" }])), []);
});

test("sem Iniciar, dois Iniciar e nada para enviar", () => {
  const g = emLinha({}, ["texto", { texto: "oi" }]);
  assert.ok(erros({ ...g, nos: g.nos.filter((n) => n.tipo !== "iniciar"), ligacoes: [] }).includes("Falta o Iniciar."));
  const dois = structuredClone(g);
  dois.nos.push({ ...structuredClone(g.nos[0]), id: "ini2" });
  assert.ok(erros(dois).some((m) => m.includes("um Iniciar")));
  const semEnvio = emLinha({}, ["esperar", { modo: "fixo", segundos: 5 }]);
  assert.ok(erros(semEnvio).some((m) => m.includes("não envia nada")));
});

test("passo solto", () => {
  const g = emLinha({}, ["texto", { texto: "oi" }]);
  g.nos.push({ id: "solto", tipo: "texto", x: 0, y: 0, dados: { texto: "perdido" } });
  const e = validarGrafo(g);
  assert.equal(e.ok, false);
  if (!e.ok) assert.ok(e.erros.some((x) => x.noId === "solto" && x.mensagem.includes("solto")));
});

test("ciclo sem espera é recusado; com Esperar ou Aguardar no caminho, aceito", () => {
  const g = emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }]);
  g.ligacoes.push({ id: "volta", de: "p2", saida: "proximo", para: "p1" });
  assert.ok(erros(g).some((m) => m.includes("volta para trás")));
  const comEspera = emLinha({}, ["texto", { texto: "a" }], ["esperar", { modo: "fixo", segundos: 60 }]);
  comEspera.ligacoes.push({ id: "volta", de: "p2", saida: "proximo", para: "p1" });
  assert.deepEqual(erros(comEspera), []);
  const proprio = emLinha({}, ["aleatorio", { caminhos: 2 }], ["texto", { texto: "x" }]);
  proprio.ligacoes = [
    { id: "a", de: "ini", saida: "proximo", para: "p1" },
    { id: "b", de: "p1", saida: "c1", para: "p1" },
    { id: "c", de: "p1", saida: "c2", para: "p2" },
  ];
  assert.ok(erros(proprio).some((m) => m.includes("volta para trás")));
});

test("ligações: saída que não existe, saída repetida e volta ao Iniciar", () => {
  const g = emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }]);
  g.ligacoes.push({ id: "x", de: "p1", saida: "c9", para: "p2" });
  assert.ok(erros(g).some((m) => m.includes("não existe mais")));
  const rep = emLinha({}, ["texto", { texto: "a" }], ["texto", { texto: "b" }]);
  rep.ligacoes.push({ id: "x", de: "ini", saida: "proximo", para: "p2" });
  assert.ok(erros(rep).some((m) => m.includes("um passo só")));
  const volta = emLinha({}, ["texto", { texto: "a" }], ["esperar", { modo: "fixo", segundos: 5 }]);
  volta.ligacoes.push({ id: "x", de: "p2", saida: "proximo", para: "ini" });
  assert.ok(erros(volta).some((m) => m.includes("voltar para o Iniciar")));
});

test("dados de cada nó", () => {
  assert.ok(erros(emLinha({}, ["texto", { texto: "  " }])).some((m) => m.includes("escreva o texto")));
  assert.ok(erros(emLinha({}, ["audio", { midiaId: "" }])).some((m) => m.includes("escolha o áudio")));
  assert.ok(erros(emLinha({}, ["produto", {}])).some((m) => m.includes("escolha o produto")));
  assert.ok(erros(emLinha({}, ["texto", { texto: "a" }], ["esperar", { modo: "aleatorio", segundos: 30, ate: 10 }], ["texto", { texto: "b" }])).some((m) => m.includes("fim tem de ser maior")));
  assert.ok(erros(emLinha({ dias: [] }, ["texto", { texto: "a" }])).some((m) => m.includes("dia da semana")));
  assert.ok(erros(emLinha({ salvos: false, naoSalvos: false }, ["texto", { texto: "a" }])).some((m) => m.includes("para quem")));
  assert.ok(erros(emLinha({ regras: [{ modo: "contem", texto: "" }] }, ["texto", { texto: "a" }])).some((m) => m.includes("palavra de cada condição")));
});

test("lerGrafo tira o que não reconhece e limita números e textos", () => {
  const g = lerGrafo({
    nos: [
      { id: "ini", tipo: "iniciar", dados: { regras: [{ modo: "x", texto: "a".repeat(200) }], dias: [1, 1, 9, -1], de: "25:00" } },
      { id: "e", tipo: "esperar", dados: { segundos: 999999999 } },
      { id: "bad id!", tipo: "texto", dados: { texto: "x" } },
      { id: "z", tipo: "deletar_tudo" },
      { id: "m", tipo: "midia", dados: { midiaId: "../../etc", legenda: 5 } },
      { id: "e", tipo: "texto" }, // id repetido
    ],
    ligacoes: [{ de: "ini", saida: "proximo", para: "e" }, { de: "ini", saida: "proximo", para: "fantasma" }, "lixo"],
  });
  assert.deepEqual(g.nos.map((n) => n.id), ["ini", "e", "m"]);
  const ini = g.nos[0] as Extract<No, { tipo: "iniciar" }>;
  assert.equal(ini.dados.regras[0].modo, "contem");
  assert.equal(ini.dados.regras[0].texto.length, 60);
  assert.deepEqual(ini.dados.dias, [1]);
  assert.equal(ini.dados.de, "00:00");
  assert.equal(ini.dados.grupos, false);
  assert.equal((g.nos[1] as Extract<No, { tipo: "esperar" }>).dados.segundos, 24 * 3600);
  assert.equal((g.nos[2] as Extract<No, { tipo: "midia" }>).dados.midiaId, "");
  assert.equal(g.ligacoes.length, 1);
  assert.deepEqual(lerGrafo(null), { versao: 1, nos: [], ligacoes: [] });
  assert.deepEqual(lerGrafo("{"), { versao: 1, nos: [], ligacoes: [] });
});

test("saídas do Aguardar e do Aleatório; cópia com ids novos", () => {
  const ag: No = { id: "a", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 60, ramos: [{ id: "r1", modo: "contem", texto: "sim" }] } };
  assert.deepEqual(saidasDoNo(ag).map((s) => s.id), ["ramo:r1", "respondeu", "nao_respondeu"]);
  assert.deepEqual(saidasDoNo({ id: "x", tipo: "aleatorio", x: 0, y: 0, dados: { caminhos: 3 } }).map((s) => s.id), ["c1", "c2", "c3"]);
  const g = inicialPreenchido();
  const c = copiarGrafo(g);
  assert.notEqual(c.nos[0].id, g.nos[0].id);
  assert.equal(c.ligacoes[0].de, c.nos[0].id);
  assert.deepEqual(erros(c), []);
});

// ---------------------------------------------------------------------------------------------
// Condições

test("palavras: sem maiúsculas e acentos, palavra inteira", () => {
  assert.equal(normalizarTexto("  Qual o PREÇO?? "), "qual o preco");
  assert.ok(bateRegra("igual", "Oi", "oi!"));
  assert.ok(!bateRegra("igual", "oi", "oi tudo bem"));
  assert.ok(bateRegra("contem", "preço", "qual o PRECO do vaso"));
  assert.ok(!bateRegra("contem", "oi", "boa noite, boi"));
  assert.ok(bateRegra("contem", "boa noite", "Boa noite! tudo bem?"));
  assert.ok(bateRegra("comeca", "quero", "Quero comprar"));
  assert.ok(!bateRegra("comeca", "quero", "eu quero"));
  assert.ok(bateRegra("nao_contem", "cancelar", "quero comprar"));
  assert.ok(!bateRegra("nao_contem", "cancelar", "quero CANCELAR"));
  assert.ok(!bateRegra("contem", "", "qualquer"));
});

test("combinação: qualquer positiva e nenhum 'não contém'", () => {
  const r = [
    { modo: "contem" as const, texto: "preço" },
    { modo: "contem" as const, texto: "valor" },
    { modo: "nao_contem" as const, texto: "atacado" },
  ];
  assert.ok(batePalavras(r, "qual o valor?"));
  assert.ok(!batePalavras(r, "valor no atacado"));
  assert.ok(!batePalavras(r, "bom dia"));
  // falha fechada: sem condição positiva com palavra, nada dispara
  assert.ok(!batePalavras([], "qualquer coisa"));
  assert.ok(!batePalavras([{ modo: "nao_contem", texto: "pare" }], "oi"));
  assert.ok(!batePalavras([{ modo: "contem", texto: "  " }], "oi"));
});

const ini = (d: Partial<DadosIniciar> = {}): DadosIniciar => ({ regras: [{ modo: "contem", texto: "preço" }], salvos: true, naoSalvos: true, grupos: false, dias: [0, 1, 2, 3, 4, 5, 6], de: "00:00", ate: "23:59", ...d });
const segundaMeioDia = new Date(Date.UTC(2026, 10, 30, 15, 0)); // 12:00 em Brasília

test("conversa: contato, grupo e o que nunca responde", () => {
  assert.equal(tipoDaConversa("5511999990000@c.us"), "contato");
  assert.equal(tipoDaConversa("123456789012345@lid"), "contato");
  assert.equal(tipoDaConversa("120363000000000000@g.us"), "grupo");
  assert.equal(tipoDaConversa("5511999990000-1600000000@g.us"), "grupo");
  assert.equal(tipoDaConversa("status@broadcast"), "proibida");
  assert.equal(tipoDaConversa("1700000000@broadcast"), "proibida");
  assert.equal(tipoDaConversa("120363000000000000@newsletter"), "proibida");
  assert.equal(tipoDaConversa("<script>@c.us"), "proibida");
});

test("Iniciar: salvos, não salvos, grupos (desligado por padrão) e status nunca", () => {
  const m = { texto: "qual o preço", conversa: "5511999990000@c.us", salvo: true };
  assert.ok(bateIniciar(ini(), m, segundaMeioDia));
  assert.ok(!bateIniciar(ini({ salvos: false }), m, segundaMeioDia));
  assert.ok(bateIniciar(ini({ salvos: false }), { ...m, salvo: false }, segundaMeioDia));
  assert.ok(!bateIniciar(ini({ naoSalvos: false }), { ...m, salvo: false }, segundaMeioDia));
  const grupo = { ...m, conversa: "120363000000000000@g.us" };
  assert.ok(!bateIniciar(ini(), grupo, segundaMeioDia));
  assert.ok(bateIniciar(ini({ grupos: true }), grupo, segundaMeioDia));
  assert.ok(!bateIniciar(ini({ grupos: true }), { ...m, conversa: "status@broadcast" }, segundaMeioDia));
  assert.ok(!bateIniciar(ini(), { ...m, texto: "bom dia" }, segundaMeioDia));
});

test("dias e horário no fuso do Brasil, inclusive atravessando a noite", () => {
  assert.ok(dentroDoHorario({ dias: [1], de: "08:00", ate: "18:00" }, segundaMeioDia));
  assert.ok(!dentroDoHorario({ dias: [2, 3], de: "08:00", ate: "18:00" }, segundaMeioDia));
  assert.ok(!dentroDoHorario({ dias: [1], de: "13:00", ate: "18:00" }, segundaMeioDia));
  assert.ok(dentroDoHorario({ dias: [1], de: "12:00", ate: "12:00" }, segundaMeioDia));
  const segunda23h = new Date(Date.UTC(2026, 11, 1, 2, 30)); // 23:30 de segunda em Brasília (02:30 UTC de terça)
  assert.ok(dentroDoHorario({ dias: [1], de: "22:00", ate: "06:00" }, segunda23h));
  assert.ok(!dentroDoHorario({ dias: [1], de: "08:00", ate: "18:00" }, segunda23h));
});

test("resposta no Aguardar, espera aleatória e caminho sorteado", () => {
  const d = { segundos: 60, ramos: [{ id: "s", modo: "contem" as const, texto: "sim" }, { id: "n", modo: "igual" as const, texto: "não" }] };
  assert.equal(saidaDaResposta(d, "Sim, quero"), "ramo:s");
  assert.equal(saidaDaResposta(d, "nao"), "ramo:n");
  assert.equal(saidaDaResposta(d, "talvez"), "respondeu");
  assert.equal(segundosDaEspera({ modo: "fixo", segundos: 7, ate: 99 }, () => 0.9), 7);
  assert.equal(segundosDaEspera({ modo: "aleatorio", segundos: 10, ate: 20 }, () => 0), 10);
  assert.equal(segundosDaEspera({ modo: "aleatorio", segundos: 10, ate: 20 }, () => 0.9999), 20);
  assert.equal(caminhoSorteado({ caminhos: 3 }, () => 0), "c1");
  assert.equal(caminhoSorteado({ caminhos: 3 }, () => 0.5), "c2");
  assert.equal(caminhoSorteado({ caminhos: 3 }, () => 0.99999), "c3");
});

test("Iniciar só com 'não contém' ou sem palavra não passa no validador", () => {
  assert.ok(erros(emLinha({ regras: [{ modo: "nao_contem", texto: "pare" }] }, ["texto", { texto: "a" }])).some((m) => m.includes("pelo menos uma palavra")));
  assert.ok(erros(emLinha({ regras: [] }, ["texto", { texto: "a" }])).some((m) => m.includes("pelo menos uma palavra")));
  assert.deepEqual(erros(emLinha({ regras: [{ modo: "comeca", texto: "oi" }, { modo: "nao_contem", texto: "pare" }] }, ["texto", { texto: "a" }])), []);
  assert.ok(temCondicaoPositiva([{ modo: "igual", texto: "x" }]));
  assert.ok(!temCondicaoPositiva([{ modo: "nao_contem", texto: "x" }]));
});

test("contato que não dá para saber se é salvo: só dispara com salvos e não salvos ligados", () => {
  const m = { texto: "qual o preço", conversa: "123456789012345@lid", salvo: null };
  assert.ok(bateIniciar(ini(), m, segundaMeioDia));
  assert.ok(!bateIniciar(ini({ naoSalvos: false }), m, segundaMeioDia));
  assert.ok(!bateIniciar(ini({ salvos: false }), m, segundaMeioDia));
});

test("só mensagens de conteúdo contam", () => {
  for (const t of ["chat", "image", "video", "document", "ptt", "audio", "sticker", "location", "vcard"]) assert.ok(ehMensagemDeConteudo(t), t);
  for (const t of ["e2e_notification", "notification_template", "revoked", "call_log", "gp2", "ciphertext", "protocol", "", undefined]) assert.ok(!ehMensagemDeConteudo(t), String(t));
});
