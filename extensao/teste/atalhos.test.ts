// Autocomplete com /: o gatilho, a ordem, as cores do menu e a troca do trecho na caixa (sem enviar).
// DOM falso, só com o que o código usa. Nada aqui fala com servidor.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CORES_DO_MENU, MAX_ITENS_MENU, decidirTecla, ordemDoMenu, termoDoAtalho } from "../src/atalhos.ts";
import { trocarTrecho } from "../src/inserir.ts";
import { carregarAtalhos, lerDadosDasVariaveis } from "../src/respostas-db.ts";

test("termoDoAtalho: a barra no começo de uma palavra abre o menu", () => {
  assert.deepEqual(termoDoAtalho("/"), { termo: "", tamanho: 1 });
  assert.deepEqual(termoDoAtalho("/pi"), { termo: "pi", tamanho: 3 });
  assert.deepEqual(termoDoAtalho("oi, tudo bem? /pix"), { termo: "pix", tamanho: 4 });
  assert.deepEqual(termoDoAtalho("linha /Pi"), { termo: "Pi", tamanho: 3 });
});

test("termoDoAtalho: URL, meio de palavra, espaço e termo longo não abrem", () => {
  assert.equal(termoDoAtalho("https://x"), null);
  assert.equal(termoDoAtalho("veja https://"), null);
  assert.equal(termoDoAtalho("a/b"), null);
  assert.equal(termoDoAtalho("/pix "), null);
  assert.equal(termoDoAtalho("/pi x"), null);
  assert.equal(termoDoAtalho(""), null);
  assert.equal(termoDoAtalho("oi"), null);
  assert.equal(termoDoAtalho("/" + "a".repeat(21)), null);
  assert.deepEqual(termoDoAtalho("/" + "a".repeat(20)), { termo: "a".repeat(20), tamanho: 21 });
  assert.equal(termoDoAtalho("/é"), null);
});

const msg = (id: string, titulo: string, atalho: string | null, texto = "texto") => ({ id, titulo, atalho, texto });

test("ordemDoMenu: termo vazio põe as com atalho primeiro, na ordem da lista", () => {
  const lista = [msg("1", "Sem a", null), msg("2", "Pix", "pix"), msg("3", "Sem b", null), msg("4", "Oi", "oi")];
  assert.deepEqual(ordemDoMenu(lista, "").map((r) => r.id), ["2", "4", "1", "3"]);
});

test("ordemDoMenu: com termo, o atalho exato e o prefixo vêm primeiro; sem resultado, vazio", () => {
  const lista = [msg("1", "Pagamento", "pagamento", "mande pix"), msg("2", "Chave", "pix"), msg("3", "Pixel", "pixel")];
  assert.deepEqual(ordemDoMenu(lista, "pix").map((r) => r.id), ["2", "3", "1"]);
  assert.deepEqual(ordemDoMenu(lista, "zzz"), []);
});

test("ordemDoMenu: no máximo 30", () => {
  const lista = Array.from({ length: 45 }, (_, i) => msg(String(i), `M${i}`, `a${i}`));
  assert.equal(ordemDoMenu(lista, "").length, MAX_ITENS_MENU);
  assert.equal(ordemDoMenu(lista, "a").length, MAX_ITENS_MENU);
});

test("as cores do menu são as do tokens.css, no claro e no escuro", () => {
  const aqui = join(dirname(fileURLToPath(import.meta.url)), "..");
  const tokens = readFileSync(join(aqui, "..", "src", "design", "tokens.css"), "utf8").replace(/\r\n/g, "\n");
  const claro = tokens.slice(tokens.indexOf(":root {"), tokens.indexOf('\n}', tokens.indexOf(":root {")));
  const escuroI = tokens.indexOf(':root[data-theme="dark"]');
  const escuro = tokens.slice(escuroI, tokens.indexOf("\n}", escuroI));
  const valor = (b: string, n: string) => b.match(new RegExp(String.raw`^\s*--${n}\s*:\s*([^;]+);`, "m"))?.[1].trim();
  const mapa = { surface: "surface", ink: "ink", inkMuted: "ink-muted", fill: "fill", line: "line", brandText: "brand-text" } as const;
  for (const [campo, nome] of Object.entries(mapa)) {
    assert.equal(CORES_DO_MENU.light[campo as keyof typeof mapa], valor(claro, nome), `claro ${nome}`);
    assert.equal(CORES_DO_MENU.dark[campo as keyof typeof mapa], valor(escuro, nome), `escuro ${nome}`);
  }
});

// ---- trocarTrecho contra uma caixa falsa -------------------------------------------------------

