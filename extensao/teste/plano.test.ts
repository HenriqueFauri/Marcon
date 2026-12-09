import assert from "node:assert/strict";
import { test } from "node:test";
import { SEM_BLOQUEIOS, bloqueadosDaConta, esquecerBloqueados, itensGuardados, lerBloqueadosBrutos } from "../src/plano-db.ts";

const bruto = {
  plano: "gratis",
  limites: { mensagens: 5, audios: 2, arquivos: 3, fluxos: 1 },
  guardados: { mensagens: ["m6"], audios: ["a3"], arquivos: ["f4"], fluxos: ["x2"] },
};

test("lerBloqueadosBrutos separa os grupos e marca o grátis", () => {
  const b = lerBloqueadosBrutos(bruto);
  assert.equal(b.gratis, true);
  assert.deepEqual(b.mensagens, ["m6"]);
  assert.deepEqual(b.fluxos, ["x2"]);
  assert.deepEqual([...itensGuardados(b)].sort(), ["a3", "f4", "m6"]);
});

test("lerBloqueadosBrutos aceita lixo e plano pago", () => {
  assert.deepEqual(lerBloqueadosBrutos(null), SEM_BLOQUEIOS);
  const b = lerBloqueadosBrutos({ plano: "pago", guardados: { mensagens: "x", audios: [1, "a"] } });
  assert.equal(b.gratis, false);
  assert.deepEqual(b.mensagens, []);
  assert.deepEqual(b.audios, ["a"]);
});

function bancoFalso(retorno: { data: unknown; error: unknown }) {
  let chamadas = 0;
  return {
    db: { rpc: async () => (chamadas++, retorno) } as never,
    chamadas: () => chamadas,
  };
}

test("bloqueadosDaConta guarda no cache e não guarda erro", async () => {
  esquecerBloqueados();
  const erro = bancoFalso({ data: null, error: { message: "x" } });
  assert.deepEqual(await bloqueadosDaConta(erro.db), SEM_BLOQUEIOS);
  assert.deepEqual(await bloqueadosDaConta(erro.db), SEM_BLOQUEIOS);
  assert.equal(erro.chamadas(), 2);
  const ok = bancoFalso({ data: bruto, error: null });
  assert.equal((await bloqueadosDaConta(ok.db)).gratis, true);
  await bloqueadosDaConta(ok.db);
  assert.equal(ok.chamadas(), 1);
  esquecerBloqueados();
});
