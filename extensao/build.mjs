// Build da extensão. Uso:
//   node build.mjs --amb staging  [--env ../.env.staging]   -> dist/staging
//   node build.mjs --amb producao [--env ../.env.local]     -> dist/producao
//   node build.mjs --simulacao                              -> teste/dist (página de simulação)
// Do arquivo de ambiente só saem NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (dado
// público, o mesmo que o site entrega ao navegador). Nada é impresso. O ref do projeto é conferido
// para nunca misturar Staging e produção.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { montarCss } from "./css.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (nome) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};

if (args.includes("--simulacao")) {
  const saida = join(aqui, "teste", "dist");
  rmSync(saida, { recursive: true, force: true });
  await build({
    entryPoints: {
      simulacao: join(aqui, "teste", "simulacao.ts"),
      "chrome-falso": join(aqui, "teste", "chrome-falso.ts"),
      painel: join(aqui, "src", "painel.ts"),
      barra: join(aqui, "src", "barra.ts"),
    },
    bundle: true,
    format: "iife",
    target: "chrome120",
    outdir: saida,
    // a prévia do painel nunca fala com servidor: valores vazios
    define: { __AMBIENTE__: '"staging"', __SUPABASE_URL__: '""', __SUPABASE_ANON__: '""', __BASE_LOJA__: '"https://marcon-staging.vercel.app"' },
  });
  // fluxos automáticos: WhatsApp falso, a ponte (pagina.ts) e o motor da aba de verdade
  await build({ entryPoints: { "fluxos-sim": join(aqui, "teste", "fluxos-sim.ts") }, bundle: true, format: "esm", target: "chrome120", outdir: saida, define: { __AMBIENTE__: '"staging"', __SUPABASE_URL__: '""', __SUPABASE_ANON__: '""', __BASE_LOJA__: '"https://marcon-staging.vercel.app"' } });
  cpSync(join(aqui, "teste", "fluxos.html"), join(saida, "fluxos.html"));
  cpSync(join(aqui, "teste", "simulacao.html"), join(saida, "index.html"));
  writeFileSync(join(saida, "painel.css"), montarCss(aqui));
  cpSync(join(aqui, "icones"), join(saida, "icones"), { recursive: true });
  copiarFontes(saida);
  writeFileSync(
    join(saida, "barra.html"),
    readFileSync(join(aqui, "src", "barra.html"), "utf8").replace('<script src="barra.js">', '<script src="chrome-falso.js"></script>\n    <script src="barra.js">'),
  );
  writeFileSync(
    join(saida, "painel.html"),
    readFileSync(join(aqui, "src", "painel.html"), "utf8").replace('<script src="painel.js">', '<script src="chrome-falso.js"></script>\n    <script src="painel.js">'),
  );
  console.log(`Simulação pronta em ${saida}`);
  process.exit(0);
}

// Fonte do app (Geist, licença OFL), do pacote oficial "geist" (dependência desta pasta), com a licença junto
function copiarFontes(destino) {
  const pacote = join(aqui, "node_modules", "geist");
  const fonte = join(pacote, "dist", "fonts", "geist-sans", "Geist-Variable.woff2");
  if (!existsSync(fonte)) {
    console.error("Falta a fonte Geist. Rode npm install na pasta extensao.");
    process.exit(1);
  }
  mkdirSync(join(destino, "fontes"), { recursive: true });
  cpSync(fonte, join(destino, "fontes", "Geist-Variable.woff2"));
  cpSync(join(pacote, "LICENSE.txt"), join(destino, "fontes", "Geist-OFL.txt"));
}

const AMBIENTES = {
  staging: { ref: "odgvhqwqyxtnaxgqiynb", env: "../.env.staging", base: "https://marcon-staging.vercel.app", nome: "Marcon (Staging)" },
  producao: { ref: "ouvxsfebfegqcvwmdume", env: "../.env.local", base: "https://www.usemarcon.com", nome: "Marcon" },
};

const amb = arg("amb");
const cfg = AMBIENTES[amb];
if (!cfg) {
  console.error("Use --amb staging ou --amb producao.");
  process.exit(1);
}

const arquivoEnv = resolve(aqui, arg("env") ?? cfg.env);
if (!existsSync(arquivoEnv)) {
  console.error(`Arquivo de ambiente não encontrado: ${arquivoEnv}. Passe --env <caminho>.`);
  process.exit(1);
}
const valores = {};
for (const linha of readFileSync(arquivoEnv, "utf8").split(/\r?\n/)) {
  const m = linha.match(/^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY)=(.*)$/);
  if (m) valores[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const url = valores.NEXT_PUBLIC_SUPABASE_URL;
const anon = valores.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anon) {
  console.error("O arquivo de ambiente não tem NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  process.exit(1);
}
if (url.replace(/\/+$/, "") !== `https://${cfg.ref}.supabase.co`) {
  console.error(`O arquivo de ambiente não é do ${amb} (ref esperado ${cfg.ref}). Nada foi gerado.`);
  process.exit(1);
}
// A chave anon é um JWT com role "anon" (ou sb_publishable_). Chave de serviço nunca entra.
if (anon.startsWith("sb_secret_")) throw new Error("Chave secreta recusada.");
if (anon.split(".").length === 3) {
  const corpo = JSON.parse(Buffer.from(anon.split(".")[1], "base64url").toString("utf8"));
  if (corpo.role !== "anon") throw new Error("A chave do arquivo não é a anon. Nada foi gerado.");
}

const { key } = JSON.parse(readFileSync(join(aqui, "chave.json"), "utf8"));
const { version } = JSON.parse(readFileSync(join(aqui, "package.json"), "utf8"));
const saida = join(aqui, "dist", amb);
rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });

