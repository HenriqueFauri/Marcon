// Fluxos automáticos contra o STAGING, pela API de verdade (a mesma RLS e os gatilhos da 0079).
// Uso (na pasta extensao): node teste/fluxos-staging.ts <caminho do .env.staging>
// Conta A = conta de teste do seed. Conta B = criada aqui pela chave de serviço e apagada no fim.
// Confere: A cria e liga um fluxo; o MOTOR de verdade (motor.ts) roda contra o banco do Staging com um
// WhatsApp falso: a mensagem com a palavra começa o fluxo, os envios são registrados antes e saem na
// ordem com a espera, a variável é preenchida, a execução fica concluída no histórico; a mesma
// conversa não recomeça; uma execução ativa por conversa; execução pausada não registra envio;
// B não lê, não liga, não começa nem registra nada no que é de A; anon nada. Apaga o que criou.
// Não imprime e-mail, senha nem chave. Recusa rodar fora do Staging.
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { atualizarExecucao, conteudoDoNo, fluxosAtivos, gravarInterruptor, historicoFluxos, iniciarExecucao, ligarFluxo, reservarEnvio } from "../src/fluxos-db.ts";
import { dadosDasVariaveis } from "../src/respostas-db.ts";
import { Motor, type Conteudo, type EstadoGuardado } from "../src/motor.ts";
import { lerGrafo, validarGrafo, type Grafo } from "../../src/lib/fluxos.ts";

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
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

const emailB = `teste.fluxos.${Date.now()}@usemarcon.com`;
const senhaB = `Tf!${randomBytes(10).toString("hex")}`;
const { data: criadaB, error: erroB } = await admin.auth.admin.createUser({ email: emailB, password: senhaB, email_confirm: true });
if (erroB || !criadaB.user) throw new Error("Não deu para criar a conta B.");
const idB = criadaB.user.id;

const sufixo = String(Date.now()).slice(-8);
const CONV1 = `55119${sufixo}@c.us`;
const CONV2 = `55118${sufixo}@c.us`;
let fluxoA = "";
const execucoesCriadas: string[] = [];

const grafo: Grafo = {
  versao: 1,
  nos: [
    { id: "ini", tipo: "iniciar", x: 0, y: 0, dados: { regras: [{ modo: "contem", texto: "preço" }], salvos: true, naoSalvos: true, grupos: false, dias: [0, 1, 2, 3, 4, 5, 6], de: "00:00", ate: "23:59" } },
    { id: "t1", tipo: "texto", x: 0, y: 100, dados: { texto: "Oi! Aqui é da {negocio}." } },
    { id: "e1", tipo: "esperar", x: 0, y: 200, dados: { modo: "fixo", segundos: 2, ate: 30 } },
    { id: "t2", tipo: "texto", x: 0, y: 300, dados: { texto: "Já te mando o catálogo." } },
  ],
  ligacoes: [
    { id: "l1", de: "ini", saida: "proximo", para: "t1" },
    { id: "l2", de: "t1", saida: "proximo", para: "e1" },
    { id: "l3", de: "e1", saida: "proximo", para: "t2" },
  ],
};
const validar = (g: unknown) => {
  const v = validarGrafo(lerGrafo(g));
  return v.ok ? null : v.erros[0].mensagem;
};

