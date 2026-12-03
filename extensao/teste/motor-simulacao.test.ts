// Simulação do motor contra um WhatsApp falso: muitas conversas, mensagens recebidas falsas (com e sem
// palavra-chave, de grupo, de status, antigas), o dono escrevendo no meio e a página recarregando em
// qualquer instante (inclusive no meio de um envio). Depois confere as travas em cima da contagem de
// envios. Semente fixa: o mesmo resultado sempre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Motor, type Conteudo, type EstadoGuardado, type FluxoAtivo, type PortaBanco, type PortaEstado, type PortaWhatsApp, type Relogio } from "../src/motor.ts";
import { LIMITE_ENVIOS_EXECUCAO, type Grafo, type No } from "../../src/lib/fluxos.ts";
import { BancoFalso, RelogioFalso, WhatsAppFalso, emLinha, tique } from "./motor-falsos.ts";

function semente(n: number) {
  let s = n >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// Página: as portas do motor deixam de responder quando ela "fecha" (como o navegador matando a aba)
class Pagina {
  vivo = true;
  constructor() {}
}
const nunca = <T>() => new Promise<T>(() => {});

function portas(p: Pagina, relogio: RelogioFalso, wa: WhatsAppFalso, banco: BancoFalso, guardado: { valor: EstadoGuardado | null }) {
  const r: Relogio = {
    agora: () => relogio.agora(),
    agendar: (ms, fazer) => relogio.agendar(ms, () => p.vivo && fazer()),
  };
  const w: PortaWhatsApp = {
    enviar: (c: string, x: Conteudo) => (p.vivo ? wa.enviar(c, x).then((r) => (p.vivo ? r : nunca<typeof r>())) : nunca()),
    mensagensDesde: async () => ({ cliente: null, dono: false }),
  };
  const b: PortaBanco = {
    iniciar: (e) => (p.vivo ? banco.iniciar(e) : nunca()),
    atualizar: (id, m) => (p.vivo ? banco.atualizar(id, m) : nunca()),
    reservarEnvio: (e) => (p.vivo ? banco.reservarEnvio(e) : nunca()),
    conteudo: (no: No) => (p.vivo ? banco.conteudo(no) : nunca()),
  };
  const g: PortaEstado = {
    ler: async () => (guardado.valor ? structuredClone(guardado.valor) : null),
    gravar: async (e) => {
      if (p.vivo) guardado.valor = structuredClone(e);
    },
  };
  return { r, w, b, g };
}

const CONTATOS = Array.from({ length: 25 }, (_, i) => `55119${String(80000000 + i)}@c.us`);
const PROIBIDAS = ["status@broadcast", "1700000000@broadcast", "120363000000000000@newsletter"];
const GRUPO = "120363000000000001@g.us";

function fluxos(): FluxoAtivo[] {
  const preco = emLinha({}, ["texto", { texto: "Oi! Segue o preço." }], ["esperar", { modo: "aleatorio", segundos: 5, ate: 40 }], ["texto", { texto: "Quer o catálogo?" }]);
  const ag: Grafo = {
    versao: 1,
    nos: [
      ...emLinha({ regras: [{ modo: "comeca", texto: "catalogo" }] }, ["texto", { texto: "Quer ver fotos?" }]).nos,
      { id: "ag", tipo: "aguardar", x: 0, y: 0, dados: { segundos: 120, ramos: [{ id: "s", modo: "contem", texto: "sim" }] } },
      { id: "foto", tipo: "midia", x: 0, y: 0, dados: { midiaId: "11111111-1111-4111-8111-111111111111", legenda: "Fotos" } },
      { id: "ok", tipo: "texto", x: 0, y: 0, dados: { texto: "Combinado" } },
      { id: "lemb", tipo: "texto", x: 0, y: 0, dados: { texto: "Estou por aqui" } },
    ],
    ligacoes: [
      { id: "a", de: "ini", saida: "proximo", para: "p1" },
      { id: "b", de: "p1", saida: "proximo", para: "ag" },
      { id: "c", de: "ag", saida: "ramo:s", para: "foto" },
      { id: "d", de: "ag", saida: "respondeu", para: "ok" },
      { id: "e", de: "ag", saida: "nao_respondeu", para: "lemb" },
    ],
  };
  // um fluxo que dá voltas com espera: tem de parar nas 30 mensagens
  const voltas = emLinha({ regras: [{ modo: "igual", texto: "lembrete" }] }, ["texto", { texto: "Lembrete" }], ["esperar", { modo: "fixo", segundos: 30 }]);
  voltas.ligacoes.push({ id: "volta", de: "p2", saida: "proximo", para: "p1" });
  return [
    { id: "preco", titulo: "Preço", grafo: preco, reiniciarHoras: 24 },
    { id: "catalogo", titulo: "Catálogo", grafo: ag, reiniciarHoras: 24 },
    { id: "voltas", titulo: "Voltas", grafo: voltas, reiniciarHoras: 24 },
  ];
}

const FRASES = ["qual o preço?", "Preço do vaso", "catálogo por favor", "sim", "não sei", "bom dia", "lembrete", "oi", "PRECO", "quero ver o catalogo"];

async function simular(seed: number) {
  const sorte = semente(seed);
  const relogio = new RelogioFalso();
  const wa = new WhatsAppFalso(relogio);
  const banco = new BancoFalso(relogio);
  const guardado = { valor: null as EstadoGuardado | null };
  const lista = fluxos();
  for (const f of lista) banco.ativos.add(f.id);
  let pagina = new Pagina();
  let ids = 0;
  const donoEscreveu: { conversa: string; em: number }[] = [];
  let recargas = 0;

  const abrirPagina = async () => {
    pagina = new Pagina();
    const p = portas(pagina, relogio, wa, banco, guardado);
    const m = new Motor(p.w, p.b, p.g, p.r, { sorteio: sorte, novoId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}` });
    const viva = pagina;
    wa.eco = (msg) => {
      if (viva.vivo) void m.receber(msg);
    };
    await m.abrir(true, lista);
    return m;
  };
  let motor = await abrirPagina();
  let fecharNoEnvio = false;
  let fechouNoEnvio = 0;
  wa.latencia = 5;
  wa.aoComecar = () => {
    if (pagina.vivo && sorte() < 0.08) {
      pagina.vivo = false; // fechou com o envio saindo: o WhatsApp falso nem chega a mandar
      fecharNoEnvio = true;
    }
  };

  const fim = relogio.agora() + 2 * 24 * 3600_000; // dois dias
  while (relogio.agora() < fim) {
    const r = sorte();
    if (r < 0.35) {
      const conversa = sorte() < 0.9 ? CONTATOS[Math.floor(sorte() * CONTATOS.length)] : sorte() < 0.5 ? GRUPO : PROIBIDAS[Math.floor(sorte() * PROIBIDAS.length)];
      const texto = FRASES[Math.floor(sorte() * FRASES.length)];
      const velha = sorte() < 0.05;
      void motor.receber({ id: `false_${++ids}`, conversa, nome: "Cliente", texto, deMim: false, salvo: sorte() < 0.7, tipo: "chat", em: velha ? relogio.agora() - 3600_000 : relogio.agora() });
    } else if (r < 0.45) {
      const rodando = motor.execucoes().filter((e) => e.estado !== "pausada");
      const conversa = rodando.length && sorte() < 0.7 ? rodando[Math.floor(sorte() * rodando.length)].conversa : CONTATOS[Math.floor(sorte() * CONTATOS.length)];
      const ativa = motor.execucoes().find((e) => e.conversa === conversa && e.estado !== "pausada");
      void motor.receber({ id: `true_dono_${++ids}`, conversa, nome: "", texto: "deixa comigo", deMim: true, salvo: true, tipo: "chat", em: relogio.agora() });
      if (ativa) donoEscreveu.push({ conversa, em: relogio.agora() });
    } else if (r < 0.48) {
      // a página fecha em qualquer ponto: às vezes com coisa em andamento
      for (let i = Math.floor(sorte() * 40); i > 0; i--) await tique();
      pagina.vivo = false;
      recargas += 1;
      await relogio.passar(Math.floor(sorte() * 5 * 60_000)); // fechada de 0 a 5 minutos
      motor = await abrirPagina();
    }
    await relogio.passar(Math.floor(sorte() * 120_000));
    if (fecharNoEnvio) {
      fecharNoEnvio = false;
      fechouNoEnvio += 1;
      recargas += 1;
      await relogio.passar(Math.floor(sorte() * 60_000));
      motor = await abrirPagina();
    }
  }
  pagina.vivo = true;
  await relogio.passar(3600_000);
  return { wa, banco, donoEscreveu, recargas, fechouNoEnvio };
}

for (const seed of [1, 7, 42, 2026]) {
  test(`simulação (semente ${seed}): travas valem em dois dias de conversa com recargas`, async () => {
    const { wa, banco, donoEscreveu, recargas, fechouNoEnvio } = await simular(seed);
    const motivos = new Set(banco.execucoes.map((x) => x.motivo));
    assert.ok(wa.envios.length > 50, `poucos envios para valer o teste (${wa.envios.length})`);
    assert.ok(recargas > 10 && fechouNoEnvio > 0, "recarregou pouco");
    assert.ok(donoEscreveu.length > 0, "o dono não escreveu em nenhuma conversa com fluxo");
    for (const m of ["Fluxo concluído.", "A página recarregou no meio de um envio. Nada foi reenviado."]) assert.ok(motivos.has(m), `nenhuma execução terminou com "${m}"`);
    assert.ok(motivos.has("Você escreveu na conversa.") || motivos.has("Ficou pausado mais de um dia."), "nenhuma execução foi pausada pelo dono");

    // o envio que estava saindo quando a página fechou não saiu de novo depois
    const recarregou = banco.execucoes.filter((x) => x.motivo === "A página recarregou no meio de um envio. Nada foi reenviado.");
    for (const x of recarregou) {
      const ultima = banco.reservas.filter((r) => r.execucaoId === x.id).at(-1)!;
      const mesmaNoDepois = banco.reservas.filter((r) => r.execucaoId === x.id && r.noId === ultima.noId);
      assert.equal(mesmaNoDepois.length, x.fluxoId === "voltas" ? mesmaNoDepois.length : 1);
    }

    // nunca em grupo (Iniciar sem grupos), status, lista ou canal
    for (const e of wa.envios) assert.match(e.conversa, /@c\.us$/, `envio para ${e.conversa}`);

    // intervalo mínimo entre envios da conta, inclusive atravessando as recargas
    for (let i = 1; i < wa.envios.length; i++) assert.ok(wa.envios[i].em - wa.envios[i - 1].em >= 5000, `envios ${i - 1} e ${i} com ${wa.envios[i].em - wa.envios[i - 1].em} ms`);

    // todo envio tem registro no banco antes, e nunca há mais envios que registros
    assert.ok(wa.envios.length <= banco.reservas.length);

    // uma execução ativa por conversa no fim, e no máximo 30 envios por execução
    const porExec = new Map<string, number>();
    for (const r of banco.reservas) porExec.set(r.execucaoId, (porExec.get(r.execucaoId) ?? 0) + 1);
    for (const [, n] of porExec) assert.ok(n <= LIMITE_ENVIOS_EXECUCAO);
    const ativas = banco.execucoes.filter((x) => ["rodando", "esperando", "aguardando", "pausada"].includes(x.estado));
    assert.equal(new Set(ativas.map((x) => x.conversa)).size, ativas.length);

    // o mesmo fluxo não recomeça para o mesmo contato antes de 24 h
    const inicios = new Map<string, number[]>();
    for (const x of banco.execucoes) inicios.set(`${x.fluxoId}|${x.conversa}`, [...(inicios.get(`${x.fluxoId}|${x.conversa}`) ?? []), x.iniciadaEm]);
    for (const [, ts] of inicios) for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= 24 * 3600_000);

    // nada se repete: nos fluxos sem volta, cada passo sai no máximo uma vez por execução
    const vistos = new Set<string>();
    for (const r of banco.reservas) {
      const exec = banco.execucoes.find((x) => x.id === r.execucaoId)!;
      if (exec.fluxoId === "voltas") continue;
      const chave = `${r.execucaoId}|${r.noId}`;
      assert.ok(!vistos.has(chave), `passo ${r.noId} registrado duas vezes na execução ${r.execucaoId}`);
      vistos.add(chave);
    }

    // depois que o dono escreveu numa conversa com fluxo ativo, aquela execução não mandou mais nada
    for (const d of donoEscreveu) {
      const exec = banco.execucoes.filter((x) => x.conversa === d.conversa && x.iniciadaEm <= d.em).at(-1);
      if (!exec) continue;
      const depois = banco.reservas.filter((r) => r.execucaoId === exec.id && r.em > d.em + 100);
      assert.equal(depois.length, 0, `execução ${exec.id} mandou depois do dono escrever`);
    }
  });
}
