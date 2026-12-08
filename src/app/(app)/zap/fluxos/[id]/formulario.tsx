"use client";

import { useState } from "react";
import { Interruptor, Segmentado } from "@/components/ajustes";
import { IconX } from "@/components/icons";
import { btnIcon, btnSmallNeutro, inputClass } from "@/components/ui";
import {
  AGUARDAR_MAX_S,
  AGUARDAR_MIN_S,
  DIAS_DA_SEMANA,
  ESPERA_MAX_S,
  LIMITE_CAMINHOS,
  LIMITE_RAMOS,
  LIMITE_REGRAS,
  LIMITE_TEXTO_NO,
  LIMITE_TEXTO_REGRA,
  MIN_CAMINHOS,
  ROTULO_MODO,
  idNovo,
  normalizarTexto,
  type ModoRegra,
  type No,
} from "@/lib/fluxos";
import { VARIAVEIS } from "@/lib/respostas";

// Formulário do passo escolhido no editor. Cada mudança devolve o nó inteiro (onMudar).

export interface Catalogo {
  mensagens: { id: string; titulo: string }[];
  midias: { id: string; tipo: "imagem" | "video" | "documento" | "audio"; titulo: string }[];
  produtos: { id: string; nome: string }[];
}

const rotulo = "text-[13px] font-medium text-ink-2";

function Campo({ titulo, children, dica }: { titulo: string; children: React.ReactNode; dica?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={rotulo}>{titulo}</span>
      {children}
      {dica && <span className="text-[13px] leading-snug text-ink-muted">{dica}</span>}
    </label>
  );
}

// Tempo em segundos, escrito em segundos, minutos ou horas
const UNIDADES = [
  { valor: "s", label: "segundos", fator: 1 },
  { valor: "m", label: "minutos", fator: 60 },
  { valor: "h", label: "horas", fator: 3600 },
] as const;

function unidadeDe(s: number) {
  return s % 3600 === 0 ? UNIDADES[2] : s % 60 === 0 ? UNIDADES[1] : UNIDADES[0];
}