try {
  await caso("login das duas contas", async () => {
    assert.equal((await A.auth.signInWithPassword({ email: env.STAGING_TESTE_EMAIL, password: env.STAGING_TESTE_SENHA })).error, null);
    assert.equal((await B.auth.signInWithPassword({ email: emailB, password: senhaB })).error, null);
  });

  await caso("A cria o fluxo desligado; ligar sem Iniciar é recusado; com o grafo certo liga", async () => {
    const f = await A.from("fluxos").insert({ titulo: `Teste fluxos ${sufixo}`, grafo: { versao: 1, nos: [], ligacoes: [] } }).select("id, ativo").single();
    assert.equal(f.error, null, f.error?.message);
    fluxoA = f.data!.id as string;
    assert.equal(f.data!.ativo, false);
    const semIniciar = await ligarFluxo(A, fluxoA, true, validar);
    assert.equal(semIniciar.ok, false, "ligou fluxo vazio");
    const direto = await A.from("fluxos").update({ ativo: true }).eq("id", fluxoA);
    assert.ok(direto.error, "o banco deixou ligar sem Iniciar");
    assert.equal((await A.from("fluxos").update({ grafo }).eq("id", fluxoA)).error, null);
    const liga = await ligarFluxo(A, fluxoA, true, validar);
    assert.equal(liga.ok, true, liga.ok ? "" : liga.erro);
    const ativos = await fluxosAtivos(A);
    assert.ok(ativos.ok && ativos.dados.some((x) => x.id === fluxoA));
  });

  await caso("motor de verdade contra o banco: a palavra começa, envia na ordem com a espera e conclui", async () => {
    const envios: { conversa: string; texto: string; em: number }[] = [];
    let guardado: EstadoGuardado | null = null;
    const motor = new Motor(
      {
        async enviar(conversa: string, c: Conteudo) {
          envios.push({ conversa, texto: c.tipo === "texto" ? c.texto : c.tipo, em: Date.now() });
          return { ok: true, id: `true_${conversa}_${randomUUID()}` };
        },
      },
      {
        iniciar: async (e) => {
          const r = await iniciarExecucao(A, e);
          if (r.ok) execucoesCriadas.push(e.id);
          return r;
        },
        atualizar: async (id, m) => void (await atualizarExecucao(A, id, m)),
        reservarEnvio: (e) => reservarEnvio(A, e),
        conteudo: async (no) => {
          const r = await conteudoDoNo(A, no, () => dadosDasVariaveis(A, BASE), BASE);
          return r.ok && r.dados && r.dados.tipo === "texto" ? r.dados : null;
        },
      },
      { ler: async () => guardado, gravar: async (e) => void (guardado = structuredClone(e)) },
      { agora: () => Date.now(), agendar: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); } },
      { intervaloEnviosS: 3 },
    );
    const ativos = await fluxosAtivos(A);
    assert.ok(ativos.ok);
    await motor.abrir(true, ativos.dados.filter((x) => x.id === fluxoA));
    await motor.receber({ id: "false_x1", conversa: CONV1, nome: "Cliente Teste", texto: "Bom dia, qual o PREÇO?", deMim: false, salvo: false, tipo: "chat", em: Date.now() });
    await espera(9000);
    assert.equal(envios.length, 2, `envios: ${envios.length}`);
    assert.ok(envios[0].texto.startsWith("Oi! Aqui é da"), envios[0].texto);
    assert.ok(!envios[0].texto.includes("{negocio}"));
    assert.equal(envios[1].texto, "Já te mando o catálogo.");
    assert.ok(envios[1].em - envios[0].em >= 2000, "sem a espera");
    const h = await historicoFluxos(A);
    assert.ok(h.ok);
    const x = h.dados.execucoes.find((e) => e.conversa === CONV1);
    assert.equal(x?.estado, "concluida");
    assert.equal(x?.enviados, 2);
    assert.ok(h.dados.enviosHoje >= 2);
    // a mesma conversa manda a palavra de novo: não recomeça (o banco lembra, mesmo sem a memória local)
    guardado = null;
    await motor.abrir(true, ativos.dados.filter((y) => y.id === fluxoA));
    await motor.receber({ id: "false_x2", conversa: CONV1, nome: "Cliente Teste", texto: "preço?", deMim: false, salvo: false, tipo: "chat", em: Date.now() });
    await espera(3000);
    assert.equal(envios.length, 2, "recomeçou antes de 24 h");
    await motor.ligar(false);
  });

  let execManual = "";
  await caso("uma execução ativa por conversa; pausada não registra envio; terminada não volta", async () => {
    execManual = randomUUID();
    const r1 = await iniciarExecucao(A, { id: execManual, fluxoId: fluxoA, conversa: CONV2, nome: "Outra", no: "ini", passo: "Começou" });
    assert.equal(r1.ok, true);
    execucoesCriadas.push(execManual);
    // outro fluxo ligado na mesma conversa: ocupada
    const f2 = await A.from("fluxos").insert({ titulo: `Teste fluxos 2 ${sufixo}`, grafo, ativo: true }).select("id").single();
    assert.equal(f2.error, null, f2.error?.message);
    const r2 = await iniciarExecucao(A, { id: randomUUID(), fluxoId: f2.data!.id as string, conversa: CONV2, nome: "Outra", no: "ini", passo: "x" });
    await A.from("fluxos").delete().eq("id", f2.data!.id as string);
    assert.deepEqual(r2, { ok: false, motivo: "ocupada" });
    assert.equal((await reservarEnvio(A, { execucaoId: execManual, noId: "t1", tipo: "texto", resumo: "x" })).ok, true);
    assert.equal((await atualizarExecucao(A, execManual, { estado: "pausada", no: "t2", passo: "Pausado", motivo: "Você escreveu na conversa." })).ok, true);
    await espera(2500);
    assert.deepEqual(await reservarEnvio(A, { execucaoId: execManual, noId: "t2", tipo: "texto", resumo: "x" }), { ok: false, motivo: "parada" });
    assert.equal((await atualizarExecucao(A, execManual, { estado: "interrompida", no: "t2", passo: "Parado", motivo: "Parado por você no painel." })).ok, true);
    assert.equal((await atualizarExecucao(A, execManual, { estado: "rodando", no: "t2", passo: "x" })).ok, false, "execução terminada voltou");
    const apagar = await A.from("fluxo_execucoes").delete().eq("id", execManual).select("id");
    assert.ok(apagar.error || (apagar.data ?? []).length === 0, "A apagou o histórico");
  });

  await caso("0081: a mesma pessoa em @lid e @c.us é uma execução só; desligar o fluxo interrompe e o envio é recusado", async () => {
    const lid = `9${sufixo}0000001@lid`;
    const pn = `55114${sufixo}@c.us`;
    const x = randomUUID();
    const r1 = await iniciarExecucao(A, { id: x, fluxoId: fluxoA, conversa: lid, chave: pn, nome: "Lid", no: "ini", passo: "Começou" });
    assert.equal(r1.ok, true, JSON.stringify(r1));
    execucoesCriadas.push(x);
    const f2 = await A.from("fluxos").insert({ titulo: `Teste fluxos 3 ${sufixo}`, grafo, ativo: true }).select("id").single();
    assert.equal(f2.error, null, f2.error?.message);
    const r2 = await iniciarExecucao(A, { id: randomUUID(), fluxoId: f2.data!.id as string, conversa: pn, chave: pn, nome: "Pn", no: "ini", passo: "x" });
    assert.deepEqual(r2, { ok: false, motivo: "ocupada" });
    await A.from("fluxos").delete().eq("id", f2.data!.id as string);
    assert.equal((await ligarFluxo(A, fluxoA, false, validar)).ok, true);
    const { data: ex } = await A.from("fluxo_execucoes").select("estado, motivo").eq("id", x).single();
    assert.equal(ex?.estado, "interrompida");
    assert.equal(ex?.motivo, "O fluxo foi desligado.");
    await espera(2200);
    assert.deepEqual(await reservarEnvio(A, { execucaoId: x, noId: "t1", tipo: "texto", resumo: "x" }), { ok: false, motivo: "parada" });
    assert.equal((await ligarFluxo(A, fluxoA, true, validar)).ok, true);
  });

  await caso("0081: o interruptor geral fica na conta, só para o dono", async () => {
    const disp = randomUUID();
    await gravarInterruptor(A, true, disp);
    const { data: a1 } = await A.from("fluxo_interruptor").select("ligado").eq("dispositivo", disp).maybeSingle();
    assert.equal(a1?.ligado, true);
    await gravarInterruptor(A, false, disp);
    const { data: a2 } = await A.from("fluxo_interruptor").select("ligado").eq("dispositivo", disp).maybeSingle();
    assert.equal(a2?.ligado, false);
    const { data: b } = await B.from("fluxo_interruptor").select("owner_id");
    assert.equal((b ?? []).length, 0, "B leu o interruptor de A");
    const { data: an, error } = await anon.from("fluxo_interruptor").select("owner_id");
    assert.ok(error || (an ?? []).length === 0, "anon leu o interruptor");
  });

  await caso("conta B não lê, não liga, não começa nem registra nada de A", async () => {
    assert.equal(((await B.from("fluxos").select("id").eq("id", fluxoA)).data ?? []).length, 0);
    assert.equal(((await B.from("fluxo_execucoes").select("id").in("id", execucoesCriadas)).data ?? []).length, 0);
    assert.equal(((await B.from("fluxo_envios").select("id").in("execucao_id", execucoesCriadas)).data ?? []).length, 0);
    assert.equal((await ligarFluxo(B, fluxoA, false, validar)).ok, false);
    const r = await iniciarExecucao(B, { id: randomUUID(), fluxoId: fluxoA, conversa: `55117${sufixo}@c.us`, nome: "x", no: "ini", passo: "x" });
    assert.equal(r.ok, false);
    assert.equal((await reservarEnvio(B, { execucaoId: execucoesCriadas[0], noId: "t1", tipo: "texto", resumo: "x" })).ok, false);
    const muda = await B.from("fluxo_execucoes").update({ estado: "interrompida" }).in("id", execucoesCriadas).select("id");
    assert.equal((muda.data ?? []).length, 0);
    const conteudo = await conteudoDoNo(B, { id: "r", tipo: "resposta", x: 0, y: 0, dados: { respostaId: randomUUID() } }, async () => ({}), BASE);
    assert.ok(conteudo.ok && conteudo.dados === null);
    assert.equal((await fluxosAtivos(B)).ok && ((await fluxosAtivos(B)) as { dados: unknown[] }).dados.length, 0);
    const { data: ainda } = await admin.from("fluxos").select("ativo").eq("id", fluxoA).single();
    assert.equal(ainda?.ativo, true, "o fluxo de A mudou depois de B");
  });

  await caso("anon não lê nem grava nada dos fluxos", async () => {
    for (const t of ["fluxos", "fluxo_execucoes", "fluxo_envios", "fluxo_uso_diario"]) {
      const { data, error } = await anon.from(t).select("*").limit(1);
      assert.ok(error || (data ?? []).length === 0, `anon leu ${t}`);
    }
    const ins = await anon.from("fluxo_execucoes").insert({ fluxo_id: fluxoA, conversa: `55116${sufixo}@c.us` });
    assert.ok(ins.error, "anon começou execução");
    assert.equal((await iniciarExecucao(anon, { id: randomUUID(), fluxoId: fluxoA, conversa: `55116${sufixo}@c.us`, nome: "x", no: "ini", passo: "x" })).ok, false);
  });
} finally {
  // limpeza: o histórico de teste sai pela chave de serviço (o dono não apaga histórico)
  if (execucoesCriadas.length) await admin.from("fluxo_execucoes").delete().in("id", execucoesCriadas);
  if (fluxoA) await admin.from("fluxos").delete().eq("id", fluxoA);
  await admin.from("fluxos").delete().like("titulo", `Teste fluxos%${sufixo}`);
  await admin.auth.admin.deleteUser(idB);
}

console.log(falhas ? `\n${falhas} caso(s) falharam.` : "\nTodos os casos passaram.");
process.exit(falhas ? 1 : 0);
