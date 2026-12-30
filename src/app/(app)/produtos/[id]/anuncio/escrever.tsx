"use client";

import { useEffect, useRef, useState } from "react";
import { gerarAnuncio, type DadosAnuncio } from "@/lib/anuncio";
import {
  AJUSTES,
  ESTADOS,
  LIMITE_ACOMPANHA,
  LIMITE_DICA,
  PERGUNTAS_VAZIAS,
  TIPOS_TEXTO,
  limparPerguntas,
  rotuloDoEstado,
  type AjusteTexto,
  type PerguntasIA,
  type TipoTexto,
} from "@/lib/ia-perguntas";
import { useToast } from "@/components/toaster";
import { btnPrimary, btnSecondary, btnSmallNeutro, Field, inputClass } from "@/components/ui";
import { Chip, Grupo, ItemEscolha, ListaEscolha, Segmentado } from "@/components/ajustes";
import { IconCheck, IconChevronDown, IconSparkles } from "@/components/icons";
import { RotuloAcao } from "@/components/rotulo-acao";
import { AutoTextarea } from "@/components/auto-textarea";
import { escreverAnuncioIA } from "../../anuncio-actions";

export interface Texto {
  titulo: string;
  descricao: string;
}

// O que a pessoa contou do produto vale para todas as versões e fica neste aparelho: sair da tela não perde.
export function useFatos(produtoId: string) {
  const [fatos, setFatos] = useState<PerguntasIA>(PERGUNTAS_VAZIAS);
  const chave = `marcon-anuncio-fatos:${produtoId}`;
  const mexeu = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (mexeu.current) return;
      try {
        const guardado = JSON.parse(localStorage.getItem(chave) ?? "null");
        if (guardado) setFatos(limparPerguntas(guardado));
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, [chave]);
  function mudar(novos: PerguntasIA) {
    mexeu.current = true;
    setFatos(novos);
    try {
      localStorage.setItem(chave, JSON.stringify(novos));
    } catch {}
  }
  return [fatos, mudar] as const;
}

const CURTO_ESTADO: Record<string, string> = { usado_bom: "Usado", usado_marcas: "Com marcas de uso" };

