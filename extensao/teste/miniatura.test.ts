// Miniaturas por fetch e Blob URL: cache por caminho, no máximo 4 downloads juntos, limite de 120 e revoke.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITE_CACHE, MAX_SIMULTANEOS, soltarMiniaturas, tamanhoDoCache, urlDaMiniatura } from "../src/miniatura.ts";

const g = globalThis as unknown as Record<string, unknown>;
const urlOriginal = URL.createObjectURL;
const revogarOriginal = URL.revokeObjectURL;

function preparar(resposta: (url: string) => { ok: boolean; tipo: string } | "erro", espera = 0) {
  const pedidos: string[] = [];
  let juntos = 0;
  let maxJuntos = 0;
  const criados: string[] = [];
  const revogados: string[] = [];
  g.fetch = async (url: string) => {
    pedidos.push(url);
    juntos++;
    maxJuntos = Math.max(maxJuntos, juntos);
    await new Promise((r) => setTimeout(r, espera));
    juntos--;
    const r = resposta(url);
    if (r === "erro") throw new Error("rede");
    return { ok: r.ok, headers: { get: () => r.tipo }, blob: async () => new Blob(["x"]) };
  };
  URL.createObjectURL = () => {
    const u = `blob:teste/${criados.length}`;
    criados.push(u);
    return u;
  };
  URL.revokeObjectURL = (u: string) => void revogados.push(u);
  return { pedidos, criados, revogados, maxJuntos: () => maxJuntos };
}

test("miniatura: baixa uma vez por caminho, mesmo com URL assinada nova", async () => {
  soltarMiniaturas();
  const f = preparar(() => ({ ok: true, tipo: "image/jpeg" }));
  const a = await urlDaMiniatura("produto-fotos/a.jpg", "https://s/a?token=1");
  const b = await urlDaMiniatura("produto-fotos/a.jpg", "https://s/a?token=2");
  assert.equal(a, b);
  assert.ok(a?.startsWith("blob:"));
  assert.equal(f.pedidos.length, 1);
});

test("miniatura: resposta ruim ou tipo que não é imagem resolve null e tenta de novo depois", async () => {
  soltarMiniaturas();
  let ok = false;
  const f = preparar(() => (ok ? { ok: true, tipo: "image/png" } : { ok: false, tipo: "text/plain" }));
  assert.equal(await urlDaMiniatura("produto-fotos/b.jpg", "https://s/b"), null);
  assert.equal(tamanhoDoCache(), 0);
  ok = true;
  assert.ok(await urlDaMiniatura("produto-fotos/b.jpg", "https://s/b2"));
  assert.equal(f.pedidos.length, 2);
  preparar(() => ({ ok: true, tipo: "text/html" }));
  assert.equal(await urlDaMiniatura("produto-fotos/c.jpg", "https://s/c"), null);
  preparar(() => "erro");
  assert.equal(await urlDaMiniatura("produto-fotos/d.jpg", "https://s/d"), null);
});

test("miniatura: no máximo 4 downloads ao mesmo tempo", async () => {
  soltarMiniaturas();
  const f = preparar(() => ({ ok: true, tipo: "image/jpeg" }), 10);
  await Promise.all(Array.from({ length: 20 }, (_, i) => urlDaMiniatura(`produto-fotos/${i}.jpg`, `https://s/${i}`)));
  assert.equal(f.pedidos.length, 20);
  assert.ok(f.maxJuntos() <= MAX_SIMULTANEOS, `passou de ${MAX_SIMULTANEOS}: ${f.maxJuntos()}`);
});

test("miniatura: passou de 120, revoga e tira a mais antiga; soltar revoga tudo", async () => {
  soltarMiniaturas();
  const f = preparar(() => ({ ok: true, tipo: "image/jpeg" }));
  for (let i = 0; i < LIMITE_CACHE + 5; i++) await urlDaMiniatura(`produto-fotos/${i}.jpg`, `https://s/${i}`);
  assert.equal(tamanhoDoCache(), LIMITE_CACHE);
  assert.equal(f.revogados.length, 5);
  assert.deepEqual(f.revogados, f.criados.slice(0, 5));
  soltarMiniaturas();
  assert.equal(tamanhoDoCache(), 0);
  assert.equal(f.revogados.length, LIMITE_CACHE + 5);
  URL.createObjectURL = urlOriginal;
  URL.revokeObjectURL = revogarOriginal;
});
