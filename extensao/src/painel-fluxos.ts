// Aba Fluxos do painel: o interruptor geral "Fluxos ligados" (a trava principal), o que está rodando
// agora em cada conversa (com Parar e Retomar), os fluxos da conta com liga e desliga e o histórico das
// execuções. Criar e editar o fluxo fica no app (editor visual em /zap/fluxos).
import { BASE_LOJA } from "./config.ts";
import { pedir, type RetratoMotor } from "./mensagens.ts";
import type { HistoricoFluxos } from "./fluxos-db.ts";
import { LIMITE_ENVIOS_DIA, ROTULO_ESTADO, type EstadoExecucao } from "../../src/lib/fluxos.ts";
import { avisar, botaoTexto, cabecaDoGrupo, confirmarApagar, h } from "./ui.ts";
import { iniciarFluxoComConfirmacao } from "./acoes.ts";

interface DadosPainel {
  ligado: boolean;
  motor: RetratoMotor | null;
  historico: HistoricoFluxos;
}

function chave(rotulo: string, ligado: boolean, aoMudar: (v: boolean) => void, ajuda?: string, destaque = false, extra?: HTMLElement) {
  const entrada = h("input", { type: "checkbox", role: "switch" });
  entrada.checked = ligado;
  entrada.addEventListener("change", () => aoMudar(entrada.checked));
  return h(
    "label",
    { class: destaque ? "interruptor interruptor-geral" : "interruptor compacto" },
    h("span", { class: "info" }, h("span", { class: "nome" }, rotulo), ajuda ? h("span", { class: "detalhe" }, ajuda) : null),
    extra ?? null,
    entrada,
    h("span", { class: "trilho", "aria-hidden": "true" }),
  );
}

