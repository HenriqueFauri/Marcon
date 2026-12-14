"use client";

import { PALETAS, avisosDeContraste, mesmasCores, type CoresDaLoja } from "@/lib/vitrine";
import { Grupo } from "../campos";

const CAMPOS: { chave: keyof CoresDaLoja; nome: string; detalhe: string }[] = [
  { chave: "destaque", nome: "Destaque", detalhe: "Categoria e opção escolhidas, banner, logo" },
  { chave: "botao", nome: "Botões", detalhe: "Adicionar ao pedido, enviar pedido" },
  { chave: "fundo", nome: "Fundo", detalhe: "Fundo da página" },
  { chave: "texto", nome: "Texto", detalhe: "Nomes, preços e descrições" },
  { chave: "faixa", nome: "Faixa", detalhe: "A barra de anúncio no alto da loja" },
];

// miniatura da loja com as cores do tema: faixa, logo, dois cartões e o botão
function Miniatura({ cores }: { cores: CoresDaLoja }) {
  return (
    <span aria-hidden="true" className="flex h-24 flex-col gap-1.5 overflow-hidden rounded-xl px-2 pb-2 ring-1 ring-inset ring-black/10" style={{ background: cores.fundo }}>
      <span className="-mx-2 h-2.5 shrink-0" style={{ background: cores.faixa }} />
      <span className="flex items-center gap-1.5">
        <span className="h-3.5 w-3.5 rounded-md" style={{ background: cores.destaque }} />
        <span className="h-2 w-1/2 rounded" style={{ background: cores.texto, opacity: 0.3 }} />
      </span>
      <span className="flex flex-1 gap-1.5">
        <span className="flex-1 rounded-md" style={{ background: cores.texto, opacity: 0.1 }} />
        <span className="flex-1 rounded-md" style={{ background: cores.texto, opacity: 0.1 }} />
      </span>
      <span className="h-3 shrink-0 rounded-full" style={{ background: cores.botao }} />
    </span>
  );
}

// Tema pronto + ajuste cor a cor. Controlado por quem usa (a prévia lê o mesmo estado).
export function EscolhaDeCores({ cores, onMudar }: { cores: CoresDaLoja; onMudar: (c: CoresDaLoja) => void }) {
  const ativa = PALETAS.find((p) => mesmasCores(p.cores, cores));
  const avisos = avisosDeContraste(cores);

  return (
    <>
      <Grupo titulo="Tema" rodape={ativa ? ativa.descricao : "Personalizado. Toque num tema para voltar às cores dele."}>
        <div role="radiogroup" aria-label="Temas prontos" className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {PALETAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={p === ativa}
              onClick={() => onMudar({ ...p.cores })}
              className={`min-w-0 rounded-2xl border p-1.5 transition active:scale-[0.98] ${p === ativa ? "border-brand bg-brand/10 ring-1 ring-brand" : "border-line hover:bg-fill/60"}`}
            >
              <Miniatura cores={p.cores} />
              <span className="block truncate pt-1.5 text-[13px] font-medium text-ink">{p.nome}</span>
            </button>
          ))}
        </div>
      </Grupo>

      <Grupo titulo="Cores" rodape={avisos.length > 0 ? <span className="text-warning">{avisos.join(" ")}</span> : "Toque numa cor para trocar."}>
        <div className="flex justify-between gap-2">
          {CAMPOS.map((c) => (
            <label key={c.chave} title={c.detalhe} className="flex min-w-0 cursor-pointer flex-col items-center gap-1.5">
              <span
                className="relative h-11 w-11 overflow-hidden rounded-full ring-2 ring-line-strong ring-offset-2 ring-offset-surface"
                style={{ background: cores[c.chave] }}
              >
                <input
                  type="color"
                  value={cores[c.chave]}
                  onChange={(e) => onMudar({ ...cores, [c.chave]: e.target.value })}
                  aria-label={`${c.nome}: ${c.detalhe}`}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </span>
              <span className="truncate text-[12px] text-ink-muted">{c.nome}</span>
            </label>
          ))}
        </div>
      </Grupo>
    </>
  );
}
