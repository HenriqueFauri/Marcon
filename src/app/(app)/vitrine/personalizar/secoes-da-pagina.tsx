"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Field, btnSmallNeutro, inputClass } from "@/components/ui";
import { IconBox, IconChevronDown, IconFoto, IconHeart, IconShield, IconStore } from "@/components/icons";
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
import { Grupo, SoInterruptor } from "../campos";

const botao = `${btnSmallNeutro} disabled:cursor-default disabled:opacity-40`;

const CAMPOS_SOBRE: { campo: keyof SobreALoja; label: string; exemplo: string; linhas?: number }[] = [
  { campo: "texto", label: "Sobre a loja", exemplo: "Quem você é, o que vende e desde quando.", linhas: 4 },
  { campo: "regiao", label: "Cidade ou região atendida", exemplo: "Campinas e região" },
  { campo: "envio", label: "Como você envia", exemplo: "Motoboy no mesmo dia ou Correios", linhas: 2 },
  { campo: "trocas", label: "Garantia e troca", exemplo: "Troca em até 7 dias. Garantia de 90 dias.", linhas: 3 },
];

const ICONES: Record<SecaoMovel | "capa", typeof IconBox> = {
  capa: IconFoto,
  destaques: IconHeart,
  produtos: IconBox,
  sobre: IconStore,
  confianca: IconShield,
};

