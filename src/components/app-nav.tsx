"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconPlus } from "./icons";
import { Badge } from "./ui";
import { BuscaGlobal } from "./busca-global";
import { IconeMenuCelular, ICONES_MENU } from "./icones-menu";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";

interface NavItem {
  href: string;
  label: string;
  // outras rotas que acendem o mesmo item (as telas de dentro do Caixa)
  tambem?: string[];
}

const NAV: NavItem[] = [
  { href: "/", label: "Início" },
  { href: "/vendas", label: "Vendas" },
  { href: "/clientes", label: "Clientes" },
  { href: "/vitrine", label: "Vitrine" },
  // mensagens, áudios, fotos e vídeos e documentos da extensão do WhatsApp Web
  { href: "/zap", label: "WhatsApp" },
  { href: "/produtos", label: "Produtos" },
  { href: "/fornecedores", label: "Fornecedores" },
  // Caixa: só dinheiro (extrato), mais as listas A receber e A pagar
  { href: "/caixa", label: "Caixa", tambem: ["/fluxo-de-caixa", "/contas-a-receber", "/contas-a-pagar"] },
  { href: "/relatorios", label: "Relatórios" },
  { href: "/indique", label: "Indique e ganhe" },
  { href: "/configuracoes", label: "Configurações" },
  // só aparece para admin (ADMIN_EMAILS)
  { href: "/admin", label: "Administração" },
];

// atalhos da barra inferior no celular (o + fica no meio); o menu que sobe de baixo tem a lista toda
const NAV_MOBILE = ["/", "/vendas", "/produtos"];

// o menu se divide em grupos, como na barra lateral do Mac (vale no computador e no celular)
const GRUPOS: { titulo: string | null; hrefs: string[] }[] = [
  { titulo: "Vender", hrefs: ["/", "/vendas", "/clientes", "/vitrine", "/zap"] },
  { titulo: "Estoque", hrefs: ["/produtos", "/fornecedores"] },
  { titulo: "Dinheiro", hrefs: ["/caixa", "/relatorios"] },
  { titulo: null, hrefs: ["/indique", "/configuracoes"] },
];

function naRota(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function ativo(pathname: string, item: NavItem) {
  return [item.href, ...(item.tambem ?? [])].some((h) => naRota(pathname, h));
}

// contagem do item: a do Caixa soma as das telas de dentro (o layout manda as parcelas em aberto em /contas-a-receber)
function contagemDe(item: NavItem, contagens?: Contagens) {
  if (!contagens) return undefined;
  return [item.href, ...(item.tambem ?? [])].reduce((s, h) => s + (contagens[h] ?? 0), 0) || undefined;
}

// iniciais da loja: primeira letra das duas primeiras palavras ("Marcon Utilidades" vira MU)
function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return (partes.slice(0, 2).map((p) => p.charAt(0)).join("") || "M").toUpperCase();
}

// a logo enviada em Configurações, ou as iniciais do nome quando não tem logo
function LogoLoja({ nomeNegocio, logoUrl, className }: { nomeNegocio: string; logoUrl?: string | null; className: string }) {
  return logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, muda a cada hora
    <img src={logoUrl} alt="" className={`shrink-0 object-cover ring-1 ring-line ${className}`} />
  ) : (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center bg-ink text-[14px] font-bold tracking-tight text-canvas ${className}`}>
      {iniciais(nomeNegocio)}
    </span>
  );
}

// a loja no topo do menu
function Marca({ nomeNegocio, nome, logoUrl }: { nomeNegocio: string; nome: string; logoUrl?: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <LogoLoja nomeNegocio={nomeNegocio} logoUrl={logoUrl} className="h-10 w-10 rounded-xl" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink">{nomeNegocio}</p>
        <p className="truncate text-xs text-ink-muted">{nome}</p>
      </div>
    </div>
  );
}

type Contagens = Record<string, number>;

// contagens que pedem ação (pedido novo da vitrine) viram selo vermelho; as outras ficam em cinza
const SELOS: Record<string, (n: number) => string> = {
  "/vitrine": (n) => (n === 1 ? "1 pedido novo" : `${n} pedidos novos`),
};

export interface PlanoNav {
  texto: string;
  tom: "neutral" | "positive" | "warning" | "info";
}

// estado da assinatura sempre à vista: avisa o fim do teste sem invadir as telas de trabalho
function PlanoLink({ plano, pathname }: { plano: PlanoNav; pathname: string }) {
  const isAtivo = pathname === "/assinatura";
  return (
    <Link
      href="/assinatura"
      aria-current={isAtivo ? "page" : undefined}
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-[13px] transition ${
        isAtivo ? "border-brand bg-brand-tint" : "border-line hover:bg-fill"
      }`}
    >
      <span className="text-ink-muted">Seu plano</span>
      <Badge tone={plano.tom}>{plano.texto}</Badge>
    </Link>
  );
}

