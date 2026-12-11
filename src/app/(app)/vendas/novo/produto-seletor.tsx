"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { IconPlus } from "@/components/icons";
import { FotoProduto } from "@/components/foto-produto";
import { BotaoLerCodigo } from "@/components/leitor-codigo";
import { ListaEscolha } from "@/components/ajustes";
import { btnSecondary } from "@/components/ui";
import type { Vendavel } from "./venda-form";

// Um produto na lista de venda. Produto com variações vira um só item, com um
// seletor (cor, tamanho...) em vez de uma linha por variação.
export interface GrupoVendavel {
  produtoId: string;
  nome: string;
  detalhe: string;
  foto: string | null;
  itens: Vendavel[];
  temVariacoes: boolean;
}

export function agruparVendaveis(vendaveis: Vendavel[]): GrupoVendavel[] {
  const grupos = new Map<string, GrupoVendavel>();
  for (const v of vendaveis) {
    const existente = grupos.get(v.produto_id);
    if (existente) {
      existente.itens.push(v);
    } else {
      grupos.set(v.produto_id, {
        produtoId: v.produto_id,
        nome: v.produto_nome,
        detalhe: v.detalhe,
        foto: v.foto,
        itens: [v],
        temVariacoes: v.variacao_id !== null,
      });
    }
  }
  return [...grupos.values()];
}