// Painel de escrita: antes do texto, o que contar do produto; depois dele, os outros títulos, as mudanças
// de um toque e o que falta contar. O que fica em branco a IA não inventa.
export function Escrever({
  produtoId,
  anuncioId,
  dados,
  fatos,
  setFatos,
  textoAgora,
  temTexto,
  tituloAtual,
  iaDisponivel,
  iaRestante,
  escrevendo,
  escrever,
  usar,
  trocarTitulo,
}: {
  produtoId: string;
  anuncioId: string | null;
  dados: DadosAnuncio;
  fatos: PerguntasIA;
  setFatos: (p: PerguntasIA) => void;
  textoAgora: () => Texto;
  temTexto: boolean;
  tituloAtual: string;
  iaDisponivel: boolean;
  iaRestante: number | null;
  escrevendo: boolean;
  escrever: (fazer: () => Promise<void>) => void;
  usar: (t: Texto) => void;
  trocarTitulo: (titulo: string) => void;
}) {
  const toast = useToast();
  const [tipo, setTipo] = useState<TipoTexto>("auto");
  const [aberto, setAberto] = useState(!temTexto);
  const [titulos, setTitulos] = useState<string[]>([]);
  const [perguntas, setPerguntas] = useState<string[]>([]);
  const [respostas, setRespostas] = useState<string[]>([]);
  const [pedido, setPedido] = useState("");
  const [estilo, setEstilo] = useState(0);

  const p = fatos;
  const fatosAgora = useRef(fatos);
  useEffect(() => {
    fatosAgora.current = fatos;
  });
  const entrego = p.entrega === "entrega" || p.entrega === "ambos";
  const retirada = p.entrega === "retirada" || p.entrega === "ambos";
  const entrega = (e: boolean, r: boolean) => setFatos({ ...p, entrega: e && r ? "ambos" : e ? "entrega" : r ? "retirada" : "" });
  const acabou = iaRestante === 0;
  const parado = escrevendo || acabou;
  const mostrarDados = aberto || !temTexto;
  const temResposta = temTexto && respostas.some((r) => r.trim()); // resposta digitada entra em qualquer botão de escrever, para não se perder

  function comIA(qual: string, ajuste: AjusteTexto | null, comFatos = p, aoDar?: () => void) {
    setPedido(qual);
    escrever(async () => {
      try {
        const r = await escreverAnuncioIA({ produtoId, anuncioId, perguntas: comFatos, tipo, ajuste, atual: textoAgora() });
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        aoDar?.();
        setTitulos(r.titulos);
        setPerguntas(r.perguntas);
        setRespostas([]);
        setAberto(false);
        usar({ titulo: r.titulos[0], descricao: r.descricao });
      } catch {
        toast.error("A IA não conseguiu escrever agora. Tente de novo.");
      }
    });
  }

  // a resposta entra na descrição do fornecedor, na frente, para valer também nas próximas escritas
  function responder() {
    const novas = perguntas.flatMap((q, i) => (respostas[i]?.trim() ? [`${q} ${respostas[i].trim()}`] : []));
    const somar = (f: PerguntasIA) => ({ ...f, dica: [...novas, f.dica].filter(Boolean).join("\n") });
    if (somar(p).dica.length > LIMITE_DICA) {
      toast.error(`A descrição do fornecedor passou de ${LIMITE_DICA.toLocaleString("pt-BR")} caracteres. Encurte para caber a resposta.`);
      return;
    }
    // só grava quando o texto chega: se a IA falhar, tocar de novo não repete a resposta
    comIA("respostas", null, somar(p), () => setFatos(somar(fatosAgora.current)));
  }

  function semIA() {
    setTitulos([]);
    setPerguntas([]);
    setAberto(false);
    usar(gerarAnuncio(dados, { estilo, estado: rotuloDoEstado(p.estado) }));
    setEstilo((e) => e + 1);
  }

  const cota = !iaDisponivel || iaRestante === null ? null : acabou ? "Acabaram as escritas do mês" : iaRestante === 1 ? "Resta 1 escrita neste mês" : `Restam ${iaRestante} escritas neste mês`;

  return (
    <Grupo titulo={iaDisponivel ? "Escrever com IA" : "Gerar texto"} rodape={cota}>
      {iaDisponivel && temTexto && (
        <>
          {titulos.length > 1 && (
            <Field as="div" label="Título">
              <ListaEscolha rotulo="Títulos sugeridos">
                {titulos.map((t) => (
                  <ItemEscolha key={t} atual={t === tituloAtual} onEscolher={() => trocarTitulo(t)}>
                    <span className="min-w-0 flex-1 break-words leading-snug">{t}</span>
                    <IconCheck width={18} height={18} className={`shrink-0 text-brand-text ${t === tituloAtual ? "" : "invisible"}`} />
                  </ItemEscolha>
                ))}
              </ListaEscolha>
            </Field>
          )}
          <Field as="div" label="Mudar o texto (cada toque usa 1 escrita)">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AJUSTES.map((a) => (
                <button key={a.id} type="button" disabled={parado} onClick={() => comIA(a.id, a.id)} className={`${btnSmallNeutro} min-h-10`}>
                  <RotuloAcao pendente={escrevendo && pedido === a.id} ocupado="Mudando">
                    {a.rotulo}
                  </RotuloAcao>
                </button>
              ))}
            </div>
          </Field>
          {perguntas.length > 0 && (
            <Field as="div" label="Responda o que souber para o texto melhorar">
              <div className="flex flex-col gap-3">
                {perguntas.map((q, i) => (
                  <Field key={q} label={q}>
                    <input
                      value={respostas[i] ?? ""}
                      onChange={(e) => setRespostas(perguntas.map((_, j) => (j === i ? e.target.value : (respostas[j] ?? ""))))}
                      maxLength={120}
                      className={inputClass}
                    />
                  </Field>
                ))}
                <button type="button" onClick={responder} disabled={parado || !temResposta} className={`${btnSecondary} sm:self-start`}>
                  <RotuloAcao pendente={escrevendo && pedido === "respostas"} ocupado="Escrevendo...">
                    Reescrever com as respostas
                  </RotuloAcao>
                </button>
              </div>
            </Field>
          )}
        </>
      )}

      {/* sempre à vista: é o que mais melhora o texto. Colagem longa rola dentro do campo, para não empurrar o resto. */}
      {iaDisponivel && (
        <Field
          label="Descrição do fornecedor"
          hint={p.dica.length >= LIMITE_DICA ? `Chegou ao limite de ${LIMITE_DICA.toLocaleString("pt-BR")} caracteres. O que passou ficou de fora.` : undefined}
        >
          <AutoTextarea
            rows={3}
            value={p.dica}
            onChange={(e) => setFatos({ ...p, dica: e.target.value })}
            maxLength={LIMITE_DICA}
            placeholder="Cole aqui ou conte: medidas, material, voltagem"
            className={`${inputClass} max-h-60 overflow-y-auto!`}
          />
        </Field>
      )}

      {iaDisponivel && temTexto && (
        <button
          type="button"
          aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}
          className="-mb-1 flex items-center justify-between gap-3 border-t border-line pt-4 text-left text-[17px] text-ink"
        >
          Tipo de texto e dados
          <IconChevronDown width={18} height={18} className={`shrink-0 text-ink-muted transition ${aberto ? "rotate-180" : ""}`} />
        </button>
      )}

      {(mostrarDados || !iaDisponivel) && (
        <>
          {iaDisponivel && (
            <Field as="div" label="Tipo de texto">
              <Segmentado rotulo="Tipo de texto" valor={tipo} opcoes={TIPOS_TEXTO.map((t) => ({ valor: t.id, label: t.rotulo }))} onMudar={setTipo} />
            </Field>
          )}
          <Field as="div" label="Estado">
            <div className="flex flex-wrap gap-2">
              {ESTADOS.map((e) => (
                <Chip key={e.id} ativo={p.estado === e.id} onClick={() => setFatos({ ...p, estado: p.estado === e.id ? "" : e.id })}>
                  {CURTO_ESTADO[e.id] ?? e.curto}
                </Chip>
              ))}
            </div>
          </Field>
          {iaDisponivel && (
            <>
              <Field as="div" label="Você oferece">
                <div className="flex flex-wrap gap-2">
                  <Chip ativo={entrego} onClick={() => entrega(!entrego, retirada)}>
                    Entrega
                  </Chip>
                  <Chip ativo={retirada} onClick={() => entrega(entrego, !retirada)}>
                    Retirada
                  </Chip>
                  <Chip ativo={p.garantia} onClick={() => setFatos({ ...p, garantia: !p.garantia })}>
                    Garantia
                  </Chip>
                </div>
              </Field>
              <Field label="O que acompanha">
                <input
                  value={p.acompanha}
                  onChange={(e) => setFatos({ ...p, acompanha: e.target.value })}
                  maxLength={LIMITE_ACOMPANHA}
                  placeholder="Caixa, cabo, manual"
                  className={inputClass}
                />
              </Field>
            </>
          )}
        </>
      )}

      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={!iaDisponivel ? semIA : temResposta ? responder : () => comIA("texto", null)}
          disabled={iaDisponivel && parado}
          className={`${temTexto ? btnSecondary : btnPrimary} max-sm:w-full`}
        >
          <IconSparkles width={16} height={16} />
          <RotuloAcao pendente={escrevendo && pedido === "texto"} ocupado="Escrevendo...">
            {iaDisponivel ? (temTexto ? "Escrever outro texto" : "Escrever anúncio") : temTexto ? "Gerar outro texto" : "Gerar texto"}
          </RotuloAcao>
        </button>
        {iaDisponivel && mostrarDados && (
          <button type="button" onClick={semIA} disabled={escrevendo} className="py-1 text-[14px] font-medium text-brand-text hover:underline disabled:opacity-50">
            Usar um modelo, sem IA
          </button>
        )}
      </div>
    </Grupo>
  );
}
