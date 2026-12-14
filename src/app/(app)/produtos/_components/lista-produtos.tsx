import Link from "next/link";
import type { ProdutoComEstoque } from "@/types/domain";
import { formatBRL } from "@/lib/format";
import { Grupo } from "@/components/ajustes";
import { FotoProduto } from "@/components/foto-produto";
import { SeloEstoque } from "@/components/selo-estoque";
import { Badge, btnSmallNeutro } from "@/components/ui";
import { situacaoEstoque } from "@/lib/estoque";
import { BotaoEstoque, type ModoEstoque, type ProdutoNoEstoque } from "./mexer-estoque";

export interface ProdutoNaLista {
  p: ProdutoComEstoque;
  foto: string | null;
  semAnuncio: boolean;
}

export interface Tarefa extends ProdutoNaLista {
  tipo: "acertar" | "zerado" | "acabando" | "anunciar";
  texto: string;
}

const paraJanela = ({ p, foto }: ProdutoNaLista): ProdutoNoEstoque => ({
  id: p.id,
  nome: p.nome,
  foto,
  estoque: p.estoque_total,
  custo: Number(p.custo_min),
  unidade: p.unidade_medida,
  fornecedorId: p.fornecedor_id,
});

// lucro de uma unidade; null quando falta o custo ou o preço (a conta mentiria)
export function lucroPorVenda(p: Pick<ProdutoComEstoque, "preco_varejo" | "custo_min">) {
  return Number(p.preco_varejo) > 0 && Number(p.custo_min) > 0 ? Number(p.preco_varejo) - Number(p.custo_min) : null;
}

function Lucro({ p, className = "" }: { p: ProdutoComEstoque; className?: string }) {
  const lucro = lucroPorVenda(p);
  if (lucro === null) return null;
  return <span className={`tabular-nums ${lucro >= 0 ? "text-positive" : "text-danger"} ${className}`}>{`${lucro >= 0 ? "+" : "−"}${formatBRL(Math.abs(lucro))}`}</span>;
}

// Com variações a janela precisa da lista delas: abre na tela do produto.
function AcaoEstoque({ item, modo, children }: { item: ProdutoNaLista; modo: ModoEstoque; children: string }) {
  const classe = `${btnSmallNeutro} w-full`;
  if (item.p.tem_variacoes) {
    return (
      <Link href={`/produtos/${item.p.id}?mexer=${modo}`} className={classe}>
        {children}
      </Link>
    );
  }
  return (
    <BotaoEstoque produto={paraJanela(item)} modo={modo} className={classe}>
      {children}
    </BotaoEstoque>
  );
}

// "Se vender tudo que tem": quanto entra, quanto já foi pago e quanto é lucro.
export function CartaoValorEstoque({
  venda,
  custo,
  unidades,
  produtos,
  semPreco,
  semCusto,
}: {
  venda: number;
  custo: number;
  unidades: number;
  produtos: number;
  semPreco: number;
  semCusto: number;
}) {
  const lucro = venda - custo;
  const valor = formatBRL(venda);
  const fora = [semCusto > 0 && `${semCusto} sem custo`, semPreco > 0 && `${semPreco} sem preço`].filter(Boolean).join(" e ");
  return (
    <section className="cartao-vivo entra-cartao flex min-h-[200px] min-w-0 flex-col rounded-3xl p-5 lg:col-span-5">
      <h2 className="text-[15px] text-vivo-muted">Se vender tudo que tem</h2>
      <p className={`font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink ${valor.length > 12 ? "text-[34px]" : "text-[42px]"}`}>{valor}</p>
      <p className="mt-1 text-[13px] text-vivo-muted">
        {unidades} {unidades === 1 ? "unidade" : "unidades"} de {produtos} {produtos === 1 ? "produto" : "produtos"}
        {fora && `, fora da conta: ${fora}`}
      </p>
      <div className="relative z-10 mt-auto pt-5">
        {venda > 0 && (
          <div className="flex h-3 gap-[3px]" aria-hidden="true">
            <i className="vivo-barra-h block rounded-full bg-ink/25" style={{ width: `${Math.min((custo / venda) * 100, 100)}%` }} />
            {lucro > 0 && <i className="vivo-barra-h block flex-1 rounded-full bg-positive" />}
          </div>
        )}
        <div className="mt-2.5 flex justify-between gap-3 tabular-nums">
          <p className="text-[13px] text-vivo-muted">
            Você pagou
            <b className="block text-[17px] font-semibold tracking-tight text-vivo-ink">{formatBRL(custo)}</b>
          </p>
          <p className="text-right text-[13px] text-vivo-muted">
            {lucro < 0 ? "Seu prejuízo" : "Seu lucro"}
            <b className={`block text-[17px] font-semibold tracking-tight ${lucro < 0 ? "text-danger" : "text-positive"}`}>{formatBRL(Math.abs(lucro))}</b>
          </p>
        </div>
      </div>
    </section>
  );
}

const TOM_TAREFA = { acertar: "text-danger", zerado: "text-danger", acabando: "text-warning", anunciar: "text-ink-muted" } as const;