// "Azul / M" -> ["Azul", "M"]. O app grava a variação como texto livre, então
// as dimensões vêm daqui. Só vale se todas as variações do produto tiverem o
// mesmo número de partes (2 ou 3); senão cada nome inteiro é uma opção.
function partesDe(rotulo: string | null) {
  return (rotulo ?? "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
}

function niveisDoGrupo(itens: Vendavel[]) {
  const tamanhos = new Set(itens.map((v) => partesDe(v.rotulo).length));
  if (tamanhos.size !== 1) return 1;
  const n = [...tamanhos][0];
  return n >= 2 && n <= 3 ? n : 1;
}

function valorNoNivel(v: Vendavel, nivel: number, niveis: number) {
  if (niveis === 1) return v.rotulo ?? "";
  return partesDe(v.rotulo)[nivel] ?? "";
}

const ORDEM_TAMANHOS = ["PP", "XS", "P", "S", "M", "G", "L", "GG", "XL", "XG", "XGG", "XXL", "EG", "EGG"];

// tamanhos em ordem natural (P, M, G, GG), números do menor ao maior, o resto na ordem em que aparece
function ordenarValores(valores: string[]) {
  const pesoTamanho = (v: string) => ORDEM_TAMANHOS.indexOf(v.toUpperCase());
  if (valores.every((v) => pesoTamanho(v) >= 0)) return [...valores].sort((a, b) => pesoTamanho(a) - pesoTamanho(b));
  if (valores.every((v) => v !== "" && Number.isFinite(Number(v.replace(",", "."))))) {
    return [...valores].sort((a, b) => Number(a.replace(",", ".")) - Number(b.replace(",", ".")));
  }
  return valores;
}

function Seletor({
  grupo,
  noCarrinho,
  precoPadrao,
  onAdicionar,
}: {
  grupo: GrupoVendavel;
  noCarrinho: Map<string, number>;
  precoPadrao: (v: Vendavel) => number;
  onAdicionar: (v: Vendavel) => void;
}) {
  const niveis = niveisDoGrupo(grupo.itens);
  const [escolhas, setEscolhas] = useState<(string | null)[]>(() => Array(niveis).fill(null));

  const valoresDoNivel = (nivel: number) =>
    ordenarValores([...new Set(grupo.itens.map((v) => valorNoNivel(v, nivel, niveis)))]);

  // combinação que sobra depois das escolhas nos outros níveis: define o que ainda dá para escolher aqui
  const compativeis = (nivel: number) =>
    grupo.itens.filter((v) => escolhas.every((e, i) => i === nivel || e === null || valorNoNivel(v, i, niveis) === e));

  const escolhida =
    escolhas.every((e) => e !== null)
      ? grupo.itens.find((v) => escolhas.every((e, i) => valorNoNivel(v, i, niveis) === e))
      : undefined;

  function escolher(nivel: number, valor: string) {
    setEscolhas((prev) => prev.map((e, i) => (i === nivel ? (e === valor ? null : valor) : e)));
  }

  const qtdNoCarrinho = escolhida ? (noCarrinho.get(escolhida.chave) ?? 0) : 0;
  const restante = escolhida ? escolhida.estoque - qtdNoCarrinho : 0;
  // sem estoque também adiciona: vira encomenda (o carrinho avisa e a venda pede confirmação)
  const podeAdicionar = !!escolhida;

  return (
    <div className="flex flex-col gap-3 border-t border-line px-3 py-3">
      {Array.from({ length: niveis }, (_, nivel) => {
        const doNivel = compativeis(nivel);
        return (
          <div key={nivel} className="flex flex-wrap gap-2" role="group" aria-label={niveis === 1 ? "Opção" : `Opção ${nivel + 1}`}>
            {valoresDoNivel(nivel).map((valor) => {
              const daOpcao = doNivel.filter((v) => valorNoNivel(v, nivel, niveis) === valor);
              const emEstoque = daOpcao.reduce((s, v) => s + Math.max(v.estoque - (noCarrinho.get(v.chave) ?? 0), 0), 0);
              const marcada = escolhas[nivel] === valor;
              const semEstoque = emEstoque <= 0;
              return (
                <button
                  key={valor}
                  type="button"
                  onClick={() => escolher(nivel, valor)}
                  aria-pressed={marcada}
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    marcada
                      ? "border-brand bg-brand-tint font-medium text-brand-text"
                      : semEstoque
                        ? "border-line text-ink-muted hover:bg-fill"
                        : "border-line-strong text-ink hover:bg-fill"
                  }`}
                >
                  {valor}
                  {niveis === 1 && <span className="ml-1.5 text-xs text-ink-muted">{semEstoque ? "Zerado" : emEstoque}</span>}
                </button>
              );
            })}
          </div>
        );
      })}

      <button
        type="button"
        disabled={!podeAdicionar}
        onClick={() => escolhida && onAdicionar(escolhida)}
        // o gradiente do botão principal é uma classe fora do Tailwind, então o estado desabilitado escolhe o fundo aqui
        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-[15px] font-medium transition disabled:cursor-not-allowed ${
          podeAdicionar ? "bg-botao" : "bg-fill text-ink-muted"
        }`}
      >
        <span className="min-w-0 break-words">
          {!escolhida
            ? escolhas.every((e) => e !== null)
              ? "Combinação indisponível"
              : niveis === 1
                ? "Escolha uma opção"
                : "Escolha todas as opções"
            : `Adicionar ${escolhida.rotulo}`}
        </span>
        {escolhida && (
          <span className="flex shrink-0 items-center gap-2 tabular-nums">
            {formatBRL(precoPadrao(escolhida))}
            <span className="text-xs opacity-80">{restante > 0 ? `${restante} disp.` : "encomenda"}</span>
            <IconPlus width={16} height={16} />
          </span>
        )}
      </button>
      {escolhida && qtdNoCarrinho > 0 && (
        <p className="-mt-1 text-xs text-ink-muted">
          {qtdNoCarrinho} no carrinho. Toque de novo para somar mais uma.
        </p>
      )}
    </div>
  );
}

// a lista rola com a página: começa curta para o carrinho não ficar longe, e cresce a pedido
const PRIMEIROS = 8;
const MAIS = 20;

export function ListaProdutos({
  grupos,
  noCarrinho,
  precoPadrao,
  onAdicionar,
  busca = "",
  abertoInicial,
  aoCadastrar,
  campoBusca,
}: {
  grupos: GrupoVendavel[];
  noCarrinho: Map<string, number>;
  precoPadrao: (v: Vendavel) => number;
  onAdicionar: (v: Vendavel) => void;
  // termo da busca: sem resultado, vira atalho para cadastrar o produto com esse nome
  busca?: string;
  abertoInicial?: string | null;
  // toque em "Cadastrar": a venda guarda o carrinho antes de sair da tela
  aoCadastrar?: () => void;
  // campo de busca do formulário: gruda no topo com o botão do leitor ao lado
  campoBusca: ReactNode;
}) {
  const [aberto, setAberto] = useState<string | null>(abertoInicial ?? null);
  const [limite, setLimite] = useState(PRIMEIROS);
  // código lido pela câmera: vira o termo da busca e, quando sobra um produto só, ele já entra na venda
  const codigoLido = useRef<string | null>(null);

  function buscarPorCodigo(codigo: string) {
    const campo = document.getElementById("buscar-produto") as HTMLInputElement | null;
    if (!campo) return;
    codigoLido.current = codigo;
    // o campo é do formulário de venda: escreve pelo setter nativo e avisa o React como se tivesse sido digitado
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(campo, codigo);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    // se a busca não mudar a lista, o código não fica pendente para adicionar algo depois sem querer
    setTimeout(() => {
      codigoLido.current = null;
    }, 1500);
  }

  useEffect(() => {
    const codigo = codigoLido.current;
    if (!codigo) return;
    codigoLido.current = null;
    const campo = document.getElementById("buscar-produto") as HTMLInputElement | null;
    if (grupos.length === 1) {
      const g = grupos[0];
      // zerado também entra: o carrinho avisa que vira encomenda
      if (!g.temVariacoes) {
        onAdicionar(g.itens[0]);
        // venda seguida: limpa a busca para o próximo código
        if (campo) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(campo, "");
          campo.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    }
  }, [grupos, noCarrinho, onAdicionar]);

  // a busca gruda no topo enquanto a lista rola com a página (sem rolagem dentro da rolagem)
  const leitor = (
    <div className="sticky top-[env(safe-area-inset-top)] z-10 -my-2 bg-surface py-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{campoBusca}</div>
        <BotaoLerCodigo rotulo="" className={`${btnSecondary} !h-11 !w-11 shrink-0 !p-0`} onCodigo={buscarPorCodigo} />
      </div>
    </div>
  );

  if (grupos.length === 0) {
    const termo = busca.trim();
    // código de barras lido e não achado: vai para o campo de código, não para o nome
    const ehCodigo = /^\d{8,14}$/.test(termo);
    const destino = `/produtos/novo?${ehCodigo ? "codigo" : "nome"}=${encodeURIComponent(termo)}&voltar=venda`;
    return (
      <>
        {leitor}
        <div className="flex flex-col items-center gap-3 px-3 py-6 text-center">
          <p className="text-sm text-ink-muted">Nada encontrado.</p>
          {termo && (
            // o cadastro volta para a venda com o produto novo já no carrinho (a venda montada é guardada antes de sair)
            <Link
              href={destino}
              onClick={aoCadastrar}
              className={`${btnSecondary} max-w-full`}
            >
              <IconPlus width={16} height={16} className="shrink-0" />
              <span className="min-w-0 break-words">Cadastrar &quot;{termo}&quot;</span>
            </Link>
          )}
        </div>
      </>
    );
  }

  return (
    <>
    {leitor}
    <ListaEscolha as="ul">
      {grupos.slice(0, limite).map((g) => {
        const emCarrinho = g.itens.reduce((s, v) => s + (noCarrinho.get(v.chave) ?? 0), 0);
        const disponivel = g.itens.reduce((s, v) => s + Math.max(v.estoque - (noCarrinho.get(v.chave) ?? 0), 0), 0);
        const precos = g.itens.map(precoPadrao);
        const menor = Math.min(...precos);
        const maior = Math.max(...precos);
        const preco = menor === maior ? formatBRL(menor) : `${formatBRL(menor)} a ${formatBRL(maior)}`;
        const esgotado = disponivel <= 0;
        const expandido = g.temVariacoes && aberto === g.produtoId;

        const cabecalho = (
          <>
            <FotoProduto url={g.foto} />
            <span className="min-w-0 flex-1">
              {/* nome inteiro, dobrando: com nomes parecidos, o corte escondia justamente a diferença */}
              <span className="block break-words text-[15px] leading-snug text-ink">{g.nome}</span>
              {/* no celular o preço desce para baixo do nome: ao lado, com a foto, espremia o nome */}
              <span className="mt-0.5 block tabular-nums text-ink-2 sm:hidden">{preco}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                {g.temVariacoes ? `${g.itens.length} ${g.itens.length === 1 ? "opção" : "opções"} · ` : ""}
                {emCarrinho > 0
                  ? `${emCarrinho} no carrinho · ${disponivel === 0 ? "sem mais estoque" : `${disponivel} restante${disponivel === 1 ? "" : "s"}`}`
                  : esgotado
                    ? "Zerado"
                    : `${disponivel} disponíve${disponivel === 1 ? "l" : "is"}`}
                {g.detalhe ? ` · ${g.detalhe}` : ""}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="hidden whitespace-nowrap tabular-nums text-ink-2 sm:inline">{preco}</span>
              <span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-brand-tint px-1 text-brand-text">
                {emCarrinho > 0 ? (
                  <span className="text-xs font-semibold">{emCarrinho}</span>
                ) : g.temVariacoes ? (
                  <span aria-hidden="true" className={`text-xs transition ${expandido ? "rotate-180" : ""}`}>
                    ▾
                  </span>
                ) : (
                  <IconPlus width={16} height={16} />
                )}
              </span>
            </span>
          </>
        );

        return (
          <li key={g.produtoId}>
            <button
              type="button"
              onClick={() => (g.temVariacoes ? setAberto(expandido ? null : g.produtoId) : onAdicionar(g.itens[0]))}
              aria-expanded={g.temVariacoes ? expandido : undefined}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-40"
            >
              {cabecalho}
            </button>
            {expandido && <Seletor grupo={g} noCarrinho={noCarrinho} precoPadrao={precoPadrao} onAdicionar={onAdicionar} />}
          </li>
        );
      })}
      {grupos.length > limite && (
        <li>
          <button
            type="button"
            onClick={() => setLimite((l) => l + MAIS)}
            className="flex min-h-11 w-full items-center justify-center px-3 py-2.5 text-[15px] font-medium text-brand-text transition hover:bg-fill"
          >
            Mostrar mais produtos
          </button>
        </li>
      )}
    </ListaEscolha>
    </>
  );
}
