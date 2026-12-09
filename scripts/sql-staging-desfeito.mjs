// Roda arquivos SQL no banco do Staging dentro de UMA transação e sempre desfaz (rollback) no fim.
// Serve para conferir migration nova e supabase/tests/seguranca.sql antes de aplicar de verdade.
// Uso: node scripts/sql-staging-desfeito.mjs <arquivo-de-ambiente> <a.sql> [b.sql ...]
// Recusa qualquer banco que não seja o do Staging (ref odgvhqwqyxtnaxgqiynb). Nada é gravado.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Client } from "pg";
import { sslDoBanco } from "./db-ssl.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const [envFile, ...arquivos] = process.argv.slice(2);
if (!envFile || arquivos.length === 0) {
  console.error("Uso: node scripts/sql-staging-desfeito.mjs <arquivo-de-ambiente> <a.sql> [b.sql ...]");
  process.exit(1);
}
const env = Object.fromEntries(
  readFileSync(path.resolve(envFile), "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
if (ref !== "odgvhqwqyxtnaxgqiynb") {
  console.error("Só roda no Staging.");
  process.exit(1);
}
const client = new Client({ host: `db.${ref}.supabase.co`, port: 5432, user: "postgres", password: env.SUPABASE_DB_PASSWORD, database: "postgres", ssl: sslDoBanco(root, env) });
await client.connect();
console.log(`Conectado a db.${ref}.supabase.co (tudo será desfeito)`);
client.on("notice", (n) => console.log(`aviso: ${n.message}`));
let codigo = 0;
try {
  await client.query("begin");
  for (const a of arquivos) {
    console.log(`→ ${a}`);
    try {
      await client.query(readFileSync(path.resolve(a), "utf8"));
      console.log("  ok");
    } catch (e) {
      console.log(`  ${e.message}`);
      if (!/^SEGURANCA OK/.test(e.message)) codigo = 1;
      break;
    }
  }
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}
process.exit(codigo);