// texto em cor cheia, página atual em terracota viva e ícones em dois tons
function ItemNav({ item, pathname, contagem, compacto }: { item: NavItem; pathname: string; contagem?: number; compacto?: boolean }) {
  const isAtivo = ativo(pathname, item);
  const Icone = ICONES_MENU[item.href];
  return (
    <Link
      href={item.href}
      aria-current={isAtivo ? "page" : undefined}
      className={`flex items-center gap-3 rounded-[9px] px-3 ${compacto ? "py-[7px]" : "py-2"} text-[15px] transition ${
        isAtivo ? "bg-botao font-semibold" : "font-medium text-ink hover:bg-fill"
      }`}
    >
      <Icone />
      <span className="flex-1">{item.label}</span>
      {contagem && SELOS[item.href] ? (
        <span
          aria-label={SELOS[item.href](contagem)}
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold tabular-nums text-on-danger"
        >
          {contagem > 99 ? "99+" : contagem}
        </span>
      ) : contagem ? (
        <span className={`text-xs tabular-nums ${isAtivo ? "text-on-brand" : "text-ink-muted"}`}>{contagem}</span>
      ) : null}
    </Link>
  );
}

function ListaNav({
  pathname,
  contagens,
  admin,
  whatsapp,
  compacto,
}: {
  pathname: string;
  contagens?: Contagens;
  admin?: boolean;
  // área WhatsApp: só para quem usa a extensão (admin ou conta que já tem itens)
  whatsapp?: boolean;
  // no celular os grupos ficam mais juntos, para a lista caber sem rolar
  compacto?: boolean;
}) {
  const porHref = new Map(NAV.map((i) => [i.href, i]));
  const grupos = GRUPOS.map((g) => ({
    titulo: g.titulo,
    hrefs: (g.titulo === null && admin ? [...g.hrefs, "/admin"] : g.hrefs).filter((h) => whatsapp || h !== "/zap"),
  }));
  return (
    <nav className={`flex flex-col ${compacto ? "gap-1.5" : "gap-4"}`} aria-label="Menu principal">
      {grupos.map((g, idx) => (
        <div key={idx} className={`flex flex-col ${compacto ? "" : "gap-0.5"}`}>
          {g.titulo && (
            <p className={`px-3 ${compacto ? "pb-0.5" : "pb-1.5"} text-[11px] font-semibold uppercase tracking-wide text-ink-muted`}>{g.titulo}</p>
          )}
          {g.hrefs.map((h) => {
            const item = porHref.get(h)!;
            return <ItemNav key={h} item={item} pathname={pathname} contagem={contagemDe(item, contagens)} compacto={compacto} />;
          })}
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({
  nomeNegocio,
  nome,
  logoUrl,
  contagens,
  plano,
  admin,
  whatsapp,
}: {
  nomeNegocio: string;
  nome: string;
  logoUrl?: string | null;
  contagens?: Contagens;
  plano: PlanoNav;
  admin?: boolean;
  whatsapp?: boolean;
}) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface/60 px-3 py-5 lg:flex">
      <div className="mb-4 px-2">
        <Marca nomeNegocio={nomeNegocio} nome={nome} logoUrl={logoUrl} />
      </div>
      <div className="mb-4 px-1">
        <BuscaGlobal variante="barra" />
      </div>
      <div className="flex-1 overflow-y-auto">
        <ListaNav pathname={pathname} contagens={contagens} admin={admin} whatsapp={whatsapp} />
      </div>
      <div className="mt-3">
        <PlanoLink plano={plano} pathname={pathname} />
      </div>
      <div className="mt-3 px-1">
        <ThemeToggle />
      </div>
      <SignOutButton />
    </aside>
  );
}

// barra de baixo do celular: atalhos, o + (nova venda) no meio e o Menu. Aparece na página e
// de novo dentro do menu aberto, no mesmo lugar, para abrir e fechar com o polegar.
function BarraCelular({
  pathname,
  menuAberto,
  pedidosNovos,
  onMenu,
}: {
  pathname: string;
  menuAberto: boolean;
  pedidosNovos: number;
  onMenu: () => void;
}) {
  const atalhos = NAV_MOBILE.map((h) => NAV.find((i) => i.href === h)!);
  // Menu aceso: aberto, ou numa tela que só se alcança por ele
  const menuAceso = menuAberto || !atalhos.some((i) => ativo(pathname, i));
  const aba = "flex h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold";
  const atalho = (item: NavItem) => {
    const isAtivo = !menuAberto && ativo(pathname, item);
    const Icone = ICONES_MENU[item.href];
    return (
      <Link key={item.href} href={item.href} aria-current={isAtivo ? "page" : undefined} className={`${aba} ${isAtivo ? "bg-botao" : "text-ink"}`}>
        <Icone width={22} height={22} />
        <span className="max-w-full truncate px-1">{item.label}</span>
      </Link>
    );
  };
  return (
    <nav aria-label="Atalhos" className="glass pointer-events-auto grid grid-cols-5 items-center rounded-full p-1.5 shadow-lg shadow-black/15 ring-1 ring-line/60">
      {atalho(atalhos[0])}
      {atalho(atalhos[1])}
      <Link href="/vendas/novo" aria-label="Nova venda" className="bg-botao -my-[3px] flex h-[58px] w-[58px] items-center justify-center justify-self-center rounded-full transition active:scale-95">
        <IconPlus width={28} height={28} strokeWidth={2.4} />
      </Link>
      {atalho(atalhos[2])}
      <button
        type="button"
        onClick={onMenu}
        aria-expanded={menuAberto}
        aria-label={pedidosNovos > 0 ? `Menu, ${SELOS["/vitrine"](pedidosNovos)} na vitrine` : "Menu"}
        data-aceso={menuAceso ? "" : undefined}
        className={`relative ${aba} ${menuAceso ? "bg-botao" : "text-ink"}`}
      >
        <IconeMenuCelular width={22} height={22} />
        <span className="max-w-full truncate px-1">Menu</span>
        {pedidosNovos > 0 && !menuAberto && (
          <span aria-hidden="true" className="absolute left-[calc(50%+6px)] top-1.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface" />
        )}
      </button>
    </nav>
  );
}

// distância da barra até o pé da tela (vale para a barra da página e a de dentro do menu)
const PE_DA_BARRA = "max(0.875rem,calc(env(safe-area-inset-bottom) - 0.25rem))";

export function MobileNav({
  nomeNegocio,
  nome,
  logoUrl,
  contagens,
  plano,
  planoCabecalho,
  admin,
  whatsapp,
}: {
  nomeNegocio: string;
  nome: string;
  logoUrl?: string | null;
  contagens?: Contagens;
  plano: PlanoNav;
  planoCabecalho?: PlanoNav; // o que o cabeçalho mostra; sem ele, o mesmo do menu
  admin?: boolean;
  whatsapp?: boolean;
}) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (aberto && !dialog.open) {
      dialog.showModal();
      // o foco fica na folha: sem isto cai na alça, e o Safari contorna o botão mesmo no toque.
      // No teclado, o primeiro Tab chega na alça com o contorno de sempre.
      dialog.focus();
    }
    if (!aberto && dialog.open) dialog.close();
  }, [aberto]);

  // a tela de nova venda ocupa o celular inteiro, sem abas nem cabeçalho
  const emVenda = pathname.startsWith("/vendas/novo");
  // a Vitrine fica dentro do menu: o ponto no botão Menu avisa que tem pedido novo lá
  const pedidosNovos = contagens?.["/vitrine"] ?? 0;
  const cabecalho = planoCabecalho ?? plano;

  return (
    <>
      <header className={`sticky top-0 z-30 ${emVenda ? "hidden" : "flex"} items-center justify-end gap-2.5 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden`}>
        {/* nos últimos dias do teste (ou com pagamento pendente) o plano sai do menu e fica à vista */}
        {cabecalho.tom === "warning" && pathname !== "/assinatura" && (
          <Link href="/assinatura" aria-label={`Seu plano: ${cabecalho.texto}`} className="mr-auto min-w-0">
            <Badge tone={cabecalho.tom}>{cabecalho.texto}</Badge>
          </Link>
        )}
        <BuscaGlobal variante="icone" />
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label="Abrir menu"
          className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full"
        >
          <LogoLoja nomeNegocio={nomeNegocio} logoUrl={logoUrl} className="h-11 w-11 rounded-full" />
        </button>
      </header>

      {!emVenda && (
        <div className="pointer-events-none fixed inset-x-0 z-40 mx-auto max-w-md px-2.5 lg:hidden" style={{ bottom: PE_DA_BARRA }}>
          <BarraCelular pathname={pathname} menuAberto={false} pedidosNovos={pedidosNovos} onMenu={() => setAberto(true)} />
        </div>
      )}

      <dialog
        ref={ref}
        tabIndex={-1}
        // a busca abre outra janela dentro desta: só o fechamento desta conta
        onClose={(e) => {
          if (e.target === ref.current) setAberto(false);
        }}
        aria-label="Menu"
        // ao lado da folha (tablet, celular deitado) o toque cai no próprio dialog
        onClick={(e) => {
          if (e.target === e.currentTarget) setAberto(false);
        }}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-ink outline-none backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <div
          // tocar fora ou em qualquer link (inclusive nos resultados da busca) fecha o menu
          onClick={(e) => {
            if (e.target === e.currentTarget || (e.target as Element).closest("a")) setAberto(false);
          }}
          className="mx-auto flex h-full max-w-md flex-col justify-end gap-2 px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))]"
          style={{ paddingBottom: PE_DA_BARRA }}
        >
          <div className="folha-menu flex min-h-0 flex-col gap-2 overflow-y-auto rounded-[30px] bg-surface px-3 pb-2.5 shadow-lg shadow-black/15 ring-1 ring-line/60">
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar menu" className="relative z-10 -mb-6 flex h-11 shrink-0 items-start justify-center pt-2">
              <span className="h-[5px] w-9 rounded-full bg-fill-strong" />
            </button>
            <div className="shrink-0 px-2">
              <Marca nomeNegocio={nomeNegocio} nome={nome} logoUrl={logoUrl} />
            </div>
            <div className="shrink-0 px-1">
              <BuscaGlobal variante="barra" />
            </div>
            {/* em tela baixa é a lista que rola; busca, plano e tema ficam à vista */}
            <div className="min-h-32 shrink overflow-y-auto">
              <ListaNav pathname={pathname} contagens={contagens} admin={admin} whatsapp={whatsapp} compacto />
            </div>
            <div className="shrink-0">
              <PlanoLink plano={plano} pathname={pathname} />
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 px-1">
              <div className="w-48">
                <ThemeToggle />
              </div>
              <SignOutButton className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm text-ink-muted transition hover:bg-fill hover:text-ink disabled:opacity-50" />
            </div>
          </div>
          {!emVenda && (
            <div className="shrink-0">
              <BarraCelular pathname={pathname} menuAberto pedidosNovos={pedidosNovos} onMenu={() => setAberto(false)} />
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
