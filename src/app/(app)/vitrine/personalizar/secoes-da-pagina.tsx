"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Field, btnSmallNeutro, inputClass } from "@/components/ui";
import {
  DIFERENCIAIS_MAX,
  DIFERENCIAL_TEXTO_MAX,
  DIFERENCIAL_TITULO_MAX,
  NOMES_DAS_SECOES,
  SOBRE_LIMITES,
  SUGESTOES_DE_DIFERENCIAL,
  moverSecao,
  type Diferencial,
  type Pagina,
  type SecaoMovel,
  type SecaoOcultavel,
  type SobreALoja,
} from "@/lib/vitrine-pagina";
import { Grupo, Interruptor } from "../campos";

const botao = `${btnSmallNeutro} disabled:cursor-default disabled:opacity-40`;

const CAMPOS_SOBRE: { campo: keyof SobreALoja; label: string; exemplo: string; linhas?: number }[] = [
  { campo: "texto", label: "Sobre a loja", exemplo: "Quem você é, o que vende e desde quando.", linhas: 4 },
  { campo: "regiao", label: "Cidade ou região atendida", exemplo: "Campinas e região" },
  { campo: "envio", label: "Como você envia", exemplo: "Motoboy no mesmo dia ou Correios", linhas: 2 },
  { campo: "trocas", label: "Garantia e troca", exemplo: "Troca em até 7 dias. Garantia de 90 dias.", linhas: 3 },
];

// Lista das seções da página completa: ligar, ordenar e preencher. O que está fechado continua no
// formulário (só escondido), senão os campos não iriam junto no Salvar.
export function SecoesDaPagina({
  pagina,
  onMudar,
  camposDaCapa,
}: {
  pagina: Pagina;
  onMudar: (p: Pagina) => void;
  camposDaCapa: ReactNode;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  // sempre três vagas na tela; as sem título saem na hora de salvar
  const vagas: Diferencial[] = Array.from({ length: DIFERENCIAIS_MAX }, (_, i) => pagina.diferenciais[i] ?? { titulo: "", texto: "" });

  function mudarDiferencial(i: number, novo: Partial<Diferencial>) {
    onMudar({ ...pagina, diferenciais: vagas.map((d, j) => (j === i ? { ...d, ...novo } : d)) });
  }

  function sugerir(titulo: string) {
    const livre = vagas.findIndex((d) => !d.titulo.trim());
    if (livre >= 0) mudarDiferencial(livre, { titulo });
  }

  function ligar(secao: SecaoOcultavel, ligada: boolean) {
    const resto = pagina.ocultas.filter((s) => s !== secao);
    onMudar({ ...pagina, ocultas: ligada ? resto : [...resto, secao] });
  }

  const conteudo: Record<SecaoMovel | "capa", ReactNode> = {
    capa: camposDaCapa,
    destaques: (
      <p className="text-[13px] leading-snug text-ink-muted">
        Marque o destaque em cada item em{" "}
        <Link href="/vitrine/produtos" className="font-medium text-brand-text">
          Produtos da vitrine
        </Link>
        . Sem nenhum marcado, a seção não aparece.
      </p>
    ),
    produtos: null,
    sobre: CAMPOS_SOBRE.map(({ campo, label, exemplo, linhas }) => {
      const props = {
        value: pagina.sobre[campo],
        maxLength: SOBRE_LIMITES[campo],
        placeholder: exemplo,
        className: inputClass,
      };
      const mudar = (valor: string) => onMudar({ ...pagina, sobre: { ...pagina.sobre, [campo]: valor } });
      return (
        <Field key={campo} label={label} hint={`${pagina.sobre[campo].length}/${SOBRE_LIMITES[campo]}`}>
          {linhas ? (
            <textarea {...props} rows={linhas} onChange={(e) => mudar(e.target.value)} />
          ) : (
            <input {...props} onChange={(e) => mudar(e.target.value)} />
          )}
        </Field>
      );
    }),
    confianca: (
      <>
        <div className="flex flex-wrap gap-2">
          {SUGESTOES_DE_DIFERENCIAL.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => sugerir(s)}
              disabled={vagas.every((d) => d.titulo.trim()) || vagas.some((d) => d.titulo === s)}
              className={botao}
            >
              {s}
            </button>
          ))}
        </div>
        {vagas.map((d, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Field label={`Diferencial ${i + 1}`}>
              <input
                value={d.titulo}
                onChange={(e) => mudarDiferencial(i, { titulo: e.target.value })}
                maxLength={DIFERENCIAL_TITULO_MAX}
                placeholder="Título"
                className={inputClass}
              />
            </Field>
            <input
              value={d.texto}
              onChange={(e) => mudarDiferencial(i, { texto: e.target.value })}
              maxLength={DIFERENCIAL_TEXTO_MAX}
              placeholder="Uma frase que explica"
              aria-label={`Frase do diferencial ${i + 1}`}
              className={inputClass}
            />
          </div>
        ))}
      </>
    ),
  };

  const ajuda: Record<SecaoMovel | "capa", string> = {
    capa: "Fica sempre no topo.",
    destaques: "Produtos que você marcou.",
    produtos: "Sempre aparece, com busca e categorias.",
    sobre: "Sem texto, não aparece.",
    confianca: "Sem título, não aparece.",
  };

  function linha(secao: SecaoMovel | "capa", posicao: number | null) {
    const nome = NOMES_DAS_SECOES[secao];
    const estaAberta = aberta === secao;
    return (
      <li key={secao} className="px-4 py-3">
        {secao === "produtos" ? (
          <div>
            <p className="text-[17px] text-ink">{nome}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{ajuda[secao]}</p>
          </div>
        ) : (
          <Interruptor
            name={`secao_${secao}`}
            padrao={!pagina.ocultas.includes(secao)}
            onMudar={(ligada) => ligar(secao, ligada)}
            titulo={nome}
            ajuda={ajuda[secao]}
          />
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {conteudo[secao] && (
            <button
              type="button"
              onClick={() => setAberta(estaAberta ? null : secao)}
              aria-expanded={estaAberta}
              aria-label={`${estaAberta ? "Fechar" : "Editar"} ${nome}`}
              className={botao}
            >
              {estaAberta ? "Fechar" : "Editar"}
            </button>
          )}
          {posicao !== null && (
            <>
              <button
                type="button"
                onClick={() => onMudar({ ...pagina, ordem: moverSecao(pagina.ordem, secao as SecaoMovel, -1) })}
                disabled={posicao === 0}
                aria-label={`Subir ${nome}`}
                className={botao}
              >
                Subir
              </button>
              <button
                type="button"
                onClick={() => onMudar({ ...pagina, ordem: moverSecao(pagina.ordem, secao as SecaoMovel, 1) })}
                disabled={posicao === pagina.ordem.length - 1}
                aria-label={`Descer ${nome}`}
                className={botao}
              >
                Descer
              </button>
            </>
          )}
        </div>
        {conteudo[secao] && <div className={estaAberta ? "mt-3 flex flex-col gap-4" : "hidden"}>{conteudo[secao]}</div>}
      </li>
    );
  }

  return (
    <Grupo titulo="Seções da loja" semPadding rodape="O rodapé fica sempre no fim: edite em Contato e rodapé.">
      <ul className="divide-y divide-line">
        {linha("capa", null)}
        {pagina.ordem.map((secao, i) => linha(secao, i))}
      </ul>
    </Grupo>
  );
}
