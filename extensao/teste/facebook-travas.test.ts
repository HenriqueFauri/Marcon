// Travas do Facebook e do botão de áudio que a revisão de 30/11/2026 apontou sem teste. DOM e chrome
// falsos, só com o que o código usa. Nada aqui fala com servidor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { anexarNoFacebook, conversaDoFacebook, inserirNoFacebook } from "../src/conversa-fb.ts";

const g = globalThis as unknown as Record<string, unknown>;

class DT {
  dados = "";
  files: unknown[] = [];
  items = { add: (f: unknown) => this.files.push(f) };
  setData(_t: string, v: string) {
    this.dados = v;
  }
}
class Colar extends Event {
  clipboardData: DT;
  constructor(tipo: string, o: { clipboardData: DT }) {
    super(tipo);
    this.clipboardData = o.clipboardData;
  }
}
g.DataTransfer = DT;
g.ClipboardEvent = Colar;

interface Item {
  getAttribute: (n: string) => string | null;
}
const item = (nome: string): Item => ({ getAttribute: (n) => (n === "aria-label" ? nome : null) });

// Uma conversa falsa: a região com a caixa, o seletor de arquivo e a lista de anexos
function conversa(opcoes: { aoAnexar?: (itens: Item[], nome: string) => void; aoColar?: (caixa: { textContent: string }, texto: string) => void } = {}) {
  const itens: Item[] = [];
  const eventos: string[] = [];
  let rotulo = "Escrever para Maria";
  const caixa = {
    textContent: "",
    getAttribute: (n: string) => (n === "aria-label" ? rotulo : null),
    getClientRects: () => [1],
    focus: () => {},
    closest: () => regiao,
    dispatchEvent: (ev: Event) => {
      eventos.push(`caixa:${ev.type}`);
      if (ev instanceof Colar) {
        const arquivo = ev.clipboardData.files[0] as { name: string } | undefined;
        if (arquivo) opcoes.aoAnexar?.(itens, arquivo.name);
        else opcoes.aoColar?.(caixa, ev.clipboardData.dados);
      }
      return true;
    },
  };
  const entrada = {
    files: [] as { name: string }[],
    dispatchEvent: (ev: Event) => {
      eventos.push(`arquivo:${ev.type}`);
      opcoes.aoAnexar?.(itens, entrada.files[0].name);
      return true;
    },
  };
  const regiao = {
    querySelectorAll: (s: string) => (s.includes("textbox") ? [caixa] : [...itens]),
    querySelector: () => entrada,
  };
  const doc = { querySelectorAll: () => [regiao], location: { pathname: "/" }, getSelection: () => null } as unknown as Document;
  return {
    doc,
    caixa,
    eventos,
    trocarPara: (nome: string) => (rotulo = `Escrever para ${nome}`),
    id: () => {
      const r = conversaDoFacebook(doc);
      if (!r.ok) throw new Error(r.motivo);
      return r.conversa.id;
    },
  };
}

const arquivo = (nome: string, tipo = "audio/wav") => new File(["x"], nome, { type: tipo });

test("anexo: com a conversa trocada depois do clique, nada é entregue", async () => {
  const c = conversa();
  const doClique = c.id();
  c.trocarPara("João");
  assert.deepEqual(await anexarNoFacebook(arquivo("voz.wav"), doClique, c.doc, 300), { ok: false, motivo: "mudou" });
  assert.deepEqual(await anexarNoFacebook(arquivo("voz.wav"), "", c.doc, 300), { ok: false, motivo: "mudou" });
  assert.deepEqual(c.eventos, []);
});

test("anexo: só conta com o item do próprio arquivo; na caixa e no seletor, a única ação é o change", async () => {
  const c = conversa({ aoAnexar: (itens, nome) => itens.push(item(nome)) });
  assert.deepEqual(await anexarNoFacebook(arquivo("voz.wav"), c.id(), c.doc, 600), { ok: true, nome: "Maria" });
  assert.deepEqual(c.eventos, ["arquivo:change"]);
});