const g = globalThis as unknown as Record<string, unknown>;
class DT {
  dados = "";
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

// Editor de uma linha: um nó de texto, seleção e range simples. `colar` decide o que o editor faz com o paste.
function editor(texto: string, cursor: number, colar: "troca" | "ignora" | "outro") {
  const eventos: string[] = [];
  const comandos: string[] = [];
  const no = { nodeType: 3, data: texto };
  const sel = { anchorNode: no as unknown, anchorOffset: cursor, isCollapsed: true, ini: 0, fim: 0, removeAllRanges() {}, addRange(r: { ini: number; fim: number }) { sel.ini = r.ini; sel.fim = r.fim; sel.anchorOffset = r.fim; } };
  const doc = {
    getSelection: () => sel,
    createRange: () => {
      const r = { ini: 0, fim: 0, setStart: (_n: unknown, o: number) => (r.ini = o), setEnd: (_n: unknown, o: number) => (r.fim = o), toString: () => no.data.slice(r.ini, r.fim) };
      return r;
    },
    execCommand: (c: string, _u?: boolean, v?: string) => {
      comandos.push(v === undefined ? c : `${c}:${v}`);
      if (c === "delete") {
        no.data = no.data.slice(0, sel.ini) + no.data.slice(sel.fim);
        sel.fim = sel.anchorOffset = sel.ini;
      } else if (c === "insertText") {
        no.data = no.data.slice(0, sel.anchorOffset) + v + no.data.slice(sel.anchorOffset);
        sel.anchorOffset += (v ?? "").length;
      } else if (c === "insertLineBreak") {
        no.data = no.data.slice(0, sel.anchorOffset) + "\n" + no.data.slice(sel.anchorOffset);
        sel.anchorOffset += 1;
      }
      return true;
    },
  };
  const caixa = {
    ownerDocument: doc,
    contains: (n: unknown) => n === no,
    focus() {},
    get textContent() {
      return no.data;
    },
    dispatchEvent(ev: Event) {
      eventos.push(ev.type);
      if (ev instanceof Colar && colar !== "ignora") {
        const t = ev.clipboardData.dados;
        if (colar === "troca") no.data = no.data.slice(0, sel.ini) + t + no.data.slice(sel.fim);
        else no.data = "outra coisa";
      }
      return true;
    },
  };
  return { caixa: caixa as unknown as HTMLElement, no, eventos, comandos };
}

test("trocarTrecho: o /termo sai, o texto entra por colar e nada é enviado", async () => {
  const e = editor("oi /pix", 7, "troca");
  const r = await trocarTrecho(e.caixa, 4, "Chave Pix:\n123");
  assert.deepEqual(r, { ok: true, metodo: "colar" });
  assert.equal(e.no.data, "oi Chave Pix:\n123");
  assert.deepEqual(e.eventos, ["paste"]);
  assert.deepEqual(e.comandos, []);
});

test("trocarTrecho: se o colar não muda nada, apaga o trecho e digita linha a linha, sem Enter", async () => {
  const e = editor("/pix", 4, "ignora");
  const r = await trocarTrecho(e.caixa, 4, "Chave:\n123");
  assert.deepEqual(r, { ok: true, metodo: "digitar" });
  assert.equal(e.no.data, "Chave:\n123");
  assert.deepEqual(e.comandos, ["delete", "insertText:Chave:", "insertLineBreak", "insertText:123"]);
  assert.ok(!e.eventos.some((t) => t === "keydown" || t === "keypress"));
});

test("trocarTrecho: se algo mudou e não é o nosso texto, não escreve por cima", async () => {
  const e = editor("/pix", 4, "outro");
  const r = await trocarTrecho(e.caixa, 4, "Chave");
  assert.deepEqual(r, { ok: false, motivo: "nao-entrou" });
  assert.deepEqual(e.comandos, []);
});

test("trocarTrecho: trecho que não começa com / ou cursor curto demais não mexe na caixa", async () => {
  const a = editor("oi pix", 6, "troca");
  assert.deepEqual(await trocarTrecho(a.caixa, 4, "x"), { ok: false, motivo: "nao-entrou" });
  assert.equal(a.eventos.length, 0);
  const b = editor("/pix", 2, "troca");
  assert.deepEqual(await trocarTrecho(b.caixa, 4, "x"), { ok: false, motivo: "nao-entrou" });
  assert.equal(b.eventos.length, 0);
});

// ---- dados: fallback da sessão e lista do menu ------------------------------------------------

interface Fake {
  getUser: () => Promise<{ data: { user: unknown }; error: unknown }>;
  sessao?: unknown;
}
function banco(f: Fake, lista: unknown[] = []) {
  const consulta = (dados: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "not", "eq", "limit"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data: null, error: null });
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: dados, error: null }).then(ok);
    return q;
  };
  return {
    auth: { getUser: f.getUser, getSession: async () => ({ data: { session: f.sessao ?? null } }) },
    from: (t: string) => consulta(t === "respostas_prontas" ? lista : []),
    rpc: async () => ({ data: { plano: "pago" }, error: null }),
  } as never;
}

