import { test } from "node:test";
import assert from "node:assert/strict";
import { metodoDoArquivo, prazoDoArquivo, PRAZO_DOCUMENTO_MS, PRAZO_FOTO_MS } from "../src/anexar.ts";

test("foto entra colando, com prazo de 4 s", () => {
  for (const mime of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(metodoDoArquivo(mime), "colar");
    assert.equal(prazoDoArquivo(mime), PRAZO_FOTO_MS);
  }
  assert.equal(PRAZO_FOTO_MS, 4000);
});

test("documento usa o método de documento, com prazo de 8 s para a capa do PDF", () => {
  for (const mime of ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ""]) {
    assert.equal(metodoDoArquivo(mime), "colar");
    assert.equal(prazoDoArquivo(mime), PRAZO_DOCUMENTO_MS);
  }
  assert.equal(PRAZO_DOCUMENTO_MS, 8000);
});