function hora(ms: number | string) {
  const d = new Date(ms);
  const hoje = new Date();
  const mesmoDia = d.toDateString() === hoje.toDateString();
  const h2 = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return mesmoDia ? h2 : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${h2}`;
}

function falta(ms: number) {
  const s = Math.max(0, Math.round((ms - Date.now()) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function tomDoEstado(e: EstadoExecucao) {
  if (e === "concluida") return "tom-positive";
  if (e === "pausada" || e === "interrompida") return "tom-warning";
  if (e === "erro") return "tom-danger";
  return "tom-info";
}

export function secaoFluxos(aoPerderSessao: (erro: string) => void) {
  const el = h("div", { class: "secao" });
  let timer: number | undefined;
  let carregando = false;
  let refazer = false;
  let aberta = false;
  let ultimoRetrato = "";

  async function carregar(forcar = false) {
    if (carregando) {
      if (forcar) refazer = true;
      return;
    }
    carregando = true;
    const r = await pedir<DadosPainel>({ tipo: "fluxosPainel" });
    carregando = false;
    if (refazer) {
      refazer = false;
      return carregar(true);
    }
    if (!r.ok) {
      ultimoRetrato = "";
      if (r.erro.includes("sessão")) return aoPerderSessao(r.erro);
      el.replaceChildren(h("p", { class: "erro-campo" }, r.erro));
      return;
    }
    const retrato = JSON.stringify(r.dados);
    if (!forcar && retrato === ultimoRetrato) return;
    ultimoRetrato = retrato;
    desenhar(r.dados);
  }

  async function ligarTudo(v: boolean) {
    if (v) {
      const ok = await confirmarApagar(
        "Ligar os fluxos automáticos?",
        "Com o WhatsApp Web aberto neste navegador, os fluxos ligados respondem sozinhos quando a mensagem bate nas condições. Envio automático pode levar o WhatsApp a restringir o número. Você pode desligar a qualquer hora.",
        "Ligar",
        false,
      );
      if (!ok) return carregar(true);
    }
    await pedir({ tipo: "ligarFluxos", ligado: v });
    avisar(v ? "Fluxos ligados." : "Fluxos desligados. Nada mais sai sozinho.");
    setTimeout(() => carregar(true), 400);
  }

  function desenhar(d: DadosPainel) {
    const m = d.motor;
    const execs = m?.execucoes ?? [];
    const geral = chave(
      "Fluxos ligados",
      d.ligado,
      ligarTudo,
      d.ligado
        ? !m
          ? "Abra o WhatsApp Web neste navegador para os fluxos rodarem."
          : m.conexao === "CONFLICT"
            ? "O WhatsApp está aberto em outra aba. Os fluxos rodam lá; feche esta aba ou toque em Usar aqui."
            : !m.escutando
            ? "Esperando o WhatsApp Web terminar de carregar."
            : execs.length
              ? `${execs.length === 1 ? "1 conversa" : `${execs.length} conversas`} com fluxo agora.`
              : "Esperando mensagens."
        : execs.some((e) => e.manual)
          ? "Desligado: só os fluxos que você iniciou estão rodando."
          : "Desligado: nada sai sozinho.",
      true,
    );
    geral.classList.toggle("ligado", d.ligado);

    const gerenciar = h("a", { class: "texto-marca pequeno", href: `${BASE_LOJA}/zap/fluxos`, target: "_blank", rel: "noopener" }, "Gerenciar no Marcon");
    const blocos: HTMLElement[] = [
      h("div", { class: "topo-secao" }, h("div", { class: "cabeca-secao" }, h("h1", { class: "titulo-editor" }, "Fluxos"), gerenciar)),
      h(
        "section",
        { class: "grupo" },
        h("div", { class: "cartao" }, geral),
        h("p", { class: "grupo-rodape" }, `Hoje: ${d.historico.enviosHoje} de ${LIMITE_ENVIOS_DIA} mensagens automáticas.`),
      ),
    ];

    if (execs.length) {
      blocos.push(
        h(
          "section",
          { class: "grupo" },
          h("h2", { class: "grupo-titulo" }, "Rodando agora"),
          h(
            "div",
            { class: "cartao" },
            ...execs.map((e) => {
              const parar = h("button", { class: "btn-pequeno neutro", type: "button" }, "Parar");
              parar.addEventListener("click", async () => {
                parar.disabled = true;
                await pedir({ tipo: "pararFluxo", conversa: e.conversa });
                avisar(`Fluxo parado em ${e.nome}.`);
                carregar(true);
              });
              const retomar = e.estado === "pausada" ? h("button", { class: "btn-pequeno destaque", type: "button" }, "Retomar") : null;
              retomar?.addEventListener("click", async () => {
                retomar.disabled = true;
                await pedir({ tipo: "retomarFluxo", conversa: e.conversa });
                carregar(true);
              });
              const detalhe = [e.fluxo, e.passo, e.estado === "esperando" || e.estado === "aguardando" ? (e.acordarEm ? `falta ${falta(e.acordarEm)}` : "") : "", e.manual ? "iniciado por você" : ""].filter(Boolean).join(" · ");
              return h(
                "div",
                { class: "linha-seq" },
                h(
                  "div",
                  { class: "info" },
                  h("span", { class: "nome" }, e.nome),
                  h("span", { class: "detalhe" }, h("span", { class: `selo-plano ${tomDoEstado(e.estado)}` }, ROTULO_ESTADO[e.estado]), " ", detalhe),
                ),
                h("div", { class: "acoes-fluxo" }, retomar, parar),
              );
            }),
          ),
        ),
      );
    }

    const fluxos = d.historico.fluxos;
    blocos.push(
      h(
        "section",
        { class: "grupo" },
        h("h2", { class: "grupo-titulo" }, "Fluxos"),
        h(
          "div",
          { class: "cartao" },
          ...(fluxos.length
            ? fluxos.map((f) => {
                const iniciar = h("button", { class: "btn-pequeno neutro compacto", type: "button", "aria-label": `Iniciar ${f.titulo} nesta conversa` }, "Iniciar");
                iniciar.addEventListener("click", async (ev) => {
                  // dentro do label do interruptor: nunca mexe nele
                  ev.preventDefault();
                  ev.stopPropagation();
                  if (iniciar.disabled) return;
                  if (!f.ativo) return avisar(`Ligue o fluxo ${f.titulo} para iniciar.`, true);
                  iniciar.disabled = true;
                  const ok = await iniciarFluxoComConfirmacao(f.id, f.titulo);
                  iniciar.disabled = false;
                  if (ok) carregar(true);
                });
                return chave(
                  f.titulo,
                  f.ativo,
                  async (v) => {
                    const r = await pedir({ tipo: "ligarFluxo", id: f.id, ativo: v });
                    if (!r.ok) avisar(r.erro, true);
                    carregar(true);
                  },
                  undefined,
                  false,
                  iniciar,
                );
              })
            : [h("div", { class: "vazio" }, h("strong", {}, "Nenhum fluxo ainda"), "Crie o primeiro no Marcon. Ele aparece aqui para ligar.")]),
        ),
      ),
    );

    const atividade = m?.eventos ?? [];
    if (atividade.length) {
      blocos.push(
        h(
          "section",
          { class: "grupo" },
          h("h2", { class: "grupo-titulo" }, "O que aconteceu agora há pouco"),
          h("div", { class: "cartao" }, ...atividade.slice(0, 8).map((ev) => h("div", { class: "linha info" }, h("span", { class: "nome" }, ev.texto), h("span", { class: "detalhe" }, `${ev.nome} · ${hora(ev.em)}`)))),
        ),
      );
    }

    const hist = d.historico.execucoes;
    // ativa no banco mas fora do motor desta aba (outro computador, rede caiu): o dono pode encerrar
    const noMotor = new Set(execs.map((e) => e.conversa));
    const ATIVOS = ["rodando", "esperando", "aguardando", "pausada"];
    blocos.push(
      h(
        "section",
        { class: "grupo" },
        cabecaDoGrupo("Histórico", botaoTexto("Atualizar", () => carregar(true))),
        h(
          "div",
          { class: "cartao" },
          ...(hist.length
            ? hist.map((x) => {
                const solta = ATIVOS.includes(x.estado) && !noMotor.has(x.conversa);
                const encerrar = solta ? h("button", { class: "btn-pequeno neutro", type: "button" }, "Encerrar") : null;
                encerrar?.addEventListener("click", async () => {
                  encerrar.disabled = true;
                  const r = await pedir({ tipo: "encerrarExecucao", id: x.id });
                  if (!r.ok) avisar(r.erro, true);
                  carregar(true);
                });
                return h(
                  "div",
                  { class: "linha-seq" },
                  h(
                    "div",
                    { class: "info" },
                    h("span", { class: "nome" }, `${x.contato_nome || "Conversa"} · ${x.fluxo_titulo}`),
                    h(
                      "span",
                      { class: "detalhe" },
                      h("span", { class: `selo-plano ${tomDoEstado(x.estado)}` }, ROTULO_ESTADO[x.estado]),
                      ` ${hora(x.iniciada_em)} · ${x.enviados === 1 ? "1 mensagem" : `${x.enviados} mensagens`}${x.motivo && x.estado !== "concluida" ? ` · ${x.motivo}` : ""}${solta ? " · fora deste navegador" : ""}`,
                    ),
                  ),
                  encerrar,
                );
              })
            : [h("div", { class: "vazio" }, "Nenhuma execução ainda.")]),
        ),
      ),
    );
    const scrollY = window.scrollY;
    const ativo = document.activeElement instanceof HTMLElement && el.contains(document.activeElement) ? document.activeElement : null;
    const focoIndice = ativo ? [...el.querySelectorAll<HTMLElement>("input, button")].indexOf(ativo) : -1;
    el.replaceChildren(...blocos);
    if (focoIndice >= 0) {
      el.querySelectorAll<HTMLElement>("input, button")[focoIndice]?.focus({ preventScroll: true });
    }
    window.scrollTo(0, scrollY);
  }

  return {
    el,
    abrir() {
      aberta = true;
      carregar();
      clearInterval(timer);
      // o que está rodando muda sozinho: a aba aberta se atualiza a cada 3 segundos
      timer = window.setInterval(() => {
        if (aberta && !el.hidden && document.visibilityState === "visible") carregar();
      }, 3000);
    },
    fechar() {
      aberta = false;
      clearInterval(timer);
    },
  };
}
