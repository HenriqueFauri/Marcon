// Junta as cores do UseMarcon (../src/design/tokens.css) com o CSS do painel. Um painel.css só sai do build.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function montarCss(aqui) {
  const tokens = join(aqui, "..", "src", "design", "tokens.css");
  if (!existsSync(tokens)) {
    console.error("Falta src/design/tokens.css.");
    process.exit(1);
  }
  return readFileSync(tokens, "utf8") + "\n" + readFileSync(join(aqui, "src", "painel.css"), "utf8");
}