// Os três mais urgentes, cada um com a ação que resolve.
export function PedeAtencao({ tarefas, total }: { tarefas: Tarefa[]; total: number }) {
  return (
    <section className="hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface pb-1.5 [animation-delay:0.1s] lg:col-span-7">
      <div className="flex items-baseline justify-between gap-2 px-4 pb-1 pt-4">
        <h2 className="text-[15px] font-semibold text-ink">Pede atenção</h2>
        {total > tarefas.length && (
          <span className="text-[13px] tabular-nums text-ink-muted">
            {tarefas.length} de {total}
          </span>
        )}
      </div>
      {tarefas.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
          <p className="text-[17px] font-semibold tracking-tight text-ink">Tudo em dia</p>
          <p className="text-[13px] text-ink-muted">Nada urgente no estoque nem nos anúncios.</p>
        </div>
      ) : (
        <ul className="flex flex-1 flex-col divide-y divide-line">
          {tarefas.map((t) => (
            <li key={t.p.id} className="relative flex flex-1 items-center gap-3 px-4 py-2.5 transition hover:bg-fill/40">
              <FotoProduto url={t.foto} />
              <div className="min-w-0 flex-1">
                <Link href={`/produtos/${t.p.id}`} className="line-clamp-2 text-[15px] font-medium leading-snug text-ink after:absolute after:inset-0 sm:line-clamp-1">
                  {t.p.nome}
                </Link>
                <p className={`text-[13px] leading-snug tabular-nums ${TOM_TAREFA[t.tipo]}`}>{t.texto}</p>
              </div>
              <div className="relative w-[88px] shrink-0">
                {t.tipo === "anunciar" ? (
                  <Link href={`/produtos/${t.p.id}?aba=anuncio`} className={`${btnSmallNeutro} w-full`}>
                    Anunciar
                  </Link>
                ) : (
                  <AcaoEstoque item={t} modo={t.tipo === "acertar" ? "contagem" : "entrada"}>
                    {t.tipo === "acertar" ? "Acertar" : "Repor"}
                  </AcaoEstoque>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A ação da linha é a que falta naquele produto; em dia, é vender.
function AcaoDaLinha({ item }: { item: ProdutoNaLista }) {
  const { p } = item;
  if (p.status === "inativo") return null;
  if (p.estoque_total < 0) return <AcaoEstoque item={item} modo="contagem">Acertar</AcaoEstoque>;
  if (situacaoEstoque(p) !== "ok") return <AcaoEstoque item={item} modo="entrada">Repor</AcaoEstoque>;
  const [href, texto] = item.semAnuncio ? [`/produtos/${p.id}?aba=anuncio`, "Anunciar"] : [`/vendas/novo?produto=${p.id}`, "Vender"];
  return (
    <Link href={href} className={`${btnSmallNeutro} w-full`}>
      {texto}
    </Link>
  );
}

const detalheDo = (p: ProdutoComEstoque) => [p.categorias?.nome, p.marca, p.tem_variacoes && "com variações"].filter(Boolean).join(" · ");

export function ListaProdutos({ produtos }: { produtos: ProdutoNaLista[] }) {
  return (
    <Grupo semPadding>
      <ul className="divide-y divide-line">
        {produtos.map((item) => {
          const { p } = item;
          const detalhe = detalheDo(p);
          return (
            <li key={p.id} className="relative flex items-center gap-3 px-3.5 py-3 transition hover:bg-fill/40 active:bg-fill sm:gap-4 sm:px-4">
              <FotoProduto url={item.foto} tamanho="grande" />
              <div className="min-w-0 flex-1">
                {/* o link cobre a linha toda; a ação fica por cima dele */}
                <Link href={`/produtos/${p.id}`} className={`line-clamp-2 text-[16px] font-medium leading-snug text-ink after:absolute after:inset-0 sm:line-clamp-1 sm:text-[17px]`}>
                  {p.nome}
                </Link>
                {detalhe && <p className="hidden truncate text-[13px] text-ink-muted sm:block">{detalhe}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <SeloEstoque produto={p} />
                  {item.semAnuncio && (
                    <span className="hidden sm:inline-flex">
                      <Badge>Sem anúncio</Badge>
                    </span>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[16px] font-semibold tracking-tight text-ink sm:text-[17px]">{formatBRL(p.preco_varejo)}</p>
                <Lucro p={p} className="text-[13px]" />
              </div>
              <div className="relative hidden w-[96px] shrink-0 sm:ml-4 sm:block">
                <AcaoDaLinha item={item} />
              </div>
            </li>
          );
        })}
      </ul>
    </Grupo>
  );
}

// Vista de fotos: a foto manda, com o selo em cima dela e o preço com o lucro embaixo.
export function GaleriaProdutos({ produtos }: { produtos: ProdutoNaLista[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 xl:grid-cols-4 2xl:grid-cols-6">
      {produtos.map(({ p, foto }) => (
        <li key={p.id}>
          <Link href={`/produtos/${p.id}`} className={`hairline group block h-full overflow-hidden rounded-3xl bg-surface transition hover:-translate-y-0.5 motion-reduce:hover:translate-y-0`}>
            <span className="relative block aspect-square overflow-hidden">
              <FotoProduto url={foto} tamanho="cheia" />
              <span className="absolute bottom-2.5 left-2.5">
                <SeloEstoque produto={p} />
              </span>
            </span>
            <span className="block px-3.5 pb-3.5 pt-3">
              <span className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{p.nome}</span>
              <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
                <b className="text-[17px] font-semibold tracking-tight text-ink">{formatBRL(p.preco_varejo)}</b>
                <Lucro p={p} className="text-[13px]" />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
