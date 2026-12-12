import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { hojeISO } from "@/lib/format";
import { Badge, PageHeader, btnPrimary, btnSecondary } from "@/components/ui";
import { FotoProduto } from "@/components/foto-produto";
import { IconBox, IconFoto, IconPalette, IconReceipt, IconSettings } from "@/components/icons";
import { SetaLink, linkPendente } from "@/components/seta-link";
import type { PedidoRecebido } from "@/lib/vitrine";
import { CartaoConvite, CartaoVisitas, type DiaDaLoja } from "./_components/cartao-visitas";
import { CopiarLink, Divulgar } from "./_components/divulgar";
import { ListaDaLoja, type Mostrar, type ProdutoDaLoja } from "./_components/lista-da-loja";
import { LinhaDoPedido } from "./pedidos/linha-do-pedido";

export const metadata: Metadata = { title: "Vitrine" };

const DIAS = 30;
const MOSTRAR: Mostrar[] = ["loja", "fora", "todos", "zerados", "sem-foto"];

function diasAtras(dia: string, dias: number) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

// dia no fuso do Brasil (o created_at vem em UTC)
const diaDe = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

interface Aviso {
  titulo: string;
  ajuda: string;
  href: string;
  icone: typeof IconBox;
  tom: string;
}

function Cartao({ titulo, extra, children, className = "" }: { titulo: string; extra?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`hairline entra-cartao flex min-w-0 flex-col rounded-3xl bg-surface p-[18px] ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

// Uma tela só: como a loja está indo, o que pede atenção, os pedidos novos e os produtos.
export default async function VitrinePage({ searchParams }: PageProps<"/vitrine">) {
  const { mostrar: bruto } = await searchParams;
  const supabase = await createClient();
  const desde = diasAtras(hojeISO(), DIAS - 1);
  const [
    {
      data: { user },
    },
    { data: vitrine },
    { data: produtosData },
    { data: estoquesData },
    { data: fotosData },
    { count: formasPagamento },
    { data: metricasData },
    { data: vistasData },
    { data: vendidosData },
    { data: novosData, count: novos },
    base,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("vitrines").select("slug, ativa").maybeSingle(),
    // da tabela, não da view: a view produtos_com_estoque não tem as colunas da vitrine
    supabase.from("produtos").select("id, nome, preco_varejo, na_vitrine, destaque").eq("status", "ativo").order("nome"),
    supabase.from("produtos_com_estoque").select("id, estoque_total, alerta_estoque_baixo, unidade_medida").eq("status", "ativo"),
    supabase.from("produto_fotos").select("produto_id, path, variacao_id").order("ordem").order("created_at"),
    supabase.from("formas_pagamento").select("id", { count: "exact", head: true }),
    supabase.from("vitrine_metricas").select("dia, visitas").gte("dia", desde),
    supabase.from("vitrine_metricas_produto").select("produto_id, aberturas").gte("dia", desde),
    supabase.from("vitrine_pedidos").select("total, created_at").neq("status", "descartado").gte("created_at", `${desde}T00:00:00-03:00`),
    supabase.from("vitrine_pedidos").select("*", { count: "exact" }).eq("status", "novo").order("created_at", { ascending: false }).limit(3),
    enderecoDoApp(),
  ]);

  const meta = user?.user_metadata ?? {};
  const nomeLoja = (meta.nome_negocio as string | undefined) || "loja";
  const link = vitrine ? `${base}/loja/${vitrine.slug}` : "";

  // capa de cada produto: a primeira foto geral; foto de variação só se não houver nenhuma geral
  const capa = new Map<string, string>();
  const capaGeral = new Map<string, string>();
  for (const f of fotosData ?? []) {
    if (f.variacao_id === null && !capaGeral.has(f.produto_id)) capaGeral.set(f.produto_id, f.path);
    if (!capa.has(f.produto_id)) capa.set(f.produto_id, f.path);
  }
  for (const [id, path] of capaGeral) capa.set(id, path);
  const caminhos = (produtosData ?? []).flatMap((p) => capa.get(p.id) ?? []);
  const { data: assinadas } = caminhos.length ? await supabase.storage.from("produto-fotos").createSignedUrls(caminhos, 3600) : { data: [] };
  const urlPorCaminho = new Map((assinadas ?? []).map((a) => [a.path, a.signedUrl]));

  const estoques = new Map((estoquesData ?? []).map((e) => [e.id as string, e]));
  const vistas = new Map<string, number>();
  for (const v of vistasData ?? []) vistas.set(v.produto_id, (vistas.get(v.produto_id) ?? 0) + Number(v.aberturas));

  const produtos: ProdutoDaLoja[] = (produtosData ?? []).map((p) => {
    const caminho = capa.get(p.id);
    const e = estoques.get(p.id);
    return {
      id: p.id,
      nome: p.nome,
      preco: Number(p.preco_varejo),
      naVitrine: p.na_vitrine,
      destaque: p.destaque,
      foto: caminho ? (urlPorCaminho.get(caminho) ?? null) : null,
      semFoto: !caminho,
      vistas: vistas.get(p.id) ?? 0,
      estoque: {
        estoque_total: Number(e?.estoque_total ?? 0),
        alerta_estoque_baixo: e?.alerta_estoque_baixo ?? null,
        unidade_medida: e?.unidade_medida ?? "un",
      },
    };
  });
  const naLoja = produtos.filter((p) => p.naVitrine);

  const dias: DiaDaLoja[] = Array.from({ length: DIAS }, (_, i) => ({ dia: diasAtras(hojeISO(), DIAS - 1 - i), visitas: 0, pedidos: 0, valor: 0 }));
  const porDia = new Map(dias.map((d) => [d.dia, d]));
  for (const m of metricasData ?? []) {
    const d = porDia.get(m.dia);
    if (d) d.visitas += Number(m.visitas);
  }
  for (const p of vendidosData ?? []) {
    const d = porDia.get(diaDe(p.created_at));
    if (d) {
      d.pedidos += 1;
      d.valor += Number(p.total);
    }
  }
  const visitas = dias.reduce((s, d) => s + d.visitas, 0);
  const pedidos = dias.reduce((s, d) => s + d.pedidos, 0);
  const abertos = [...vistas.values()].reduce((s, v) => s + v, 0);
  const semMovimento = visitas === 0 && pedidos === 0;

  // o que pede atenção, do mais urgente ao que só melhora a loja
  const zerados = naLoja.filter((p) => p.estoque.estoque_total <= 0).length;
  const semFoto = naLoja.filter((p) => p.semFoto).length;
  const avisos: Aviso[] = [];
  const amarelo = "bg-warning-tint text-warning";
  const laranja = "bg-brand-tint text-brand-text";
  if (vitrine && naLoja.length === 0)
    avisos.push({ titulo: "Nenhum produto na loja", ajuda: "Ligue os que você quer vender", href: "/vitrine?mostrar=todos#produtos", icone: IconBox, tom: laranja });
  if (zerados > 0)
    avisos.push({
      titulo: `${zerados} ${zerados === 1 ? "produto zerado" : "produtos zerados"}`,
      ajuda: "Repor ou tirar da loja",
      href: "/vitrine?mostrar=zerados#produtos",
      icone: IconBox,
      tom: amarelo,
    });
  if (semFoto > 0)
    avisos.push({
      titulo: `${semFoto} ${semFoto === 1 ? "produto sem foto" : "produtos sem foto"}`,
      ajuda: "Foto vende mais",
      href: "/vitrine?mostrar=sem-foto#produtos",
      icone: IconFoto,
      tom: laranja,
    });
  if (vitrine && (formasPagamento ?? 0) === 0)
    avisos.push({ titulo: "Sem forma de pagamento", ajuda: "O cliente escolhe no pedido", href: "/configuracoes#formas-de-pagamento", icone: IconSettings, tom: laranja });
  if (vitrine && !meta.empresa_logo_path)
    avisos.push({ titulo: "Loja sem logo", ajuda: "Envie em Configurações, Empresa", href: "/configuracoes#empresa", icone: IconPalette, tom: laranja });

  const filtroPedido = MOSTRAR.find((m) => m === bruto);
  const filtro: Mostrar = filtroPedido ?? (naLoja.length > 0 ? "loja" : "todos");
  const funil = [
    { rotulo: "Visitas", valor: visitas, cor: "bg-line-strong" },
    { rotulo: "Produtos abertos", valor: abertos, cor: "bg-line-strong" },
    { rotulo: "Pedidos", valor: pedidos, cor: "bg-positive" },
  ];
  const maior = Math.max(...funil.map((f) => f.valor), 1);
  const pedidosNovos = (novosData ?? []) as PedidoRecebido[];

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Vitrine
            {vitrine && <Badge tone={vitrine.ativa ? "positive" : "neutral"}>{vitrine.ativa ? "No ar" : "Desligada"}</Badge>}
          </span>
        }
        action={
          vitrine && (
            <div className="flex gap-2">
              <Link href="/vitrine/editar" className={btnSecondary}>
                Editar loja
              </Link>
              {vitrine.ativa && (
                <Divulgar link={link} nomeLoja={nomeLoja} className={btnPrimary}>
                  Divulgar
                </Divulgar>
              )}
            </div>
          )
        }
      />

      <div className="mb-3.5 grid gap-3.5 lg:grid-cols-12">
        {!vitrine ? (
          <CartaoConvite titulo="Crie sua loja" texto="Um link com seus produtos para mandar no status e nos grupos. O pedido chega pronto no seu WhatsApp.">
            <Link href="/vitrine/editar" className={btnPrimary}>
              Criar minha loja
            </Link>
          </CartaoConvite>
        ) : !vitrine.ativa ? (
          <CartaoConvite titulo="Sua loja está desligada" texto="Quem abrir o link não encontra a loja. Produtos e aparência continuam guardados.">
            <Link href="/vitrine/editar?aba=loja" className={btnPrimary}>
              Colocar no ar
            </Link>
          </CartaoConvite>
        ) : semMovimento ? (
          <CartaoConvite titulo="Sua loja está no ar" texto="Mande o link no status e nos grupos. As visitas aparecem aqui.">
            <Divulgar link={link} nomeLoja={nomeLoja} className={btnPrimary}>
              Divulgar loja
            </Divulgar>
            <CopiarLink link={link} className={btnSecondary} />
          </CartaoConvite>
        ) : (
          <CartaoVisitas dias={dias} />
        )}

        {vitrine && !semMovimento ? (
          <Cartao
            titulo="Do olhar ao pedido"
            className="lg:col-span-5"
            extra={
              visitas > 0 && (
                <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">
                  {Math.round((pedidos / visitas) * 100)}% pediram
                </span>
              )
            }
          >
            <ul className="flex flex-1 flex-col justify-center gap-3">
              {funil.map((f) => (
                <li key={f.rotulo} className="grid grid-cols-[108px_minmax(0,1fr)_44px] items-center gap-2.5 text-[13px] text-ink-muted">
                  {f.rotulo}
                  <span className="h-3.5 overflow-hidden rounded-full bg-fill">
                    <i className={`vivo-barra-h block h-full rounded-full ${f.cor}`} style={{ width: `${(f.valor / maior) * 100}%` }} />
                  </span>
                  <b className="text-right text-[15px] tabular-nums text-ink">{f.valor}</b>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-ink-muted">Últimos {DIAS} dias. Suas visitas logado não contam.</p>
          </Cartao>
        ) : (
          <Cartao
            titulo="Na sua loja"
            className="lg:col-span-5"
            extra={
              <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">
                {naLoja.length} {naLoja.length === 1 ? "produto" : "produtos"}
              </span>
            }
          >
            <div className="flex flex-1 flex-col justify-center gap-4">
              {naLoja.length > 0 && (
                <div className="flex gap-2 overflow-hidden">
                  {naLoja.slice(0, 4).map((p) => (
                    <FotoProduto key={p.id} url={p.foto} tamanho="grande" />
                  ))}
                </div>
              )}
              {vitrine?.ativa ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} self-start`}>
                  Ver como o cliente vê
                </a>
              ) : (
                <p className="text-[13px] text-ink-muted">Escolha os produtos na lista abaixo.</p>
              )}
            </div>
          </Cartao>
        )}

        <Cartao titulo="Pede atenção" className="lg:col-span-5">
          {avisos.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
              <p className="text-[17px] font-semibold tracking-tight text-ink">Tudo em dia</p>
              <p className="text-[13px] text-ink-muted">Fotos e estoque em ordem.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {avisos.slice(0, 3).map((a) => (
                <li key={a.titulo}>
                  <Link href={a.href} className={`flex items-center gap-3 py-2.5 transition hover:opacity-80 ${linkPendente}`}>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.tom}`}>
                      <a.icone width={19} height={19} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-medium text-ink">{a.titulo}</span>
                      <span className="block truncate text-[13px] text-ink-muted">{a.ajuda}</span>
                    </span>
                    <SetaLink />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      {vitrine && (
        <section className="hairline mb-3.5 overflow-hidden rounded-3xl bg-surface">
          {pedidosNovos.length === 0 ? (
            <Link href="/vitrine/pedidos" className={`flex items-center gap-3 px-4 py-3.5 transition hover:bg-fill/40 ${linkPendente}`}>
              <IconReceipt width={20} height={20} className="shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 text-[17px] text-ink">Pedidos</span>
              <span className="text-[15px] text-ink-muted">Nenhum novo</span>
              <SetaLink />
            </Link>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-4">
                <h2 className="text-[15px] font-semibold text-ink">
                  Pedidos novos <span className="tabular-nums text-ink-muted">{novos}</span>
                </h2>
                <Link href="/vitrine/pedidos?status=todos" className="text-[13px] font-semibold text-brand-text">
                  Ver todos
                </Link>
              </div>
              {pedidosNovos.map((p) => (
                <LinhaDoPedido key={p.id} pedido={p} />
              ))}
            </>
          )}
        </section>
      )}

      {/* a key faz o filtro do aviso valer mesmo já estando nesta tela */}
      <ListaDaLoja key={filtroPedido ?? "padrao"} produtos={produtos} mostrar={filtro} />
    </div>
  );
}