const define = {
  __AMBIENTE__: JSON.stringify(amb),
  __SUPABASE_URL__: JSON.stringify(url.replace(/\/+$/, "")),
  __SUPABASE_ANON__: JSON.stringify(anon),
  __BASE_LOJA__: JSON.stringify(cfg.base),
};

await build({
  entryPoints: { sw: join(aqui, "src", "sw.ts") },
  bundle: true,
  format: "esm",
  target: "chrome120",
  minify: true,
  legalComments: "none",
  outdir: saida,
  define,
});
await build({
  entryPoints: {
    painel: join(aqui, "src", "painel.ts"),
    barra: join(aqui, "src", "barra.ts"),
    conteudo: join(aqui, "src", "conteudo.ts"),
    "conteudo-fb": join(aqui, "src", "conteudo-fb.ts"),
    retorno: join(aqui, "src", "retorno.ts"),
    pagina: join(aqui, "src", "pagina.ts"),
    "config-wa": join(aqui, "src", "config-wa.ts"),
  },
  bundle: true,
  format: "iife",
  target: "chrome120",
  minify: true,
  legalComments: "none",
  outdir: saida,
  define,
});
for (const f of ["painel.html", "barra.html", "retorno.html"]) cpSync(join(aqui, "src", f), join(saida, f));
writeFileSync(join(saida, "painel.css"), montarCss(aqui));
cpSync(join(aqui, "icones"), join(saida, "icones"), { recursive: true });
copiarFontes(saida);
// WA-JS (Apache 2.0): funções internas do WhatsApp Web, usadas para o áudio de voz e os fluxos (pagina.ts)
const waJs = join(aqui, "node_modules", "@wppconnect", "wa-js");
cpSync(join(waJs, "dist", "wppconnect-wa.js"), join(saida, "wa.js"));
cpSync(join(waJs, "LICENSE"), join(saida, "wa-js-LICENSE.txt"));

const icones = { 16: "icones/icone-16.png", 32: "icones/icone-32.png", 48: "icones/icone-48.png", 128: "icones/icone-128.png" };
const manifesto = {
  manifest_version: 3,
  name: cfg.nome,
  version,
  description: "Coloca produtos, mensagens e arquivos do Marcon na conversa do WhatsApp Web e do Facebook. Fluxos automáticos só no WhatsApp.",
  key, // ID fixo: o mesmo em todo computador, para a URL de retorno do login não mudar
  icons: icones,
  action: { default_title: cfg.nome, default_icon: icones },
  background: { service_worker: "sw.js", type: "module" },
  // storage: sessão própria. identity: login com Google. Sem painel lateral do navegador: o painel é embutido.
  permissions: ["storage", "identity"],
  // Só o WhatsApp Web e o Facebook (Marketplace e Mensagens): achar a aba da conversa. Nenhum outro site.
  host_permissions: ["https://web.whatsapp.com/*", "https://www.facebook.com/*"],
  content_scripts: [
    { matches: ["https://web.whatsapp.com/*"], js: ["conteudo.js"], run_at: "document_idle" },
    // Facebook: só o script isolado que insere e anexa. Sem WA-JS, sem mundo da página e sem fluxos.
    { matches: ["https://www.facebook.com/*"], js: ["conteudo-fb.js"], run_at: "document_idle" },
    // mundo da página: config da WA-JS (sem telemetria), a WA-JS e a ponte do áudio de voz
    { matches: ["https://web.whatsapp.com/*"], js: ["config-wa.js", "wa.js", "pagina.js"], run_at: "document_start", world: "MAIN" },
  ],
  web_accessible_resources: [
    // painel embutido: o único painel, no WhatsApp Web e no Facebook
    // (só a página: o que ela carrega vem da própria extensão e não precisa ficar exposto)
    { resources: ["painel.html"], matches: ["https://web.whatsapp.com/*", "https://www.facebook.com/*"] },
    // barra de favoritos acima da caixa de mensagem (a página carrega o resto da própria extensão)
    { resources: ["barra.html"], matches: ["https://web.whatsapp.com/*"] },
    // volta do login com Google pela aba (plano B)
    { resources: ["retorno.html"], matches: [`${define.__SUPABASE_URL__.slice(1, -1)}/*`, "https://accounts.google.com/*"] },
  ],
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'" },
};
writeFileSync(join(saida, "manifest.json"), JSON.stringify(manifesto, null, 2));
console.log(`Extensão ${amb} pronta em ${saida}`);
