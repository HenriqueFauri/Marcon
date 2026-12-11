"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type SVGProps } from "react";
import {
  IconBox,
  IconChart,
  IconCart,
  IconGift,
  IconHome,
  IconMegaphone,
  IconMore,
  IconPlus,
  IconSettings,
  IconShield,
  IconStore,
  IconTruck,
  IconUsers,
  IconWallet,
  IconWhatsapp,
  IconX,
} from "./icons";
import { Badge } from "./ui";
import { BuscaGlobal } from "./busca-global";
import { ICONES_MENU } from "./icones-menu";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  // outras rotas que acendem o mesmo item (as abas do Caixa)
  tambem?: string[];
}

const NAV: NavItem[] = [
  { href: "/", label: "Início", icon: IconHome },
  { href: "/vendas", label: "Vendas", icon: IconCart },
  { href: "/clientes", label: "Clientes", icon: IconUsers },
  { href: "/anuncios", label: "Anúncios", icon: IconMegaphone },
  { href: "/vitrine", label: "Vitrine", icon: IconStore },
  // mensagens, áudios, fotos e vídeos e documentos da extensão do WhatsApp Web
  { href: "/zap", label: "WhatsApp", icon: IconWhatsapp },
  { href: "/produtos", label: "Produtos", icon: IconBox },
  { href: "/fornecedores", label: "Fornecedores", icon: IconTruck },
  // Caixa: abas Extrato (/fluxo-de-caixa), A receber e A pagar
  { href: "/fluxo-de-caixa", label: "Caixa", icon: IconWallet, tambem: ["/contas-a-receber", "/contas-a-pagar", "/caixa"] },
  { href: "/relatorios", label: "Relatórios", icon: IconChart },
  { href: "/indique", label: "Indique e ganhe", icon: IconGift },
  { href: "/configuracoes", label: "Configurações", icon: IconSettings },
  // só aparece para admin (ADMIN_EMAILS)
  { href: "/admin", label: "Administração", icon: IconShield },
];

// atalhos da barra inferior no celular; o resto fica no "Mais", com Caixa em destaque (e nada repetido)
const NAV_MOBILE = ["/", "/vendas", "/produtos", "/anuncios"];
const NAV_DESTAQUE = ["/fluxo-de-caixa", "/clientes", "/vitrine"];

// no computador o menu se divide em grupos, como na barra lateral do Mac
const GRUPOS: { titulo: string | null; hrefs: string[] }[] = [
  { titulo: "Vender", hrefs: ["/", "/vendas", "/clientes", "/anuncios", "/vitrine", "/zap"] },
  { titulo: "Estoque", hrefs: ["/produtos", "/fornecedores"] },
  { titulo: "Dinheiro", hrefs: ["/fluxo-de-caixa", "/relatorios"] },
  { titulo: null, hrefs: ["/indique", "/configuracoes"] },
];

function naRota(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function ativo(pathname: string, item: NavItem) {
  return [item.href, ...(item.tambem ?? [])].some((h) => naRota(pathname, h));
}

// contagem do item: a do Caixa soma as das abas (o layout manda as parcelas em aberto em /contas-a-receber)
function contagemDe(item: NavItem, contagens?: Contagens) {
  if (!contagens) return undefined;
  return [item.href, ...(item.tambem ?? [])].reduce((s, h) => s + (contagens[h] ?? 0), 0) || undefined;
}

// iniciais da loja: primeira letra das duas primeiras palavras ("Marcon Utilidades" vira MU)
function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return (partes.slice(0, 2).map((p) => p.charAt(0)).join("") || "M").toUpperCase();
}