test("anexo: item de outro arquivo não vira sucesso", async () => {
  const c = conversa({ aoAnexar: (itens) => itens.push(item("outro.pdf")) });
  assert.deepEqual(await anexarNoFacebook(arquivo("voz.wav"), c.id(), c.doc, 400), { ok: false, motivo: "nao-abriu" });
});

test("anexo: um por vez; o segundo é recusado enquanto o primeiro não termina", async () => {
  const c = conversa({ aoAnexar: (itens, nome) => setTimeout(() => itens.push(item(nome)), 250) });
  const id = c.id();
  const primeiro = anexarNoFacebook(arquivo("a.wav"), id, c.doc, 1000);
  assert.deepEqual(await anexarNoFacebook(arquivo("b.wav"), id, c.doc, 1000), { ok: false, motivo: "ocupado" });
  assert.equal((await primeiro).ok, true);
  // liberado depois de terminar
  assert.equal((await anexarNoFacebook(arquivo("b.wav"), id, c.doc, 1000)).ok, true);
});

test("texto: uma colagem só, sem os sinais do WhatsApp", async () => {
  const c = conversa({ aoColar: (caixa, texto) => (caixa.textContent += texto) });
  assert.deepEqual(await inserirNoFacebook("*Garrafa*\nDisponível", c.doc, 400), { ok: true, nome: "Maria" });
  assert.equal(c.caixa.textContent, "Garrafa\nDisponível");
  assert.deepEqual(c.eventos, ["caixa:paste"]);
});

test("texto: sem confirmação, não tenta de novo (para nunca escrever em dobro)", async () => {
  const c = conversa();
  assert.deepEqual(await inserirNoFacebook("Oi", c.doc, 300), { ok: false, motivo: "nao-entrou" });
  assert.deepEqual(c.eventos, ["caixa:paste"]);
});

// ---------------------------------------------------------------------------------------------
// Botão de áudio (acoes.ts)

function chromeFalso(destino: "whatsapp" | "facebook", atraso = 40) {
  const pedidos: string[] = [];
  g.chrome = {
    runtime: {
      sendMessage: (p: { tipo: string }, responder: (r: unknown) => void) => {
        pedidos.push(p.tipo);
        // o service worker demora: é nessa espera que o segundo clique entrava
        const respostas: Record<string, unknown> = {
          destino,
          alvo: { ok: true, onde: destino, aba: 1, conversa: "c1" },
          anexarAudio: { anexou: true, mensagem: "Anexado." },
          conversaAberta: { id: "c1", nome: "Bruna" },
          confirmarVoz: "cancelar",
        };
        setTimeout(() => responder({ ok: true, dados: respostas[p.tipo] ?? null }), atraso);
      },
    },
    storage: { local: { get: async () => ({ marcon_ajustes: { perguntarAudio: false, barra: true } }) } },
  };
  g.document = { querySelectorAll: () => [] };
  g.window = { dispatchEvent: () => true };
  g.AudioEncoder = class {};
  // o mínimo para a conversão em WAV: decodifica "1 segundo" e devolve algumas amostras
  g.OfflineAudioContext = class {
    destination = {};
    decodeAudioData = async () => ({ duration: 0.001 });
    createBufferSource = () => ({ buffer: null, connect: () => {}, start: () => {} });
    startRendering = async () => ({ getChannelData: () => new Float32Array(24) });
  };
  return pedidos;
}

function botao(rotulo: string, trocadoEm?: number) {
  return {
    textContent: rotulo,
    disabled: false,
    dataset: trocadoEm ? { trocadoEm: String(trocadoEm) } : {},
    childNodes: [] as unknown[],
    children: [] as unknown[],
    classList: { add: () => {}, remove: () => {} },
    replaceChildren: () => {},
  } as unknown as HTMLButtonElement;
}