function Duracao({ titulo, segundos, min, max, onMudar }: { titulo: string; segundos: number; min: number; max: number; onMudar: (s: number) => void }) {
  const [unidade, setUnidade] = useState<(typeof UNIDADES)[number]>(unidadeDe(segundos));
  const [texto, setTexto] = useState(String(segundos / unidade.fator));
  return (
    <div className="flex flex-col gap-1.5">
      <span className={rotulo}>{titulo}</span>
      <div className="flex gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={texto}
          aria-label={`${titulo} (${unidade.label})`}
          onChange={(e) => {
            setTexto(e.target.value);
            const n = Math.round(Number(e.target.value) * unidade.fator);
            if (Number.isFinite(n) && n > 0) onMudar(Math.min(max, Math.max(min, n)));
          }}
          className={`${inputClass} min-w-0 flex-1`}
        />
        <select
          value={unidade.valor}
          aria-label="Unidade"
          onChange={(e) => {
            const u = UNIDADES.find((x) => x.valor === e.target.value) ?? UNIDADES[0];
            setUnidade(u);
            const n = Math.round(Number(texto) * u.fator);
            if (Number.isFinite(n) && n > 0) onMudar(Math.min(max, Math.max(min, n)));
          }}
          className={`${inputClass} !w-auto`}
        >
          {UNIDADES.map((u) => (
            <option key={u.valor} value={u.valor}>
              {u.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function SeletorModo({ valor, onMudar, semNaoContem }: { valor: ModoRegra; onMudar: (m: ModoRegra) => void; semNaoContem?: boolean }) {
  const modos = (Object.keys(ROTULO_MODO) as ModoRegra[]).filter((m) => !semNaoContem || m !== "nao_contem");
  return (
    <select value={valor} onChange={(e) => onMudar(e.target.value as ModoRegra)} aria-label="Condição" className={`${inputClass} !w-auto shrink-0`}>
      {modos.map((m) => (
        <option key={m} value={m}>
          {ROTULO_MODO[m]}
        </option>
      ))}
    </select>
  );
}

function Escolha({ titulo, valor, opcoes, vazio, onMudar }: { titulo: string; valor: string; opcoes: { id: string; nome: string }[]; vazio: string; onMudar: (id: string) => void }) {
  const apagado = valor && !opcoes.some((o) => o.id === valor);
  return (
    <Campo titulo={titulo} dica={opcoes.length === 0 ? vazio : apagado ? "O item escolhido foi apagado. Escolha outro." : undefined}>
      <select value={apagado ? "" : valor} onChange={(e) => onMudar(e.target.value)} className={inputClass} disabled={opcoes.length === 0}>
        <option value="">Escolher</option>
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
    </Campo>
  );
}

function EscolhaProduto({ valor, produtos, onMudar }: { valor: string; produtos: Catalogo["produtos"]; onMudar: (id: string) => void }) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const atual = produtos.find((p) => p.id === valor);
  const termo = normalizarTexto(busca);
  const filtrados = termo ? produtos.filter((p) => normalizarTexto(p.nome).includes(termo)) : produtos;
  // sem produto escolhido a lista já aparece; com produto, ao focar ou tocar na busca
  const achados = !atual || aberto || termo ? filtrados.slice(0, 12) : [];
  const semProdutos = produtos.length === 0;
  const fechar = () => {
    setBusca("");
    setAberto(false);
  };
  return (
    <div
      className="flex flex-col gap-1.5"
      onKeyDown={(e) => e.key === "Escape" && fechar()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAberto(false);
      }}
    >
      <span className={rotulo}>Produto</span>
      {atual && <p className="text-[15px] text-ink">{atual.nome}</p>}
      {valor && !atual && <p className="text-[13px] text-warning">Produto apagado ou inativo. Escolha outro.</p>}
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        onFocus={() => setAberto(true)}
        onClick={() => setAberto(true)}
        disabled={semProdutos}
        placeholder={atual ? "Trocar produto" : "Buscar produto"}
        aria-label="Buscar produto"
        className={inputClass}
      />
      {semProdutos && <span className="text-[13px] text-ink-muted">Nenhum produto ativo.</span>}
      {!semProdutos && termo && achados.length === 0 && <span className="text-[13px] text-ink-muted">Nenhum produto ativo com esse nome.</span>}
      {achados.length > 0 && (
        <div className="hairline flex max-h-[312px] flex-col overflow-y-auto rounded-2xl">
          {achados.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-current={p.id === valor ? "true" : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onMudar(p.id);
                fechar();
              }}
              className={`border-t border-line px-3 py-2.5 text-left text-[15px] text-ink first:border-t-0 hover:bg-fill/60${p.id === valor ? " font-medium" : ""}`}
            >
              {p.nome}
            </button>
          ))}
        </div>
      )}
      {achados.length > 0 && filtrados.length > 12 && <span className="text-[13px] text-ink-muted">Mostrando 12 de {filtrados.length}. Digite para filtrar.</span>}
      <span className="text-[13px] leading-snug text-ink-muted">Vai o nome, o preço e se está disponível. Nunca a quantidade.</span>
    </div>
  );
}

function TextoComVariaveis({ titulo, valor, max, linhas, onMudar }: { titulo: string; valor: string; max: number; linhas: number; onMudar: (t: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={rotulo}>{titulo}</span>
      <textarea value={valor} onChange={(e) => onMudar(e.target.value)} maxLength={max} rows={linhas} aria-label={titulo} className={`${inputClass} resize-y`} />
      <div className="flex flex-wrap gap-1.5">
        {VARIAVEIS.map((v) => (
          <button key={v.chave} type="button" onClick={() => onMudar(`${valor}{${v.chave}}`.slice(0, max))} className={btnSmallNeutro}>
            {v.rotulo}
          </button>
        ))}
      </div>
      <span className="text-[13px] text-ink-muted">
        {valor.length} de {max}. Linha com variável sem dado na conta sai do texto.
      </span>
    </div>
  );
}

export function FormularioDoPasso({ no, catalogo, onMudar }: { no: No; catalogo: Catalogo; onMudar: (n: No) => void }) {
  const mudar = <T extends No>(d: Partial<T["dados"]>) => onMudar({ ...no, dados: { ...no.dados, ...d } } as No);

  switch (no.tipo) {
    case "iniciar": {
      const d = no.dados;
      return (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className={rotulo}>Quando a mensagem do cliente</span>
            {d.regras.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <SeletorModo valor={r.modo} onMudar={(m) => mudar({ regras: d.regras.map((x, j) => (j === i ? { ...x, modo: m } : x)) })} />
                <input
                  value={r.texto}
                  maxLength={LIMITE_TEXTO_REGRA}
                  placeholder="palavra"
                  aria-label="Palavra"
                  onChange={(e) => mudar({ regras: d.regras.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)) })}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <button type="button" onClick={() => mudar({ regras: d.regras.filter((_, j) => j !== i) })} aria-label="Tirar condição" className={btnIcon}>
                  <IconX width={18} height={18} />
                </button>
              </div>
            ))}
            {d.regras.length < LIMITE_REGRAS && (
              <button type="button" onClick={() => mudar({ regras: [...d.regras, { modo: "contem", texto: "" }] })} className={`${btnSmallNeutro} self-start`}>
                Adicionar condição
              </button>
            )}
            <span className="text-[13px] leading-snug text-ink-muted">
              {d.regras.some((r) => !r.texto.trim())
                ? "Escreva a palavra de cada condição ou tire a vazia no x."
                : !d.regras.some((r) => r.modo !== "nao_contem")
                  ? "Falta pelo menos uma palavra com é igual a, contém ou começa com. Só “não contém” não começa o fluxo."
                  : "Começa se bater em qualquer uma (e em nenhum “não contém”). Palavras inteiras, sem diferenciar maiúsculas e acentos."}
            </span>
          </div>
          <div className="flex flex-col gap-4">
            <Interruptor key={`s${no.id}`} name="salvos" padrao={d.salvos} titulo="Contatos salvos" onMudar={(v) => mudar({ salvos: v })} />
            <Interruptor key={`n${no.id}`} name="naoSalvos" padrao={d.naoSalvos} titulo="Contatos não salvos" onMudar={(v) => mudar({ naoSalvos: v })} />
            <Interruptor key={`g${no.id}`} name="grupos" padrao={d.grupos} titulo="Grupos" ajuda="Status e listas de transmissão ficam sempre de fora." onMudar={(v) => mudar({ grupos: v })} />
          </div>
          <div className="flex flex-col gap-2">
            <span className={rotulo}>Dias</span>
            <div className="grid grid-cols-7 gap-1">
              {DIAS_DA_SEMANA.map((nome, i) => {
                const ligado = d.dias.includes(i);
                return (
                  <button
                    key={nome}
                    type="button"
                    aria-pressed={ligado}
                    onClick={() => mudar({ dias: ligado ? d.dias.filter((x) => x !== i) : [...d.dias, i].sort() })}
                    className={`rounded-full py-2 text-[13px] font-semibold transition ${ligado ? "bg-brand-fill text-on-brand" : "bg-fill text-ink-2 hover:bg-fill-strong"}`}
                  >
                    {nome}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo titulo="Das">
              <input type="time" value={d.de} onChange={(e) => e.target.value && mudar({ de: e.target.value })} className={inputClass} />
            </Campo>
            <Campo titulo="Até">
              <input type="time" value={d.ate} onChange={(e) => e.target.value && mudar({ ate: e.target.value })} className={inputClass} />
            </Campo>
          </div>
          <span className="-mt-3 text-[13px] leading-snug text-ink-muted">Horário de Brasília. Das 22:00 até 06:00 atravessa a noite.</span>
        </div>
      );
    }
    case "esperar": {
      const d = no.dados;
      return (
        <div className="flex flex-col gap-5">
          <Segmentado
            rotulo="Tipo de espera"
            valor={d.modo}
            opcoes={[
              { valor: "fixo", label: "Tempo fixo" },
              { valor: "aleatorio", label: "Aleatório" },
            ]}
            onMudar={(m) => mudar({ modo: m, ate: Math.max(d.ate, d.segundos + 10) })}
          />
          <Duracao key={`a${no.id}${d.modo}`} titulo={d.modo === "fixo" ? "Esperar" : "De"} segundos={d.segundos} min={1} max={ESPERA_MAX_S} onMudar={(s) => mudar({ segundos: s })} />
          {d.modo === "aleatorio" && <Duracao key={`b${no.id}`} titulo="Até" segundos={d.ate} min={1} max={ESPERA_MAX_S} onMudar={(s) => mudar({ ate: s })} />}
          <span className="text-[13px] leading-snug text-ink-muted">Até 24 horas.</span>
        </div>
      );
    }
    case "aguardar": {
      const d = no.dados;
      return (
        <div className="flex flex-col gap-5">
          <Duracao key={`c${no.id}`} titulo="Esperar a resposta por até" segundos={d.segundos} min={AGUARDAR_MIN_S} max={AGUARDAR_MAX_S} onMudar={(s) => mudar({ segundos: s })} />
          <div className="flex flex-col gap-2">
            <span className={rotulo}>Caminhos pela resposta (opcional)</span>
            {d.ramos.map((r) => (
              <div key={r.id} className="flex items-center gap-2">
                <SeletorModo semNaoContem valor={r.modo} onMudar={(m) => mudar({ ramos: d.ramos.map((x) => (x.id === r.id ? { ...x, modo: m as typeof r.modo } : x)) })} />
                <input
                  value={r.texto}
                  maxLength={LIMITE_TEXTO_REGRA}
                  placeholder="palavra"
                  aria-label="Palavra da resposta"
                  onChange={(e) => mudar({ ramos: d.ramos.map((x) => (x.id === r.id ? { ...x, texto: e.target.value } : x)) })}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <button type="button" onClick={() => mudar({ ramos: d.ramos.filter((x) => x.id !== r.id) })} aria-label="Tirar caminho" className={btnIcon}>
                  <IconX width={18} height={18} />
                </button>
              </div>
            ))}
            {d.ramos.length < LIMITE_RAMOS && (
              <button type="button" onClick={() => mudar({ ramos: [...d.ramos, { id: idNovo("r"), modo: "contem", texto: "" }] })} className={`${btnSmallNeutro} self-start`}>
                Adicionar caminho
              </button>
            )}
            <span className="text-[13px] leading-snug text-ink-muted">Cada caminho vira uma saída no passo. A resposta que não bate em nenhum vai por “Respondeu outra coisa”.</span>
          </div>
        </div>
      );
    }
    case "aleatorio":
      return (
        <div className="flex flex-col gap-2">
          <span className={rotulo}>Caminhos</span>
          <Segmentado
            rotulo="Número de caminhos"
            valor={String(no.dados.caminhos)}
            opcoes={Array.from({ length: LIMITE_CAMINHOS - MIN_CAMINHOS + 1 }, (_, i) => ({ valor: String(i + MIN_CAMINHOS), label: String(i + MIN_CAMINHOS) }))}
            onMudar={(v) => mudar({ caminhos: Number(v) })}
          />
          <span className="text-[13px] leading-snug text-ink-muted">Sorteio com a mesma chance para cada caminho.</span>
        </div>
      );
    case "texto":
      return <TextoComVariaveis titulo="Texto" valor={no.dados.texto} max={LIMITE_TEXTO_NO} linhas={5} onMudar={(t) => mudar({ texto: t })} />;
    case "resposta":
      return (
        <Escolha
          titulo="Mensagem salva"
          valor={no.dados.respostaId}
          opcoes={catalogo.mensagens.map((m) => ({ id: m.id, nome: m.titulo }))}
          vazio="Crie mensagens em WhatsApp, Mensagens."
          onMudar={(id) => mudar({ respostaId: id })}
        />
      );
    case "audio":
    case "midia":
    case "documento": {
      const tipos = no.tipo === "audio" ? ["audio"] : no.tipo === "midia" ? ["imagem", "video"] : ["documento"];
      const opcoes = catalogo.midias.filter((m) => tipos.includes(m.tipo)).map((m) => ({ id: m.id, nome: m.titulo }));
      return (
        <div className="flex flex-col gap-5">
          <Escolha
            titulo={no.tipo === "audio" ? "Áudio" : no.tipo === "midia" ? "Foto ou vídeo" : "Documento"}
            valor={no.dados.midiaId}
            opcoes={opcoes}
            vazio={`Suba em WhatsApp, ${no.tipo === "audio" ? "Áudios" : no.tipo === "midia" ? "Fotos e vídeos" : "Documentos"}.`}
            onMudar={(id) => mudar({ midiaId: id })}
          />
          {no.tipo === "audio" ? (
            <span className="text-[13px] leading-snug text-ink-muted">Sai como mensagem de voz.</span>
          ) : (
            <TextoComVariaveis titulo="Legenda (opcional)" valor={no.dados.legenda} max={1000} linhas={2} onMudar={(t) => mudar({ legenda: t })} />
          )}
        </div>
      );
    }
    case "produto":
      return <EscolhaProduto valor={no.dados.produtoId} produtos={catalogo.produtos} onMudar={(id) => mudar({ produtoId: id })} />;
  }
}