// Lista das seções da página completa: ligar, ordenar e preencher. O que está fechado continua no
// formulário (só escondido), senão os campos não iriam junto no Salvar.
export function SecoesDaPagina({
  pagina,
  onMudar,
  camposDaCapa,
  imagensNaCapa,
}: {
  pagina: Pagina;
  onMudar: (p: Pagina) => void;
  camposDaCapa: ReactNode;
  imagensNaCapa: number;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  // arraste em andamento: a linha acompanha o ponteiro e as vizinhas abrem espaço; a ordem só muda ao soltar
  const [arraste, setArraste] = useState<{ secao: SecaoMovel; de: number; alvo: number; dy: number; altura: number } | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const lista = useRef<HTMLUListElement>(null);
  // os eventos do arraste vivem na janela: precisam sempre da página mais recente
  const atual = useRef({ pagina, onMudar });
  useEffect(() => {
    atual.current = { pagina, onMudar };
  });

  // se a lista sair da tela no meio de um arraste, os eventos da janela saem junto
  const encerrar = useRef<(() => void) | null>(null);
  useEffect(() => () => encerrar.current?.(), []);

  function levar(secao: SecaoMovel, para: number) {
    // durante um arraste, quem manda é o ponteiro: teclado e leitor de tela esperam
    if (encerrar.current) return;
    const { pagina: p, onMudar: mudar } = atual.current;
    if (!p.ordem.includes(secao)) return;
    let ordem = p.ordem;
    const destino = Math.max(0, Math.min(para, ordem.length - 1));
    while (ordem.indexOf(secao) !== destino) ordem = moverSecao(ordem, secao, destino > ordem.indexOf(secao) ? 1 : -1);
    if (ordem === p.ordem) return;
    atual.current.pagina = { ...p, ordem };
    mudar({ ...p, ordem });
    setAnuncio(`${NOMES_DAS_SECOES[secao]}: posição ${destino + 1} de ${ordem.length}.`);
  }

  // arrastar pela alça (dedo ou mouse). As posições são medidas uma vez, no começo, em coordenadas da
  // página: assim a linha não fica trocando de lugar com a vizinha e a tela pode rolar junto.
  function arrastar(e: PointerEvent, secao: SecaoMovel) {
    if (e.button !== 0) return;
    e.preventDefault();
    encerrar.current?.();
    const dedo = e.pointerId; // um segundo dedo na tela não interfere
    const linhas = [...(lista.current?.querySelectorAll<HTMLElement>("[data-movel]") ?? [])];
    const de = linhas.findIndex((l) => l.dataset.movel === secao);
    if (de < 0) return;
    const rolagem = window.scrollY;
    const caixas = linhas.map((l) => {
      const r = l.getBoundingClientRect();
      return { topo: r.top + rolagem, altura: r.height };
    });
    const inicio = e.clientY + rolagem;
    const minimo = caixas[0].topo - caixas[de].topo;
    const maximo = caixas[caixas.length - 1].topo + caixas[caixas.length - 1].altura - (caixas[de].topo + caixas[de].altura);
    let ponteiro = e.clientY;
    let alvo = de;
    let moveu = false; // a rolagem automática só vale depois que o dedo se mexeu
    const atualizar = () => {
      const dy = Math.min(maximo, Math.max(minimo, ponteiro + window.scrollY - inicio));
      // descendo, vale a borda de baixo da linha; subindo, a de cima. Passou do meio da vizinha, troca.
      const meio = (i: number) => caixas[i].topo + caixas[i].altura / 2;
      const baixo = caixas[de].topo + caixas[de].altura + dy;
      const cima = caixas[de].topo + dy;
      alvo = de;
      if (dy > 0) while (alvo + 1 < caixas.length && meio(alvo + 1) <= baixo) alvo += 1;
      else while (alvo > 0 && meio(alvo - 1) >= cima) alvo -= 1;
      setArraste({ secao, de, alvo, dy, altura: caixas[de].altura });
    };
    const mover = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== dedo) return;
      moveu = true;
      ponteiro = ev.clientY;
      atualizar();
    };
    // perto da borda da tela, a página rola sozinha enquanto o dedo ou o mouse estiver parado
    const rolar = window.setInterval(() => {
      const margem = 70;
      const passo = ponteiro < margem ? -14 : ponteiro > window.innerHeight - margem ? 14 : 0;
      if (passo && moveu) window.scrollBy(0, passo); // o evento de scroll refaz as contas
    }, 16);
    // roda do mouse ou rolagem automática: a linha continua no lugar certo da página
    const rolou = () => atualizar();
    const tecla = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === "Escape") soltar(); // cancela: a ordem fica como estava
    };
    const soltar = (ev?: globalThis.PointerEvent) => {
      if (ev && ev.pointerId !== dedo) return;
      window.clearInterval(rolar);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      window.removeEventListener("scroll", rolou);
      window.removeEventListener("keydown", tecla);
      if (ev?.type === "pointerup") {
        ponteiro = ev.clientY; // a posição exata de onde soltou
        atualizar();
      }
      encerrar.current = null;
      setArraste(null);
      if (ev?.type === "pointerup" && alvo !== de) levar(secao, alvo);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    window.addEventListener("scroll", rolou, { passive: true });
    window.addEventListener("keydown", tecla);
    encerrar.current = () => soltar();
    atualizar();
  }

  function teclado(e: KeyboardEvent, secao: SecaoMovel, posicao: number) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    levar(secao, posicao + (e.key === "ArrowUp" ? -1 : 1));
  }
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

  // o resumo diz como a seção está agora, sem precisar abrir
  const preenchidos = pagina.diferenciais.filter((d) => d.titulo.trim()).length;
  const temSobre = Object.values(pagina.sobre).some((v) => v.trim());
  const resumo: Record<SecaoMovel | "capa", { texto: string; falta?: boolean }> = {
    capa: {
      texto: imagensNaCapa === 0 ? "Sem imagem, usa a cor da loja" : `${imagensNaCapa} ${imagensNaCapa === 1 ? "imagem" : "imagens"}`,
    },
    destaques: { texto: "Produtos que você marcou" },
    produtos: { texto: "Sempre aparece" },
    sobre: temSobre ? { texto: "Preenchida" } : { texto: "Preencha para aparecer", falta: true },
    confianca: preenchidos
      ? { texto: `${preenchidos} de ${DIFERENCIAIS_MAX} preenchidos` }
      : { texto: "Preencha para aparecer", falta: true },
  };

  // a linha arrastada segue o ponteiro; as que ela passa sobem ou descem o espaço dela
  function estiloDaLinha(secao: SecaoMovel | "capa", posicao: number | null): CSSProperties | undefined {
    if (!arraste || posicao === null) return undefined;
    if (arraste.secao === secao) return { transform: `translateY(${arraste.dy}px)` };
    if (posicao > arraste.de && posicao <= arraste.alvo) return { transform: `translateY(-${arraste.altura}px)` };
    if (posicao < arraste.de && posicao >= arraste.alvo) return { transform: `translateY(${arraste.altura}px)` };
    return undefined;
  }

  function linha(secao: SecaoMovel | "capa", posicao: number | null) {
    const nome = NOMES_DAS_SECOES[secao];
    const Icone = ICONES[secao];
    const estaAberta = aberta === secao;
    const oculta = secao !== "produtos" && pagina.ocultas.includes(secao);
    const { texto, falta } = oculta ? { texto: "Oculta na loja", falta: false } : resumo[secao];
    const rotulos = (
      <>
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${oculta ? "bg-fill text-ink-muted" : "bg-brand/10 text-brand-text"}`}
        >
          <Icone width={18} height={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[16px] leading-snug ${oculta ? "text-ink-muted" : "text-ink"}`}>{nome}</span>
          <span className={`block text-[12px] leading-snug ${falta ? "font-medium text-warning" : "text-ink-muted"}`}>{texto}</span>
        </span>
      </>
    );
    return (
      <li
        key={secao}
        data-movel={posicao === null ? undefined : secao}
        style={estiloDaLinha(secao, posicao)}
        className={`px-3 py-2.5 ${arraste?.secao === secao ? "relative z-10 rounded-2xl bg-surface shadow-lg ring-1 ring-line" : arraste ? "transition-transform duration-150 motion-reduce:transition-none" : ""}`}
      >
        <div className="flex items-center gap-2">
          {posicao === null ? (
            <span aria-hidden="true" className="w-7 shrink-0" />
          ) : (
            <button
              type="button"
              onPointerDown={(e) => arrastar(e, secao as SecaoMovel)}
              onKeyDown={(e) => teclado(e, secao as SecaoMovel, posicao)}
              aria-label={`Mover ${nome}. Arraste ou use as setas para cima e para baixo`}
              className="flex h-11 w-7 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-lg text-ink-muted hover:bg-fill active:cursor-grabbing"
            >
              <svg viewBox="0 0 12 18" width="10" height="15" fill="currentColor" aria-hidden="true">
                {[3, 9, 15].map((y) => [3, 9].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}
              </svg>
            </button>
          )}
          {/* para leitor de tela no toque, onde arrastar não funciona */}
          {posicao !== null && (
            <span className="sr-only">
              <button type="button" tabIndex={-1} disabled={posicao === 0} onClick={() => levar(secao as SecaoMovel, posicao - 1)}>
                Subir {nome}
              </button>
              <button type="button" tabIndex={-1} disabled={posicao === pagina.ordem.length - 1} onClick={() => levar(secao as SecaoMovel, posicao + 1)}>
                Descer {nome}
              </button>
            </span>
          )}
          {conteudo[secao] ? (
            <button
              type="button"
              onClick={() => setAberta(estaAberta ? null : secao)}
              aria-expanded={estaAberta}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl text-left"
            >
              {rotulos}
              <IconChevronDown
                width={16}
                height={16}
                className={`shrink-0 text-ink-muted transition-transform motion-reduce:transition-none ${estaAberta ? "rotate-180" : ""}`}
              />
            </button>
          ) : (
            <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3">{rotulos}</div>
          )}
          {secao === "produtos" ? (
            <span aria-hidden="true" className="w-[51px] shrink-0" />
          ) : (
            <SoInterruptor
              name={`secao_${secao}`}
              ligado={!pagina.ocultas.includes(secao)}
              onMudar={(ligada) => ligar(secao, ligada)}
              rotulo={`Mostrar ${nome}`}
            />
          )}
        </div>
        {conteudo[secao] && (
          <div className={estaAberta ? "entra mt-3 flex flex-col gap-4 px-1 pb-1" : "hidden"}>{conteudo[secao]}</div>
        )}
      </li>
    );
  }

  return (
    <Grupo titulo="Seções da loja" semPadding rodape="Arraste pelos pontos para mudar a ordem. A capa fica sempre no topo.">
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      <ul ref={lista} className="divide-y divide-line">
        {linha("capa", null)}
        {pagina.ordem.map((secao, i) => linha(secao, i))}
      </ul>
    </Grupo>
  );
}