test("áudio: três cliques seguidos fazem uma ação só, e o botão libera no fim", async () => {
  chromeFalso("whatsapp");
  const { enviarAudioDeVoz } = await import("../src/acoes.ts");
  let leituras = 0;
  const obter = async () => {
    leituras++;
    return "falhou de propósito";
  };
  const b = botao("Enviar áudio de voz");
  const cliques = [enviarAudioDeVoz("a", obter, b), enviarAudioDeVoz("a", obter, b), enviarAudioDeVoz("a", obter, botao("Enviar áudio de voz"))];
  assert.equal(b.disabled, true, "o botão trava no próprio clique");
  await Promise.all(cliques);
  assert.equal(leituras, 1);
  assert.equal(b.disabled, false);
  // liberado: um novo clique funciona
  await enviarAudioDeVoz("a", obter, b);
  assert.equal(leituras, 2);
});

test("áudio: botão que dizia Anexar não envia voz se a conversa à vista virou o WhatsApp", async () => {
  const pedidos = chromeFalso("whatsapp");
  const { enviarAudioDeVoz } = await import("../src/acoes.ts");
  let leituras = 0;
  assert.equal(await enviarAudioDeVoz("a", async () => (leituras++, "x"), botao("Anexar áudio")), false);
  assert.equal(leituras, 0);
  assert.ok(!pedidos.includes("enviarVoz"));
});

test("áudio: rótulo recém trocado recusa, mesmo com o service worker lento", async () => {
  // resposta lenta (200 ms) e rótulo trocado há 1,4 s: a conta feita no clique recusa (com folga de
  // 100 ms para máquina lenta); feita depois da espera, passaria de 1,5 s e deixaria enviar
  const pedidos = chromeFalso("whatsapp", 200);
  const { enviarAudioDeVoz } = await import("../src/acoes.ts");
  let leituras = 0;
  assert.equal(await enviarAudioDeVoz("a", async () => (leituras++, "x"), botao("Enviar áudio de voz", Date.now() - 1400)), false);
  assert.equal(leituras, 0);
  assert.ok(!pedidos.includes("enviarVoz"));
});

test("áudio no Facebook: converte, anexa e nunca pede envio de voz", async () => {
  const pedidos = chromeFalso("facebook");
  const { enviarAudioDeVoz } = await import("../src/acoes.ts");
  assert.equal(await enviarAudioDeVoz("a", async () => new ArrayBuffer(8), botao("Anexar áudio")), true);
  assert.ok(pedidos.includes("alvo"), "a conversa é guardada antes de anexar");
  assert.ok(pedidos.indexOf("alvo") < pedidos.indexOf("anexarAudio"));
  assert.ok(!pedidos.includes("enviarVoz"));
  assert.ok(!pedidos.includes("conversaAberta"));
});

test("áudio com sempre=true (barra e paleta): pergunta mesmo com perguntarAudio desligado e não envia", async () => {
  const pedidos = chromeFalso("whatsapp");
  const g = globalThis as Record<string, unknown>;
  g.AudioData = class { close() {} };
  g.AudioEncoder = class {
    #out: (c: { byteLength: number; duration: number; copyTo: (d: Uint8Array) => void }) => void;
    constructor(init: { output: (c: { byteLength: number; duration: number; copyTo: (d: Uint8Array) => void }) => void }) { this.#out = init.output; }
    configure() {}
    encode() { this.#out({ byteLength: 4, duration: 20000, copyTo: (d) => d.set([1, 2, 3, 4]) }); }
    async flush() {}
    close() {}
  };
  const { enviarAudioDeVoz } = await import("../src/acoes.ts");
  assert.equal(await enviarAudioDeVoz("Garantia", async () => new ArrayBuffer(8), botao("Voz"), undefined, "0:24", true), false);
  assert.ok(pedidos.includes("confirmarVoz"));
  assert.ok(!pedidos.includes("enviarVoz"));
});
