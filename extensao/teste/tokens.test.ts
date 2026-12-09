import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { montarCss } from "../css.mjs";
import { FUNDO } from "../src/painel-embutido.ts";

const aqui = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = readFileSync(join(aqui, "..", "src", "design", "tokens.css"), "utf8").replace(/\r\n/g, "\n");
const painel = readFileSync(join(aqui, "src", "painel.css"), "utf8").replace(/\r\n/g, "\n");

function bloco(inicio: string): string {
  const i = tokens.indexOf(inicio);
  assert.ok(i >= 0, `falta o bloco ${inicio}`);
  return tokens.slice(i, tokens.indexOf("\n}", i));
}
const nomes = (b: string) => [...b.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]);
const valor = (b: string, nome: string) => b.match(new RegExp(String.raw`^\s*${nome}\s*:\s*([^;]+);`, "m"))?.[1].trim();

test("tokens.css tem os 44 nomes no claro e os mesmos no escuro", () => {
  const claro = nomes(bloco(":root {"));
  const escuro = nomes(bloco(':root[data-theme="dark"]'));
  assert.equal(claro.length, 44);
  assert.deepEqual([...escuro].sort(), [...claro].sort());
  for (const n of ["--focus-ring", "--brand-gradient", "--brand-gradient-hover"]) assert.ok(claro.includes(n), n);
});

test("painel.css não define cor de tema nem repete gradiente e anel", () => {
  assert.doesNotMatch(painel, /^\s*--(canvas|surface|brand|ink|fill|line)[\w-]*\s*:/m);
  for (const fixo of ["#e5794a", "#b85028", "#ec8a5c", "#c45a2d", "rgba(212, 95, 48, 0.15)"]) {
    assert.ok(!painel.includes(fixo), `painel.css repete ${fixo}`);
  }
});

test("montarCss começa pelos tokens e traz o painel.css inteiro", () => {
  const css = montarCss(aqui).replace(/\r\n/g, "\n");
  assert.ok(css.startsWith(tokens));
  assert.ok(css.includes(painel));
});

test("FUNDO do painel embutido é o --canvas dos dois temas", () => {
  assert.equal(FUNDO.light, valor(bloco(":root {"), "--canvas"));
  assert.equal(FUNDO.dark, valor(bloco(':root[data-theme="dark"]'), "--canvas"));
});
