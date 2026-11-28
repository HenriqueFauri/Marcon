// Área WhatsApp (migration 0077) contra o STAGING, pela API de verdade, do jeito que o app e a
// extensão chamam: favorito, vídeo MP4 e documento Word no bucket, limite por tipo, duplicar arquivo
// (cópia no Storage), uso_whatsapp e a conta B sem acesso a nada de A.
// Uso (na pasta extensao): node teste/area-staging.ts <caminho do .env.staging>
// Conta A = conta de teste do seed. Conta B = criada aqui pela chave de serviço do Staging e apagada no
// fim. Apaga o que criou. Não imprime e-mail, senha nem chave. Recusa rodar fora do Staging.
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BUCKET_MIDIAS, FORMATOS, LIMITE_ARQUIVO, caminhoDaMidia, nomeParaEnvio } from "../src/midias.ts";
import { lerUsoWhatsapp } from "../../src/lib/itens-whatsapp.ts";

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

const emailB = `teste.area.${Date.now()}@usemarcon.com`;
const senhaB = `Ts!${randomBytes(10).toString("hex")}`;
const { data: criadaB, error: erroB } = await admin.auth.admin.createUser({ email: emailB, password: senhaB, email_confirm: true });
if (erroB || !criadaB.user) throw new Error("Não deu para criar a conta B.");

const marca = `t${Date.now().toString(36)}`;
const caminhos: string[] = [];
const midiasCriadas: string[] = [];
let resposta = "";
let sequencia = "";
let donoA = "";

// sobe para a pasta do dono e registra, como o app faz (o banco lê tamanho e tipo do Storage)
async function subir(c: SupabaseClient, dono: string, ext: string, bytes: Uint8Array, titulo: string) {
  const path = caminhoDaMidia(dono, randomUUID(), ext);
  const up = await c.storage.from(BUCKET_MIDIAS).upload(path, bytes, { contentType: FORMATOS[ext].mime, upsert: false });
  if (up.error) return { erro: up.error.message, path: "" };
  caminhos.push(path);
  const { data, error } = await c
    .from("midias")
    .insert({ tipo: FORMATOS[ext].tipo, titulo, nome_arquivo: nomeParaEnvio(titulo, ext), path, mime: FORMATOS[ext].mime, tamanho: 1 })
    .select("id, tamanho, mime")
    .single();
  if (error) return { erro: error.message, path };
  midiasCriadas.push(data.id as string);
  return { id: data.id as string, tamanho: Number(data.tamanho), mime: data.mime as string, path };
}