test("dadosDasVariaveis: getUser falhou, usa o user_metadata da sessão e avisa que falhou", async () => {
  const db = banco({ getUser: async () => ({ data: { user: null }, error: { message: "rede" } }), sessao: { user: { user_metadata: { nome_negocio: "Loja X", empresa_pix: "123" } } } });
  const r = await lerDadosDasVariaveis(db, "https://x.com");
  assert.equal(r.dados.negocio, "Loja X");
  assert.equal(r.dados.pix, "123");
  assert.equal(r.falhou, true);
});

test("dadosDasVariaveis: com getUser certo, não falhou", async () => {
  const db = banco({ getUser: async () => ({ data: { user: { user_metadata: { nome_negocio: "Loja Y" } } }, error: null }) });
  const r = await lerDadosDasVariaveis(db, "https://x.com");
  assert.equal(r.dados.negocio, "Loja Y");
  assert.equal(r.falhou, false);
});

test("carregarAtalhos: texto preenchido, e a mensagem que fica vazia sai da lista", async () => {
  const lista = [
    { id: "1", titulo: "Saudação", texto: "Oi! Aqui é da {negocio}.", atalho: "oi", ordem: 0 },
    { id: "2", titulo: "Só pix", texto: "{pix}", atalho: "pix", ordem: 1 },
  ];
  const db = banco({ getUser: async () => ({ data: { user: { user_metadata: { nome_negocio: "Loja Z" } } }, error: null }), sessao: { user: { user_metadata: {} } } }, lista);
  const r = await carregarAtalhos(db, "https://x.com");
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.dados, [{ id: "1", titulo: "Saudação", atalho: "oi", texto: "Oi! Aqui é da Loja Z." }]);
});

// ---- teclado: a trava de envio ----------------------------------------------------------------

const BOOL = [false, true];
test("Enter com o menu aberto é sempre engolido, em qualquer estado (nunca envia)", () => {
  for (const inserindo of BOOL) for (const carregando of BOOL) for (const vazio of BOOL) {
    const r = decidirTecla({ aberto: true, inserindo, carregando, vazio }, "Enter", false, false);
    assert.equal(r.engole, true, `inserindo=${inserindo} carregando=${carregando} vazio=${vazio}`);
  }
});

test("Enter: com item escolhe; vazio fecha sem enviar; ocupado não faz nada e não envia", () => {
  assert.deepEqual(decidirTecla({ aberto: true, inserindo: false, carregando: false, vazio: false }, "Enter", false, false), { engole: true, acao: "escolher" });
  assert.deepEqual(decidirTecla({ aberto: true, inserindo: false, carregando: false, vazio: true }, "Enter", false, false), { engole: true, acao: "fechar" });
  assert.deepEqual(decidirTecla({ aberto: true, inserindo: false, carregando: true, vazio: true }, "Enter", false, false), { engole: true, acao: "nada" });
  assert.deepEqual(decidirTecla({ aberto: true, inserindo: true, carregando: false, vazio: false }, "Enter", false, false), { engole: true, acao: "nada" });
});

test("Shift+Enter fecha e deixa passar (só fora da troca do texto)", () => {
  assert.deepEqual(decidirTecla({ aberto: true, inserindo: false, carregando: false, vazio: false }, "Enter", true, false), { engole: false, acao: "fechar" });
  assert.equal(decidirTecla({ aberto: true, inserindo: true, carregando: false, vazio: false }, "Enter", true, false).engole, true);
});

test("menu fechado: nenhuma tecla é tocada, nem o Enter", () => {
  for (const tecla of ["Enter", "Tab", "Escape", "ArrowDown", "ArrowUp", "a"]) {
    assert.deepEqual(decidirTecla({ aberto: false, inserindo: false, carregando: false, vazio: false }, tecla, false, false), { engole: false, acao: "nada" }, tecla);
  }
});

test("setas, Tab e Esc com o menu aberto; composição de IME não é interceptada", () => {
  const e = { aberto: true, inserindo: false, carregando: false, vazio: false };
  assert.deepEqual(decidirTecla(e, "ArrowDown", false, false), { engole: true, acao: "descer" });
  assert.deepEqual(decidirTecla(e, "ArrowUp", false, false), { engole: true, acao: "subir" });
  assert.deepEqual(decidirTecla(e, "Tab", false, false), { engole: true, acao: "escolher" });
  assert.deepEqual(decidirTecla(e, "Escape", false, false), { engole: true, acao: "fechar" });
  for (const tecla of ["Enter", "Tab", "Escape", "ArrowDown"]) assert.deepEqual(decidirTecla(e, tecla, false, true), { engole: false, acao: "nada" }, tecla);
});
