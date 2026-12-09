import { test } from "node:test";
import assert from "node:assert/strict";
import { PADRAO, normalizarAjustes } from "../src/ajustes.ts";

test("ajustes: padrão pergunta antes do áudio e mostra a barra", () => {
  assert.deepEqual(normalizarAjustes(undefined), PADRAO);
  assert.deepEqual(PADRAO, { perguntarAudio: true, barra: true, barraFluxos: true });
});

test("ajustes: só aceita sim ou não; o resto volta ao padrão", () => {
  assert.deepEqual(normalizarAjustes({ perguntarAudio: false, barra: false, barraFluxos: false }), { perguntarAudio: false, barra: false, barraFluxos: false });
  // valor velho de Sequências no storage é ignorado, sem erro
  assert.deepEqual(normalizarAjustes({ perguntarAudio: false, barraSequencias: false }), { ...PADRAO, perguntarAudio: false });
  assert.deepEqual(normalizarAjustes({ perguntarAudio: "false", barra: 0 }), PADRAO);
  assert.deepEqual(normalizarAjustes("lixo"), PADRAO);
});
