// Favoritos pela extensão contra o STAGING, pela API de verdade (as funções que o service worker chama:
// marcarFavorito em src/gestao-db.ts e carregarFavoritos em src/respostas-db.ts). Confere: A marca e
// desmarca; a barra traz mensagem com o texto preenchido e arquivo, sem sequência; B não marca nada de A
// e não vê os favoritos de A; anon nada. Apaga o que criou.
// Uso (na pasta extensao): node teste/favoritos-staging.ts <caminho do .env.staging>
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { marcarFavorito } from "../src/gestao-db.ts";
import { carregarFavoritos } from "../src/respostas-db.ts";
import { BUCKET_MIDIAS, caminhoDaMidia } from "../src/midias.ts";

const REF_STAGING = "odgvhqwqyxtnaxgqiynb";
const arquivo = process.argv[2];
if (!arquivo) throw new Error("Passe o caminho do .env.staging.");
const env: Record<string, string> = {};
for (const l of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
  const m = l.match(/^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY|STAGING_TESTE_EMAIL|STAGING_TESTE_SENHA)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
if (env.NEXT_PUBLIC_SUPABASE_URL !== `https://${REF_STAGING}.supabase.co`) throw new Error("Não é o Staging. Parei.");

function cliente(): SupabaseClient {
  const memoria = new Map<string, string>();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      storage: { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => void memoria.set(k, v), removeItem: (k) => void memoria.delete(k) },
    },
  });
}
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const A = cliente();
const B = cliente();
const anon = cliente();
const BASE = "https://marcon-staging.vercel.app";

let falhas = 0;
async function caso(nome: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`PASSOU  ${nome}`);
  } catch (e) {
    falhas++;
    console.log(`FALHOU  ${nome}: ${(e as Error).message}`);
  }
}

const emailB = `teste.favoritos.${Date.now()}@usemarcon.com`;
const senhaB = `Ts!${randomBytes(10).toString("hex")}`;
const { data: criadaB, error: erroB } = await admin.auth.admin.createUser({ email: emailB, password: senhaB, email_confirm: true });
if (erroB || !criadaB.user) throw new Error("Não deu para criar a conta B.");

const marca = `f${Date.now().toString(36)}`;
let resposta = "";
let sequencia = "";
let midia = "";
let path = "";

try {
  await caso("login das duas contas", async () => {
    assert.equal((await A.auth.signInWithPassword({ email: env.STAGING_TESTE_EMAIL, password: env.STAGING_TESTE_SENHA })).error, null);
    assert.equal((await B.auth.signInWithPassword({ email: emailB, password: senhaB })).error, null);
  });

  await caso("A cria mensagem, sequência e arquivo e marca os três", async () => {
    const dono = (await A.auth.getUser()).data.user!.id;
    resposta = (await A.from("respostas_prontas").insert({ titulo: `Fav ${marca}`, texto: "Oi, aqui é da {negocio}." }).select("id").single()).data!.id as string;
    sequencia = (await A.from("sequencias").insert({ titulo: `Fav ${marca}` }).select("id").single()).data!.id as string;
    path = caminhoDaMidia(dono, randomUUID(), "mp4");
    assert.equal((await A.storage.from(BUCKET_MIDIAS).upload(path, new Uint8Array(2048), { contentType: "video/mp4" })).error, null);
    midia = (await A.from("midias").insert({ tipo: "video", titulo: `Vídeo ${marca}`, nome_arquivo: "v.mp4", path, mime: "video/mp4", tamanho: 1 }).select("id").single()).data!.id as string;
    for (const [qual, id] of [["mensagem", resposta], ["sequencia", sequencia], ["midia", midia]] as const) {
      const r = await marcarFavorito(A, qual, id, true);
      assert.ok(r.ok, !r.ok ? r.erro : "");
    }
    assert.equal((await marcarFavorito(A, "toString", resposta, true)).ok, false);
    assert.equal((await marcarFavorito(A, "mensagem", "nao-e-uuid", true)).ok, false);
  });

  await caso("a barra traz a mensagem preenchida e o vídeo, sem a sequência", async () => {
    const r = await carregarFavoritos(A, BASE);
    assert.ok(r.ok, !r.ok ? r.erro : "");
    if (!r.ok) return;
    const msg = r.dados.find((f) => f.id === resposta);
    assert.ok(msg && msg.tipo === "mensagem" && !msg.texto?.includes("{negocio}"), "mensagem sem texto preenchido");
    assert.ok(r.dados.some((f) => f.id === midia && f.tipo === "video"), "vídeo fora da barra");
    assert.ok(!r.dados.some((f) => f.id === sequencia), "sequência na barra");
  });

  await caso("B não marca nem vê os favoritos de A", async () => {
    assert.equal((await marcarFavorito(B, "mensagem", resposta, false)).ok, false);
    assert.equal((await marcarFavorito(B, "midia", midia, false)).ok, false);
    const r = await carregarFavoritos(B, BASE);
    assert.ok(r.ok && !r.dados.some((f) => f.id === resposta || f.id === midia));
    const { data } = await admin.from("respostas_prontas").select("favorito").eq("id", resposta).single();
    assert.equal(data!.favorito, true);
  });

  await caso("A desmarca e sai da barra", async () => {
    assert.ok((await marcarFavorito(A, "mensagem", resposta, false)).ok);
    const r = await carregarFavoritos(A, BASE);
    assert.ok(r.ok && !r.dados.some((f) => f.id === resposta));
  });

  await caso("sem login nada passa", async () => {
    assert.equal((await marcarFavorito(anon, "mensagem", resposta, true)).ok, false);
    assert.equal((await carregarFavoritos(anon, BASE)).ok, false);
  });
} finally {
  if (midia) await admin.from("midias").delete().eq("id", midia);
  if (path) await admin.storage.from(BUCKET_MIDIAS).remove([path]);
  if (resposta) await admin.from("respostas_prontas").delete().eq("id", resposta);
  if (sequencia) await admin.from("sequencias").delete().eq("id", sequencia);
  await admin.auth.admin.deleteUser(criadaB.user.id);
  await A.auth.signOut({ scope: "local" });
}

console.log(falhas === 0 ? "\nTudo certo." : `\n${falhas} caso(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
