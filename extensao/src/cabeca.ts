// Cabeçalho das abas do painel. Fica fora de ui.ts porque lê o ambiente (config.ts, trocado no build) e
// ui.ts é importado também por acoes.ts, que os testes carregam sem o build.
import { AMBIENTE } from "./config.ts";
import { h } from "./ui.ts";

// Selo "Staging" ao lado do título: aparece em toda aba no Staging e em nenhuma na produção
export function seloAmbiente() {
  return AMBIENTE === "staging" ? h("span", { class: "selo", title: "Versão de teste, ligada ao Staging" }, "Staging") : null;
}

// Título de 24px, selo de ambiente no mesmo eixo e uma ação opcional à direita
export function cabecaSecao(titulo: string, acao?: Node | null) {
  return h("div", { class: "cabeca-secao" }, h("div", { class: "cabeca-secao-titulo" }, h("h1", { class: "titulo-editor" }, titulo), seloAmbiente()), acao ?? null);
}