// a loja no topo do menu: a logo enviada em Configurações, ou as iniciais do nome quando não tem logo
function Marca({ nomeNegocio, nome, logoUrl }: { nomeNegocio: string; nome: string; logoUrl?: string | null }) {
  return (
    <div className="flex items-center gap-3">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, muda a cada hora
        <img src={logoUrl} alt={`Logo de ${nomeNegocio}`} className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-line" />
      ) : (
        <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-[14px] font-bold tracking-tight text-canvas">
          {iniciais(nomeNegocio)}
        </div>
      )}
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
function PlanoLink({ plano, pathname, onNavigate }: { plano: PlanoNav; pathname: string; onNavigate?: () => void }) {
  const isAtivo = pathname === "/assinatura";
  return (
    <Link
      href="/assinatura"
      onClick={onNavigate}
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

function ItemNav({
  item,
  pathname,
  onNavigate,
  contagem,
  lateral,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
  contagem?: number;
  // menu do computador: texto em cor cheia, página atual em terracota viva e ícones em dois tons
  lateral?: boolean;
}) {
  const isAtivo = ativo(pathname, item);
  const Icone = (lateral && ICONES_MENU[item.href]) || item.icon;
  const classes = lateral
    ? isAtivo
      ? "bg-brand-fill font-semibold text-on-brand shadow-md shadow-brand/30"
      : "font-medium text-ink hover:bg-fill"
    : isAtivo
      ? "bg-brand-tint font-medium text-brand-text"
      : "text-ink-2 hover:bg-fill hover:text-ink";
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isAtivo ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] transition ${classes}`}
    >
      <Icone className={lateral || isAtivo ? "" : "text-brand-text"} />
      <span className="flex-1">{item.label}</span>
      {contagem && SELOS[item.href] ? (
        <span
          aria-label={SELOS[item.href](contagem)}
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold tabular-nums text-on-danger"
        >
          {contagem > 99 ? "99+" : contagem}
        </span>
      ) : contagem ? (
        <span className={`text-xs tabular-nums ${lateral && isAtivo ? "text-on-brand" : "text-ink-muted"}`}>{contagem}</span>
      ) : null}
    </Link>
  );
}

function ListaNav({
  pathname,
  onNavigate,
  contagens,
  admin,
  whatsapp,
  sem = [],
  lateral,
}: {
  lateral?: boolean;
  pathname: string;
  onNavigate?: () => void;
  contagens?: Contagens;
  admin?: boolean;
  // área WhatsApp: só para quem usa a extensão (admin ou conta que já tem itens)
  whatsapp?: boolean;
  // itens que já aparecem em outro lugar (no celular: barra de baixo e destaques do Mais)
  sem?: string[];
}) {
  const porHref = new Map(NAV.map((i) => [i.href, i]));
  const grupos = GRUPOS.map((g) => ({
    titulo: g.titulo,
    hrefs: (g.titulo === null && admin ? [...g.hrefs, "/admin"] : g.hrefs).filter((h) => !sem.includes(h) && (whatsapp || h !== "/zap")),
  })).filter((g) => g.hrefs.length > 0);
  return (
    <nav className="flex flex-col gap-4" aria-label="Menu principal">
      {grupos.map((g, idx) => (
        <div key={idx} className="flex flex-col gap-0.5">
          {g.titulo && (
            <p className={lateral ? "px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted" : "px-3 pb-1 text-xs font-semibold text-ink-muted"}>{g.titulo}</p>
          )}
          {g.hrefs.map((h) => {
            const item = porHref.get(h)!;
            return <ItemNav key={h} item={item} pathname={pathname} onNavigate={onNavigate} contagem={contagemDe(item, contagens)} lateral={lateral} />;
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
        <ListaNav pathname={pathname} contagens={contagens} admin={admin} whatsapp={whatsapp} lateral />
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
    if (aberto && !dialog.open) dialog.showModal();
    if (!aberto && dialog.open) dialog.close();
  }, [aberto]);

  // a tela de nova venda ocupa o celular inteiro, sem abas nem cabeçalho
  const emVenda = pathname.startsWith("/vendas/novo");
  const atalhos = NAV.filter((i) => NAV_MOBILE.includes(i.href));
  // a Vitrine fica dentro do menu: o ponto no avatar avisa que tem pedido novo lá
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
          onClick={() => setAberto(true)}
          aria-label={pedidosNovos > 0 ? `Abrir menu, ${SELOS["/vitrine"](pedidosNovos)} na vitrine` : "Abrir menu"}
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-fill text-[15px] font-semibold text-ink-muted"
        >
          {(nome || nomeNegocio).trim().charAt(0).toUpperCase() || "M"}
          {pedidosNovos > 0 && (
            <span aria-hidden="true" className="absolute right-0 top-0 h-3 w-3 rounded-full bg-danger ring-2 ring-canvas" />
          )}
        </button>
      </header>

      <nav
        aria-label="Atalhos"
        className={`glass fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 right-[5.25rem] z-40 ${emVenda ? "hidden" : "grid"} grid-cols-5 items-center rounded-full p-1 shadow-lg shadow-black/15 ring-1 ring-line/60 lg:hidden`}
      >
        {atalhos.map((item) => {
          const isAtivo = ativo(pathname, item);
          const Icone = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isAtivo ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium ${
                isAtivo ? "bg-tab-active font-semibold text-brand-text" : "text-tab-ink"
              }`}
            >
              <Icone width={22} height={22} />
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label={pedidosNovos > 0 ? `Mais, ${SELOS["/vitrine"](pedidosNovos)} na vitrine` : "Mais"}
          className="relative flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium text-tab-ink"
        >
          <IconMore width={22} height={22} />
          <span className="max-w-full truncate px-1">Mais</span>
          {pedidosNovos > 0 && (
            <span aria-hidden="true" className="absolute right-[28%] top-1.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-canvas" />
          )}
        </button>
      </nav>

      {!emVenda && (
        <Link
          href="/vendas/novo"
          aria-label="Nova venda"
          className="bg-brand-fill fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 flex h-[60px] w-[60px] items-center justify-center rounded-full text-on-brand shadow-lg shadow-brand/35 transition active:scale-95 lg:hidden"
        >
          <IconPlus width={26} height={26} strokeWidth={2.4} />
        </Link>
      )}

      <dialog
        ref={ref}
        onClose={() => setAberto(false)}
        onClick={(e) => {
          if (e.target === ref.current) setAberto(false);
        }}
        aria-label="Menu"
        className="mb-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-[28px] bg-surface p-0 text-ink backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <div className="flex flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <Marca nomeNegocio={nomeNegocio} nome={nome} logoUrl={logoUrl} />
            <button
              onClick={() => setAberto(false)}
              aria-label="Fechar menu"
              className="rounded-md p-1 text-ink-muted hover:bg-fill hover:text-ink"
            >
              <IconX />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {NAV_DESTAQUE.map((h) => NAV.find((i) => i.href === h)!).map((item) => {
              const Icone = item.icon;
              const isAtivo = ativo(pathname, item);
              const contagem = contagemDe(item, contagens);
              const selo = contagem && SELOS[item.href] ? SELOS[item.href](contagem) : null;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setAberto(false)}
                  aria-current={isAtivo ? "page" : undefined}
                  aria-label={contagem ? `${item.label}, ${selo ?? contagem}` : undefined}
                  className={`relative flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[13px] font-medium ${
                    isAtivo ? "bg-brand-tint text-brand-text" : "bg-fill text-ink"
                  }`}
                >
                  <Icone width={22} height={22} className="text-brand-text" />
                  <span className="max-w-full truncate">{item.label}</span>
                  {contagem ? (
                    <span
                      aria-hidden="true"
                      className={`absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                        selo ? "bg-danger text-on-danger" : "bg-surface text-ink-muted"
                      }`}
                    >
                      {contagem > 99 ? "99+" : contagem}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
          <ListaNav
            pathname={pathname}
            onNavigate={() => setAberto(false)}
            contagens={contagens}
            admin={admin}
            whatsapp={whatsapp}
            sem={[...NAV_MOBILE, ...NAV_DESTAQUE]}
          />
          <PlanoLink plano={plano} pathname={pathname} onNavigate={() => setAberto(false)} />
          <ThemeToggle />
          <SignOutButton />
        </div>
      </dialog>
    </>
  );
}
