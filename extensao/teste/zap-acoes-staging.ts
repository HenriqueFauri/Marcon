// Server actions da área WhatsApp (src/app/(app)/zap/actions.ts) e redirecionamentos das telas
// antigas de Configurações, contra o STAGING, com o código de verdade: o esbuild junta os arquivos do
// app trocando só next/cache (sem efeito), next/navigation (redirect vira erro com o destino) e o
// cliente Supabase do servidor (o cliente logado deste teste). RLS, gatilhos e Storage são os do Staging.
// Uso (na pasta extensao): node teste/zap-acoes-staging.ts <caminho do .env.staging>
// Conta A = conta de teste do seed. Conta B = criada aqui e apagada no fim. Apaga o que criou.
// Não imprime e-mail, senha nem chave. Recusa rodar fora do Staging.
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { build, type Plugin } from "esbuild";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const REF_STAGING = "odgvhqwqyxtnaxgqiynb";
const arquivo = process.argv[2];
if (!arquivo) throw new Error("Passe o caminho do .env.staging.");
const env: Record<string, string> = {};
for (const l of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
  const m = l.match(/^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY|STAGING_TESTE_EMAIL|STAGING_TESTE_SENHA)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
if (env.NEXT_PUBLIC_SUPABASE_URL !== `https://${REF_STAGING}.supabase.co`) throw new Error("Não é o Staging. Parei.");

// ---- junta o código do app com as trocas de teste
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..", "..");
const trocas: Plugin = {
  name: "trocas-de-teste",
  setup(b) {
    const falsos: Record<string, string> = {
      "next/cache": "export function revalidatePath() {}",
      "next/navigation": "export function redirect(destino) { const e = new Error('REDIRECT'); e.destino = destino; throw e; }",
      "@/lib/supabase/server": "export async function createClient() { return globalThis.__marconSupabase; }",
      "server-only": "",
    };
    b.onResolve({ filter: /^(next\/cache|next\/navigation|@\/lib\/supabase\/server|server-only)$/ }, (a) => ({ path: a.path, namespace: "falso" }));
    b.onLoad({ filter: /.*/, namespace: "falso" }, (a) => ({ contents: falsos[a.path], loader: "js" }));
  },
};
const saida = join(aqui, "dist", "zap-acoes");
await build({
  entryPoints: {
    acoes: join(raiz, "src", "app", "(app)", "zap", "actions.ts"),
    respostas: join(raiz, "src", "app", "(app)", "configuracoes", "respostas", "page.tsx"),
    midias: join(raiz, "src", "app", "(app)", "configuracoes", "midias", "page.tsx"),
    sequencias: join(raiz, "src", "app", "(app)", "configuracoes", "sequencias", "page.tsx"),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  outdir: saida,
  outExtension: { ".js": ".mjs" },
  tsconfig: join(raiz, "tsconfig.json"),
  plugins: [trocas],
  logLevel: "error",
});
const carregar = async (n: string) => import(pathToFileURL(join(saida, `${n}.mjs`)).href);
const acoes = await carregar("acoes");
const paginas = { respostas: await carregar("respostas"), midias: await carregar("midias"), sequencias: await carregar("sequencias") };

// ---- contas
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
const como = (c: SupabaseClient) => ((globalThis as unknown as { __marconSupabase: SupabaseClient }).__marconSupabase = c);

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
async function destino(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    if ((e as { destino?: string }).destino) return (e as { destino: string }).destino;
    throw e;
  }
  throw new Error("não redirecionou");
}
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

const emailB = `teste.zapacoes.${Date.now()}@usemarcon.com`;
const senhaB = `Ts!${randomBytes(10).toString("hex")}`;
const { data: criadaB, error: erroB } = await admin.auth.admin.createUser({ email: emailB, password: senhaB, email_confirm: true });
if (erroB || !criadaB.user) throw new Error("Não deu para criar a conta B.");

const marca = `z${Date.now().toString(36)}`;
const respostas: string[] = [];
const midias: string[] = [];
const caminhos: string[] = [];
const sequencias: string[] = [];
let donoA = "";
let ordemOriginal: string[] = [];

async function subirAudio(c: SupabaseClient, dono: string) {
  const path = `${dono}/${randomUUID()}.m4a`;
  const up = await c.storage.from("midias").upload(path, new Uint8Array(4096).fill(3), { contentType: "audio/mp4" });
  if (up.error) throw new Error(up.error.message);
  caminhos.push(path);
  return path;
}

try {
  await caso("login das duas contas", async () => {
    assert.equal((await A.auth.signInWithPassword({ email: env.STAGING_TESTE_EMAIL, password: env.STAGING_TESTE_SENHA })).error, null);
    assert.equal((await B.auth.signInWithPassword({ email: emailB, password: senhaB })).error, null);
    donoA = (await A.auth.getUser()).data.user!.id;
  });

  await caso("reordenar e depois criar: o item novo entra no fim, nenhum some", async () => {
    como(A);
    const { data } = await A.from("respostas_prontas").select("id").order("ordem").order("created_at");
    ordemOriginal = (data ?? []).map((x) => x.id as string);
    const r1 = await acoes.salvarResposta(fd({ titulo: `Ordem ${marca} 1`, texto: "um", atalho: "" }));
    const r2 = await acoes.salvarResposta(fd({ titulo: `Ordem ${marca} 2`, texto: "dois", atalho: "" }));
    assert.ok(r1.ok && r2.ok);
    respostas.push(r1.id, r2.id);
    const ids = [r2.id, ...ordemOriginal, r1.id];
    assert.ok((await acoes.reordenarRespostas(ids)).ok);
    const r3 = await acoes.salvarResposta(fd({ titulo: `Ordem ${marca} 3`, texto: "três", atalho: "" }));
    assert.ok(r3.ok);
    respostas.push(r3.id);
    const { data: depois } = await A.from("respostas_prontas").select("id").order("ordem").order("created_at");
    const lista = (depois ?? []).map((x) => x.id as string);
    assert.equal(lista.length, ordemOriginal.length + 3);
    assert.equal(lista[0], r2.id);
    assert.equal(lista.at(-1), r3.id);
  });

  await caso("duplicar mensagem: cópia sem atalho; B não duplica a de A", async () => {
    como(A);
    const r = await acoes.salvarResposta(fd({ titulo: `Dup ${marca}`, texto: "Oi {negocio}", atalho: `${marca}d` }));
    assert.ok(r.ok);
    respostas.push(r.id);
    const d = await acoes.duplicarResposta(r.id);
    assert.ok(d.ok, d.error);
    respostas.push(d.id);
    const { data } = await A.from("respostas_prontas").select("titulo, texto, atalho").eq("id", d.id).single();
    assert.deepEqual(data, { titulo: `Dup ${marca} (cópia)`, texto: "Oi {negocio}", atalho: null });
    // duplicar de novo (até a própria cópia) não repete o nome
    const d2 = await acoes.duplicarResposta(d.id);
    assert.ok(d2.ok, d2.error);
    respostas.push(d2.id);
    const { data: n2 } = await A.from("respostas_prontas").select("titulo").eq("id", d2.id).single();
    assert.equal(n2!.titulo, `Dup ${marca} (cópia 2)`);
    como(B);
    assert.equal((await acoes.duplicarResposta(r.id)).ok, false);
  });

  let audio = "";
  let audio2 = "";
  await caso("duplicar arquivo: cópia de verdade no Storage; B não duplica o de A", async () => {
    como(A);
    const reg = await acoes.registrarMidia({ path: await subirAudio(A, donoA), titulo: `Áudio ${marca}`, duracao: 3 });
    assert.ok(reg.ok, reg.error);
    audio = reg.id;
    midias.push(audio);
    const d = await acoes.duplicarMidia(audio);
    assert.ok(d.ok, d.error);
    audio2 = d.id;
    midias.push(audio2);
    const { data: orig } = await A.from("midias").select("path, tamanho").eq("id", audio).single();
    const { data: copia } = await A.from("midias").select("path, tamanho, titulo").eq("id", audio2).single();
    caminhos.push(copia!.path as string);
    assert.notEqual(copia!.path, orig!.path);
    assert.equal(Number(copia!.tamanho), Number(orig!.tamanho));
    assert.equal(copia!.titulo, `Áudio ${marca} (cópia)`);
    assert.equal((await A.storage.from("midias").download(copia!.path as string)).error, null);
    como(B);
    assert.equal((await acoes.duplicarMidia(audio)).ok, false);
  });

  await caso("trocar o item do passo: cada metade sem perder a outra", async () => {
    como(A);
    const s = await acoes.salvarSequencia(fd({ titulo: `Troca ${marca}` }));
    assert.ok(s.ok);
    sequencias.push(s.id);
    // passo antigo com texto escrito e arquivo (como os feitos no painel)
    const { data: passo } = await A.from("sequencia_passos").insert({ sequencia_id: s.id, texto: "Segue o áudio", midia_id: audio }).select("id").single();
    const id = passo!.id as string;
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "midia", id: audio2 }, id, "arquivo")).ok);
    let { data } = await A.from("sequencia_passos").select("texto, resposta_id, midia_id").eq("id", id).single();
    assert.deepEqual(data, { texto: "Segue o áudio", resposta_id: null, midia_id: audio2 });
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "mensagem", id: respostas[0] }, id, "texto")).ok);
    ({ data } = await A.from("sequencia_passos").select("texto, resposta_id, midia_id").eq("id", id).single());
    assert.deepEqual(data, { texto: null, resposta_id: respostas[0], midia_id: audio2 });
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "midia", id: audio }, id, "tudo")).ok);
    ({ data } = await A.from("sequencia_passos").select("texto, resposta_id, midia_id").eq("id", id).single());
    assert.deepEqual(data, { texto: null, resposta_id: null, midia_id: audio });
    assert.equal((await acoes.salvarPassoComItem(s.id, { tipo: "midia", id: audio }, id, "texto")).ok, false);
    como(B);
    assert.equal((await acoes.salvarPassoComItem(s.id, { tipo: "midia", id: audio2 }, id, "arquivo")).ok, false);
  });

  await caso("duplicar sequência: passos na mesma ordem, o vazio fica de fora", async () => {
    como(A);
    const s = await acoes.salvarSequencia(fd({ titulo: `DupSeq ${marca}` }));
    sequencias.push(s.id);
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "mensagem", id: respostas[0] })).ok);
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "midia", id: audio2 })).ok);
    assert.ok((await acoes.salvarPassoComItem(s.id, { tipo: "mensagem", id: respostas[1] })).ok);
    // o terceiro passo fica vazio: a mensagem dele é apagada
    assert.ok((await acoes.apagarResposta(respostas[1])).ok);
    const d = await acoes.duplicarSequencia(s.id);
    assert.ok(d.ok, d.error);
    sequencias.push(d.id);
    const { data } = await A.from("sequencia_passos").select("resposta_id, midia_id, ordem").eq("sequencia_id", d.id).order("ordem");
    assert.deepEqual(data, [
      { resposta_id: respostas[0], midia_id: null, ordem: 0 },
      { resposta_id: null, midia_id: audio2, ordem: 1 },
    ]);
  });

  await caso("descartarEnvio: tira o órfão, deixa o registrado e não mexe no de B", async () => {
    como(A);
    const orfao = await subirAudio(A, donoA);
    assert.ok((await acoes.descartarEnvio(orfao)).ok);
    assert.ok((await A.storage.from("midias").download(orfao)).error, "o órfão continuou no Storage");
    const { data: reg } = await A.from("midias").select("path").eq("id", audio).single();
    assert.ok((await acoes.descartarEnvio(reg!.path as string)).ok);
    assert.equal((await A.storage.from("midias").download(reg!.path as string)).error, null);
    const deB = await subirAudio(B, criadaB.user.id);
    assert.ok((await acoes.descartarEnvio(deB)).ok);
    assert.equal((await admin.storage.from("midias").download(deB)).error, null);
  });

  await caso("redirecionamentos das telas antigas", async () => {
    como(A);
    const sp = (o: Record<string, string>) => ({ searchParams: Promise.resolve(o) });
    assert.equal(await destino(() => paginas.respostas.default(sp({}))), "/zap/mensagens");
    assert.equal(await destino(() => paginas.respostas.default(sp({ nova: "1" }))), "/zap/mensagens?novo=1");
    assert.equal(await destino(() => paginas.respostas.default(sp({ editar: respostas[0] }))), `/zap/mensagens?editar=${respostas[0]}`);
    assert.equal(await destino(() => paginas.sequencias.default(sp({}))), "/zap/sequencias");
    assert.equal(await destino(() => paginas.sequencias.default(sp({ nova: "1" }))), "/zap/sequencias?novo=1");
    assert.equal(await destino(() => paginas.sequencias.default(sp({ editar: sequencias[0] }))), `/zap/sequencias?id=${sequencias[0]}`);
    assert.equal(await destino(() => paginas.midias.default(sp({}))), "/zap");
    assert.equal(await destino(() => paginas.midias.default(sp({ tipo: "pdfs" }))), "/zap/documentos");
    assert.equal(await destino(() => paginas.midias.default(sp({ tipo: "audios" }))), "/zap/audios");
    assert.equal(await destino(() => paginas.midias.default(sp({ editar: audio }))), `/zap/audios?editar=${audio}`);
    // arquivo de outra conta: não acha e vai para a entrada da área
    como(B);
    assert.equal(await destino(() => paginas.midias.default(sp({ editar: audio }))), "/zap");
  });
} finally {
  for (const id of sequencias) await admin.from("sequencias").delete().eq("id", id);
  for (const id of midias) await admin.from("midias").delete().eq("id", id);
  if (caminhos.length) await admin.storage.from("midias").remove(caminhos);
  for (const id of respostas) await admin.from("respostas_prontas").delete().eq("id", id);
  if (ordemOriginal.length) await A.rpc("reordenar_respostas_prontas", { p_ids: ordemOriginal });
  await admin.auth.admin.deleteUser(criadaB.user.id);
  await A.auth.signOut({ scope: "local" });
}

console.log(falhas === 0 ? "\nTudo certo." : `\n${falhas} caso(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