try {
  await caso("login das duas contas", async () => {
    assert.equal((await A.auth.signInWithPassword({ email: env.STAGING_TESTE_EMAIL, password: env.STAGING_TESTE_SENHA })).error, null);
    assert.equal((await B.auth.signInWithPassword({ email: emailB, password: senhaB })).error, null);
    donoA = (await A.auth.getUser()).data.user!.id;
  });

  await caso("A marca e desmarca favorito em mensagem e sequência", async () => {
    const r = await A.from("respostas_prontas").insert({ titulo: `Fav ${marca}`, texto: "Oi" }).select("id").single();
    assert.equal(r.error, null);
    resposta = r.data!.id as string;
    const s = await A.from("sequencias").insert({ titulo: `Fav ${marca}` }).select("id").single();
    assert.equal(s.error, null);
    sequencia = s.data!.id as string;
    assert.equal((await A.from("respostas_prontas").update({ favorito: true }).eq("id", resposta)).error, null);
    assert.equal((await A.from("sequencias").update({ favorito: true }).eq("id", sequencia)).error, null);
    const { data } = await A.from("respostas_prontas").select("favorito").eq("id", resposta).single();
    assert.equal(data!.favorito, true);
  });

  let video = "";
  await caso("A sobe vídeo MP4 de 11 MB (passa: vídeo vai até 16 MB)", async () => {
    const r = await subir(A, donoA, "mp4", new Uint8Array(LIMITE_ARQUIVO + 1024 * 1024).fill(7), `Vídeo ${marca}`);
    assert.ok(r.id, r.erro);
    assert.equal(r.tamanho, LIMITE_ARQUIVO + 1024 * 1024);
    assert.equal(r.mime, "video/mp4");
    video = r.id!;
  });

  await caso("foto de 11 MB é recusada (foto vai até 10 MB)", async () => {
    const r = await subir(A, donoA, "jpg", new Uint8Array(LIMITE_ARQUIVO + 1024 * 1024).fill(1), `Foto grande ${marca}`);
    assert.ok(!r.id, "foto grande foi aceita");
    assert.match(r.erro ?? "", /10 MB/);
  });

  await caso("A sobe documento Word e TXT", async () => {
    const docx = await subir(A, donoA, "docx", new TextEncoder().encode("PK fake docx"), `Contrato ${marca}`);
    assert.ok(docx.id, docx.erro);
    const txt = await subir(A, donoA, "txt", new TextEncoder().encode("Tabela\n"), `Tabela ${marca}`);
    assert.ok(txt.id, txt.erro);
  });

  await caso("HTML não entra no bucket", async () => {
    const up = await A.storage.from(BUCKET_MIDIAS).upload(`${donoA}/${randomUUID()}.txt`, new TextEncoder().encode("<script>x</script>"), { contentType: "text/html" });
    assert.ok(up.error, "o bucket aceitou HTML");
  });

  await caso("A duplica o vídeo: cópia no Storage e registro novo", async () => {
    const { data: original } = await A.from("midias").select("path").eq("id", video).single();
    const novo = caminhoDaMidia(donoA, randomUUID(), "mp4");
    const copia = await A.storage.from(BUCKET_MIDIAS).copy(original!.path as string, novo);
    assert.equal(copia.error, null);
    caminhos.push(novo);
    const { data, error } = await A.from("midias")
      .insert({ tipo: "video", titulo: `Vídeo ${marca} (cópia)`, nome_arquivo: "v.mp4", path: novo, mime: "video/mp4", tamanho: 1 })
      .select("id, tamanho")
      .single();
    assert.equal(error, null);
    midiasCriadas.push(data!.id as string);
    assert.equal(Number(data!.tamanho), LIMITE_ARQUIVO + 1024 * 1024);
  });

  await caso("uso_whatsapp de A conta vídeos, documentos e espaço", async () => {
    const { data, error } = await A.rpc("uso_whatsapp");
    assert.equal(error, null);
    const u = lerUsoWhatsapp(data);
    assert.ok(u.videos >= 2 && u.documentos >= 2 && u.mensagens >= 1 && u.sequencias >= 1);
    assert.ok(u.bytes >= 2 * (LIMITE_ARQUIVO + 1024 * 1024));
  });

  await caso("B não vê, não favorita e não copia nada de A", async () => {
    assert.equal((await B.from("midias").select("id").eq("id", video)).data?.length, 0);
    assert.equal((await B.from("midias").update({ favorito: true }).eq("id", video).select("id")).data?.length, 0);
    assert.equal((await B.from("respostas_prontas").update({ favorito: false }).eq("id", resposta).select("id")).data?.length, 0);
    assert.equal((await B.from("sequencias").update({ favorito: false }).eq("id", sequencia).select("id")).data?.length, 0);
    const { data: original } = await admin.from("midias").select("path").eq("id", video).single();
    const roubo = await B.storage.from(BUCKET_MIDIAS).copy(original!.path as string, `${criadaB.user.id}/${randomUUID()}.mp4`);
    assert.ok(roubo.error, "B copiou o vídeo de A");
    const u = lerUsoWhatsapp((await B.rpc("uso_whatsapp")).data);
    assert.equal(u.videos + u.mensagens + u.sequencias, 0);
    const { data: fav } = await A.from("respostas_prontas").select("favorito").eq("id", resposta).single();
    assert.equal(fav!.favorito, true);
  });

  await caso("sem login nada passa", async () => {
    assert.ok((await anon.rpc("uso_whatsapp")).error);
    assert.equal((await anon.from("midias").update({ favorito: true }).eq("id", video).select("id")).data?.length ?? 0, 0);
  });
} finally {
  for (const id of midiasCriadas) await admin.from("midias").delete().eq("id", id);
  if (caminhos.length) await admin.storage.from(BUCKET_MIDIAS).remove(caminhos);
  if (resposta) await admin.from("respostas_prontas").delete().eq("id", resposta);
  if (sequencia) await admin.from("sequencias").delete().eq("id", sequencia);
  await admin.auth.admin.deleteUser(criadaB.user.id);
  await A.auth.signOut({ scope: "local" });
}

console.log(falhas === 0 ? "\nTudo certo." : `\n${falhas} caso(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
