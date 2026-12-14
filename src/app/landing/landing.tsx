import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BarraTopo } from "./barra-topo";
import {
  IconBox,
  IconCheck,
  IconSparkles,
  IconWhatsapp,
} from "@/components/icons";
import { SeloEstoque } from "@/components/selo-estoque";
import { formatBRL } from "@/lib/format";
import { ANUAL_POR_MES, DIAS_DE_TESTE, MESES_GRATIS_ANUAL, PLANO_GRATIS, PLANOS } from "@/lib/planos";

// Uma landing, várias portas de entrada: a geral (raiz do site) e uma para cada
// canal, para mandar o link certo em cada grupo. Muda só o começo da conversa;
// o resto da página é o mesmo.
export type Publico = "geral" | "marketplace" | "whatsapp";

const PUBLICOS: Record<
  Publico,
  {
    titulo: string;
    descricao: string;
    selo: string;
    manchete: [string, string];
    apoio: string;
    canal: string;
  }
> = {
  geral: {
    titulo: "Marcon | O app de quem vende no Marketplace e no WhatsApp",
    descricao:
      "Estoque, custo, lucro e anúncios num lugar só. Pra quem vende no Marketplace, no WhatsApp e no Instagram e quer saber se está valendo a pena.",
    selo: "Pra quem vende no Marketplace e no WhatsApp",
    manchete: ["Você vende.", "O Marcon faz as contas."],
    apoio:
      "Estoque, custo, lucro e anúncios num app só. Pra saber, de verdade, se tá valendo a pena.",
    canal: "Marketplace",
  },
  marketplace: {
    titulo: "Marcon | Pra quem vende no Marketplace",
    descricao:
      "Saiba se tem o produto, quanto custou, até onde dá pra negociar e quanto vai lucrar antes de fechar. O app de quem revende no Facebook Marketplace.",
    selo: "Pra quem vende no Marketplace",
    manchete: ["“Ainda tá disponível?”", "Você já sabe a resposta."],
    apoio:
      "Estoque, custo e margem de cada produto. Você sabe se tem, até onde dá pra baixar o preço e quanto lucrou antes mesmo de fechar.",
    canal: "Marketplace",
  },
  whatsapp: {
    titulo: "Marcon | Pra quem vende no WhatsApp",
    descricao:
      "Registre a venda, gere o recibo pra mandar no WhatsApp e saiba o lucro de cada uma. O app de quem vende no Marketplace e no WhatsApp.",
    selo: "Pra quem vende no WhatsApp",
    manchete: ["Fechou no Zap?", "Registra em segundos."],
    apoio:
      "Manda o link da sua vitrine e o pedido chega pronto no Zap. Depois é só registrar a venda, mandar o recibo e ver o lucro de cada uma. Sem caderninho e sem planilha.",
    canal: "WhatsApp",
  },
};

export function metadataDo(publico: Publico): Metadata {
  const p = PUBLICOS[publico];
  return {
    title: { absolute: p.titulo },
    description: p.descricao,
  };
}

const SECOES = [
  { id: "estoque", rotulo: "Estoque" },
  { id: "vendas", rotulo: "Vendas" },
  { id: "anuncios", rotulo: "Anúncios" },
  { id: "vitrine", rotulo: "Vitrine" },
  { id: "lucro", rotulo: "Lucro" },
  { id: "planos", rotulo: "Planos" },
];

const PERGUNTAS = [
  {
    p: "Serve pra quem vende só no WhatsApp ou no Instagram?",
    r: "Serve. O Marcon é pra quem vende no Marketplace e no WhatsApp, e também serve pra quem vende no Instagram ou na OLX. Você cadastra seus canais e vê de onde veio cada venda.",
  },
  {
    p: "Já uso outro sistema. Tenho que começar do zero?",
    r: "Não. Você traz seus produtos do sistema antigo e confere tudo numa prévia antes de importar. No plano Marcon, dá pra trazer também o histórico de vendas e de caixa.",
  },
  {
    p: "O Marcon publica o anúncio por mim?",
    r: "Não. O Facebook e o WhatsApp não deixam nenhum app publicar por você. O Marcon deixa fotos, título e descrição prontos, e você só copia, cola e publica.",
  },
  {
    p: "Tem uma loja com link pra mandar pros clientes?",
    r: "Tem, no plano Marcon: a vitrine. Você escolhe os produtos, manda um link só no status e nos grupos, e o cliente vê fotos e preços, monta o pedido e ele chega pronto no seu WhatsApp. Pagamento e entrega você combina direto com ele.",
  },
  {
    p: "Quanto custa?",
    r: `Os primeiros ${DIAS_DE_TESTE} dias são grátis, com tudo liberado e sem cartão. Depois, o plano Marcon sai por ${formatBRL(PLANOS.marcon.valor)} por mês, sem fidelidade, ou ${formatBRL(PLANOS.marcon.valorAnual)} por ano (${formatBRL(ANUAL_POR_MES)} por mês). Se não quiser assinar, sua conta continua no plano grátis, com limite de vendas e produtos. Nada do que você criou é apagado.`,
  },
  {
    p: "Precisa instalar alguma coisa?",
    r: "Não. O UseMarcon abre no navegador do celular ou do computador. Se quiser, é só adicionar à tela de início: ele vira um app, com ícone e notificações.",
  },
  {
    p: "E se o cliente pagar parcelado?",
    r: "Na hora da venda você escolhe à vista ou a prazo e parcelado. As parcelas vão sozinhas pra Contas a receber e você marca como pago quando o cliente acertar.",
  },
  {
    p: "Meus dados ficam seguros?",
    r: "Cada conta só enxerga os próprios dados, com regras de acesso no próprio banco de dados. Excluir um produto ou cliente nunca apaga o histórico financeiro.",
  },
];

function Icone({ tamanho, brilho = false }: { tamanho: number; brilho?: boolean }) {
  const id = brilho ? "grande" : "pequeno";
  return (
    <svg viewBox="0 0 512 512" width={tamanho} height={tamanho} role="img" aria-label="Marcon" className="shrink-0">
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e5794a" />
          <stop offset=".55" stopColor="#d45f30" />
          <stop offset="1" stopColor="#d45f30" />
        </linearGradient>
        <linearGradient id={`b-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".45" />
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={brilho ? `url(#g-${id})` : "#d45f30"} />
      {brilho && <rect x="3" y="3" width="506" height="506" rx="113" fill={`url(#b-${id})`} />}
      <path
        transform="translate(127.9 355.4)"
        fill="#fff"
        d="M20.72 0V-198.8H77.5L128.13 -54.04L178.64 -198.8H235.42V0H192.86V-128.8L146.1 -0.5H109.87L63.28 -128.8V0Z"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Moldura dos mockups
// ---------------------------------------------------------------------------

// As telas copiam o app de verdade, mas são figuras: ficam levemente giradas,
// flutuando, e não respondem a toque nem a seleção.
function Cena({ giro, className = "", children }: { giro: number; className?: string; children: ReactNode }) {
  return (
    <div aria-hidden="true" className={`flutuar pointer-events-none relative select-none ${className}`}>
      {/* inclinada só no computador: no celular o giro cortava a tela */}
      <div className="lg:rotate-(--giro)" style={{ "--giro": `${giro}deg` } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

function Tela({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[34px] bg-canvas p-3.5 text-left shadow-[0_40px_70px_-30px_rgba(0,0,0,0.35),0_12px_24px_-16px_rgba(0,0,0,0.2),inset_0_0_0_0.5px_var(--line)]">
      {children}
    </div>
  );
}

// Notificação no formato da que o app manda (título e linha de dados).
function Notificacao({ titulo, corpo, quando = "agora" }: { titulo: string; corpo: string; quando?: string }) {
  return (
    <div className="hairline glass flex items-start gap-3 rounded-[22px] px-3.5 py-3 text-left shadow-[0_24px_40px_-18px_rgba(0,0,0,0.35)]">
      <Icone tamanho={36} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[14px] font-semibold text-ink">{titulo}</span>
          <span className="shrink-0 text-[12px] text-ink-muted">{quando}</span>
        </span>
        <span className="text-[13px] leading-snug text-ink-2">{corpo}</span>
      </span>
    </div>
  );
}

// No computador o aviso flutua por cima da tela; no celular fica embaixo dela, sem cobrir nada.
function Flutuante({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={`flutuar flutuar-atrasado pointer-events-none relative mt-3.5 w-full select-none lg:absolute lg:z-10 lg:mt-0 lg:w-[290px] ${className}`}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pedaços das telas, iguais aos do app
// ---------------------------------------------------------------------------

function Cartao({ titulo, acao, children }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode }) {
  return (
    <div className="hairline rounded-3xl bg-surface p-4">
      {(titulo || acao) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {titulo && <p className="text-[16px] font-semibold tracking-tight text-ink">{titulo}</p>}
          {acao}
        </div>
      )}
      {children}
    </div>
  );
}

// Mesmo cartão de vendas do Início do app (estilo .cartao-vivo do globals.css), com números de exemplo
const CURVA_EXEMPLO = "M14 104 C30 100 36 86 52 82 C68 78 74 96 90 96 C106 96 112 40 128 30 C144 20 150 70 166 84 C182 98 188 60 204 54 C220 48 226 92 242 96 C258 100 270 74 286 66";

function PainelVendas() {
  return (
    <div className="cartao-vivo vivo-calmo flex flex-col rounded-3xl p-[18px]">
      <div className="relative z-10 flex items-center justify-between gap-2">
        <p className="text-[13px] text-vivo-muted">Vendas</p>
        <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">7 dias</span>
      </div>
      <div className="relative -mx-[18px] mt-3 h-[130px]">
        <div className="vivo-grade" aria-hidden="true" />
        <svg viewBox="0 0 300 140" preserveAspectRatio="none" className="vivo-curva absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <path d={CURVA_EXEMPLO} className="vivo-fio" />
        </svg>
        <span className="vivo-ponto" style={{ left: "42.67%", top: "21.43%" }}>
          <b>R$ 412</b>
          <small>qua</small>
        </span>
      </div>
      <div className="relative z-10 pb-4 pt-2 text-center">
        <p className="text-[13px] text-vivo-ink">Vendas em 7 dias</p>
        <p className="text-[36px] font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink">R$ 1.240,00</p>
        <p className="mt-1 text-[12px] text-vivo-muted">
          11 vendas, ticket médio R$ 112,73
        </p>
      </div>
    </div>
  );
}

function LinhaResumo({ icone, tom, rotulo, valor, badge }: { icone: ReactNode; tom: string; rotulo: string; valor?: string; badge?: number }) {
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-[15px] text-ink first:border-t-0">
      <span className={`flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-lg ${tom}`}>{icone}</span>
      <span className="flex-1">{rotulo}</span>
      {badge ? (
        <span className="rounded-full bg-tile-danger px-2 text-[12px] font-semibold text-on-tile-danger">{badge}</span>
      ) : (
        valor && <span className="text-ink-muted tabular-nums">{valor}</span>
      )}
      <span className="text-ink-faint">›</span>
    </div>
  );
}

// quadro da foto quando o produto não tem uma, como no app
function SemFoto({ grande = false, tom = "bg-brand-tint text-brand-text" }: { grande?: boolean; tom?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center ${grande ? "size-14 rounded-2xl" : "size-11 rounded-xl"} ${tom}`}>
      <IconBox width={grande ? 28 : 22} height={grande ? 28 : 22} strokeWidth={1.9} />
    </span>
  );
}

function ItemCarrinho({ nome, preco }: { nome: string; preco: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <SemFoto />
        <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{nome}</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-[110px] rounded-xl border border-line bg-fill px-3 py-1.5 text-[15px] font-semibold tabular-nums text-ink">R$ {preco}</span>
        <span className="flex items-center gap-5 rounded-full bg-canvas px-3.5 py-1 text-[15px] font-semibold text-ink">
          <span>−</span>1<span>+</span>
        </span>
      </div>
    </div>
  );
}

function ProdutoNaLista({ nome, preco, lucro, estoque }: { nome: string; preco: string; lucro: string; estoque: number }) {
  return (
    <div className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
      <SemFoto grande />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="text-[15px] font-medium leading-snug text-ink">{nome}</p>
        <SeloEstoque produto={{ estoque_total: estoque, alerta_estoque_baixo: 2, unidade_medida: "un" }} />
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className="text-[15px] font-semibold text-ink">{preco}</p>
        <p className="text-[13px] text-positive">{lucro}</p>
      </div>
    </div>
  );
}

function LinhaDoCampo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-2.5 text-[15px] first:border-t-0">
      <span className="text-ink">{rotulo}</span>
      <span className="text-ink-muted">{valor} ›</span>
    </div>
  );
}

function UltimaVenda({ titulo, detalhe, total }: { titulo: string; detalhe: string; total: string }) {
  return (
    <div className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
      <SemFoto />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-snug text-ink">{titulo}</span>
        <span className="block text-[12px] text-ink-muted">{detalhe}</span>
      </span>
      <span className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-ink">{total}</span>
    </div>
  );
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-0.5 text-[10px] font-medium text-ink-muted">{rotulo}</p>
      <p className="truncate rounded-lg bg-fill px-2 py-1 text-[12px] tabular-nums text-ink">{valor}</p>
    </div>
  );
}

function ItemImportado({ nome, custo, venda, estoque }: { nome: string; custo: string; venda: string; estoque: string }) {
  return (
    <div className="flex items-start gap-2.5 border-t border-line px-3 py-2.5 first:border-t-0">
      <span className="mt-1 flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded bg-brand text-on-brand">
        <IconCheck width={11} height={11} strokeWidth={3} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="truncate rounded-lg bg-fill px-2.5 py-1 text-[13px] font-medium text-ink">{nome}</p>
        <div className="grid grid-cols-3 gap-1.5">
          <Campo rotulo="Custo (R$)" valor={custo} />
          <Campo rotulo="Venda (R$)" valor={venda} />
          <Campo rotulo="Estoque" valor={estoque} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Telas
// ---------------------------------------------------------------------------

function TelaProdutos() {
  return (
    <Tela>
      <div className="flex items-center justify-between px-1.5 pt-1">
        <p className="text-[26px] font-bold tracking-tight text-ink">Produtos</p>
        <span className="bg-botao-chapado rounded-[9px] px-3 py-1.5 text-[13px] font-semibold">+ Novo</span>
      </div>
      <div className="cartao-vivo vivo-calmo rounded-3xl p-4">
        <p className="text-[13px] text-vivo-muted">Se vender tudo que tem</p>
        <p className="text-[36px] font-bold leading-[1.1] tracking-tighter tabular-nums text-vivo-ink">R$ 6.420,00</p>
        <p className="text-[13px] text-vivo-muted">86 unidades de 24 produtos</p>
        <div className="relative z-10 mt-4 flex h-3 gap-[3px]">
          <i className="block w-[56%] rounded-full bg-ink/25" />
          <i className="block flex-1 rounded-full bg-positive" />
        </div>
        <div className="relative z-10 mt-2.5 flex justify-between gap-3 text-[13px] tabular-nums text-vivo-muted">
          <p>
            Você pagou<b className="block text-[17px] font-semibold text-vivo-ink">R$ 3.590,00</b>
          </p>
          <p className="text-right">
            Seu lucro<b className="block text-[17px] font-semibold text-positive">R$ 2.830,00</b>
          </p>
        </div>
      </div>
      <Cartao>
        <ProdutoNaLista nome="Fone KZ ZSN Pro" preco="R$ 89,90" lucro="+R$ 42,40" estoque={6} />
        <ProdutoNaLista nome="Carregador turbo 20W" preco="R$ 39,90" lucro="+R$ 21,90" estoque={2} />
        <ProdutoNaLista nome="Smartwatch D20" preco="R$ 59,90" lucro="+R$ 38,40" estoque={0} />
      </Cartao>
    </Tela>
  );
}

function TelaNovaVenda() {
  return (
    <Tela>
      <div className="flex flex-col items-center gap-0.5 pt-1">
        <span className="text-[13px] text-ink-muted">Total · 2 itens</span>
        <span className="text-[40px] font-bold leading-[1.05] tracking-tight tabular-nums text-ink">R$ 129,80</span>
        <span className="mt-1 rounded-full bg-positive-tint px-3 py-1 text-[13px] font-semibold text-positive">Lucro de R$ 64,30</span>
      </div>
      <p className="-mb-1.5 px-4 text-[12px] uppercase text-ink-muted">Carrinho · 2 itens</p>
      <Cartao>
        <ItemCarrinho nome="Fone KZ ZSN Pro" preco="89,90" />
        <ItemCarrinho nome="Carregador turbo 20W" preco="39,90" />
      </Cartao>
      <p className="-mb-1.5 px-4 text-[12px] uppercase text-ink-muted">Cliente e pagamento</p>
      <div className="hairline rounded-3xl bg-surface px-4 py-1">
        <LinhaDoCampo rotulo="Cliente" valor="Rafael Costa" />
        <div className="grid grid-cols-2 rounded-[10px] bg-fill p-0.5 text-center text-[13px] text-ink">
          <span className="rounded-lg bg-surface py-1.5 font-semibold shadow-sm">À vista</span>
          <span className="py-1.5">A prazo ou parcelado</span>
        </div>
        <div className="mt-1.5">
          <LinhaDoCampo rotulo="Forma de pagamento" valor="Pix" />
          <LinhaDoCampo rotulo="Canal de venda" valor="Marketplace" />
        </div>
      </div>
      <span className="bg-botao-chapado flex h-12 items-center justify-center rounded-[9px] text-[15px] font-semibold">
        Registrar venda · R$ 129,80
      </span>
    </Tela>
  );
}

function TelaAnuncios() {
  return (
    <Tela>
      <div className="flex items-center justify-between px-1.5 pt-1">
        <p className="text-[22px] font-bold tracking-tight text-ink">Fone KZ ZSN Pro</p>
        <span className="rounded-[9px] bg-fill px-3 py-1.5 text-[13px] font-semibold text-ink">Editar</span>
      </div>
      <Cartao titulo="Anúncio para Marketplace" acao={<span className="text-[13px] text-ink-muted">3 fotos</span>}>
        <div className="grid grid-cols-3 gap-2">
          {["bg-brand-tint text-brand-text", "bg-info-tint text-info", "bg-warning-tint text-warning"].map((tom, i) => (
            <span key={tom} className={`relative flex aspect-square items-center justify-center rounded-2xl ${tom}`}>
              <IconBox width={30} height={30} strokeWidth={1.6} />
              <span className="absolute right-1.5 top-1.5 flex size-[21px] items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                {i + 1}
              </span>
            </span>
          ))}
        </div>
        <p className="mt-3.5 text-[21px] font-semibold leading-tight tracking-tight text-ink">Fone KZ ZSN Pro Preto com Microfone</p>
        <p className="mt-1.5 text-[15px] font-semibold tabular-nums text-ink">R$ 89,90</p>
        <p className="mt-2.5 text-[15px] leading-snug text-ink-2">
          Novo, na caixa. Som limpo, microfone para chamadas e estojo de carga.
          <br />
          <br />
          Retirada ou entrega na cidade. Chama no chat.
        </p>
      </Cartao>
      <div className="hairline flex flex-col gap-2.5 rounded-3xl bg-surface p-4">
        <div className="flex justify-between gap-2 text-[13px] text-ink-muted">
          <span className="font-semibold text-positive">✓ Título</span>
          <span>Descrição</span>
          <span>Preço</span>
          <span>Fotos</span>
        </div>
        <span className="bg-botao-chapado flex justify-center rounded-[9px] py-3 text-[15px] font-semibold">Copiar descrição</span>
      </div>
    </Tela>
  );
}

function ProdutoNaVitrine({ nome, preco, tom, selo }: { nome: string; preco: string; tom: string; selo?: string }) {
  return (
    <div className="hairline overflow-hidden rounded-2xl bg-surface">
      <div className={`relative flex aspect-square items-center justify-center ${tom}`}>
        <IconBox width={24} height={24} strokeWidth={1.6} />
        {selo && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">{selo}</span>
        )}
      </div>
      <div className="p-2">
        <p className="line-clamp-2 min-h-[2.5em] text-[11px] font-medium leading-snug text-ink">{nome}</p>
        <p className="mt-0.5 text-[12px] font-semibold tabular-nums text-ink">{preco}</p>
      </div>
    </div>
  );
}

function TelaVitrine() {
  return (
    <Tela>
      <div className="-mx-3.5 -mt-3.5 overflow-hidden rounded-t-[34px]">
        <p className="bg-botao-chapado px-4 pb-1.5 pt-3 text-center text-[11px] font-medium">
          Frete grátis acima de R$ 150
        </p>
        <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
          <span className="bg-botao-chapado flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold">
            L
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold tracking-tight text-ink">Loja do Lucas</span>
            <span className="block truncate text-[11px] text-ink-muted">Eletrônicos com garantia. Entrego na cidade.</span>
          </span>
        </div>
      </div>
      <div className="rounded-xl bg-fill px-3 py-2 text-[12px] text-ink-muted">Buscar produto</div>
      <div className="flex gap-1.5 text-[11px] font-medium">
        <span className="bg-botao-chapado rounded-full px-3 py-1">Todos</span>
        <span className="rounded-full bg-fill px-3 py-1 text-ink-2">Fones</span>
        <span className="rounded-full bg-fill px-3 py-1 text-ink-2">Carregadores</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ProdutoNaVitrine nome="Fone KZ ZSN Pro com microfone" preco="R$ 89,90" tom="bg-[#e7ddd3] text-[#8a6a4f]" selo="Últimas 2" />
        <ProdutoNaVitrine nome="Carregador turbo 20W" preco="R$ 39,90" tom="bg-[#dbe6f3] text-[#4b6a8d]" />
        <ProdutoNaVitrine nome="Parafusadeira 12V Bivolt" preco="R$ 169,90" tom="bg-[#f3e3c9] text-[#9a6b1f]" />
        <ProdutoNaVitrine nome="Smartwatch D20" preco="R$ 59,90" tom="bg-[#dcebe2] text-[#3f7556]" selo="Esgotado" />
      </div>
      <div className="hairline flex items-center justify-between gap-3 rounded-2xl bg-surface px-3.5 py-2.5">
        <span>
          <span className="block text-[13px] font-semibold tabular-nums text-ink">R$ 129,80</span>
          <span className="block text-[11px] text-ink-muted">2 itens no pedido</span>
        </span>
        <span className="bg-botao-chapado rounded-full px-3.5 py-1.5 text-[12px] font-semibold">Ver pedido</span>
      </div>
    </Tela>
  );
}

function TelaImportar() {
  return (
    <Tela>
      <Cartao
        titulo={
          <span className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-tint text-[12px] font-semibold text-brand-text">
              1
            </span>
            Produtos (48)
          </span>
        }
      >
        <p className="mb-2.5 text-[12px] text-ink-muted">Você pode corrigir qualquer valor aqui antes de importar.</p>
        <div className="rounded-2xl border border-line">
          <ItemImportado nome="Parafusadeira 12V Bivolt" custo="98,00" venda="169,90" estoque="4" />
          <ItemImportado nome="Carrinho controle remoto 4x4" custo="62,00" venda="119,90" estoque="7" />
          <ItemImportado nome="Relógio smartwatch D20" custo="21,50" venda="59,90" estoque="12" />
        </div>
        <span className="bg-botao-chapado mt-3 inline-flex rounded-[9px] px-4 py-2 text-[14px] font-semibold">
          Importar 48 produtos
        </span>
      </Cartao>
    </Tela>
  );
}

function TelaInicio() {
  return (
    <Tela>
      <Cartao titulo="Lucro" acao={<span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">Mês</span>}>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-3.5">
          <div className="relative">
            <svg viewBox="0 0 120 68" fill="none" strokeWidth="11" strokeLinecap="round" className="block w-full">
              <path d="M10 62a50 50 0 01100 0" stroke="var(--fill)" />
              <path d="M10 62a50 50 0 01100 0" stroke="var(--positive)" pathLength={100} strokeDasharray="45 100" />
            </svg>
            <div className="absolute inset-x-0 bottom-0 text-center leading-none">
              <b className="text-[21px] text-ink">45%</b>
              <p className="mt-0.5 text-[11px] text-ink-muted">de margem</p>
            </div>
          </div>
          <div>
            <p className="text-[22px] font-bold tracking-tight tabular-nums text-positive">R$ 1.890,00</p>
            <div className="my-2 flex h-2 gap-[3px]">
              <i className="block w-[55%] rounded-full bg-fill" />
              <i className="block flex-1 rounded-full bg-positive" />
            </div>
            <p className="text-[12px] text-ink-muted">Custo R$ 2.290,00</p>
          </div>
        </div>
      </Cartao>
      <Cartao titulo="Precisa de atenção">
        <div className="flex flex-col gap-1.5">
          {[
            { n: 3, texto: "produtos acabando" },
            { n: 2, texto: "vencem esta semana", valor: "R$ 180,00" },
          ].map((a) => (
            <div key={a.texto} className="flex items-center gap-2.5 rounded-xl bg-fill px-3 py-2.5 text-[14px] font-semibold text-ink">
              <span className="flex min-w-6 items-center justify-center rounded-lg bg-brand text-[13px] text-on-brand">{a.n}</span>
              <span className="min-w-0 flex-1">{a.texto}</span>
              {a.valor && <span className="whitespace-nowrap tabular-nums text-ink-2">{a.valor}</span>}
              <span className="text-ink-muted">›</span>
            </div>
          ))}
        </div>
      </Cartao>
      <Cartao titulo="Últimas vendas" acao={<span className="text-[13px] font-semibold text-brand-text">Ver todas</span>}>
        <UltimaVenda titulo="Fone KZ ZSN Pro e mais 1" detalhe="Rafael Costa, hoje, 14:32" total="R$ 129,80" />
        <UltimaVenda titulo="Parafusadeira 12V Bivolt" detalhe="Venda avulsa, hoje, 11:05" total="R$ 169,90" />
      </Cartao>
    </Tela>
  );
}

// ---------------------------------------------------------------------------
// Seções
// ---------------------------------------------------------------------------

// Texto de um lado, tela do outro. Alterna o lado a cada seção no desktop;
// no celular a tela vem sempre embaixo do texto.
function Recurso({
  id,
  rotulo,
  titulo,
  texto,
  pontos,
  invertido = false,
  fundo = "bg-surface",
  flutuante,
  folga = "",
  children,
}: {
  id: string;
  rotulo: string;
  titulo: ReactNode;
  texto: string;
  pontos: string[];
  invertido?: boolean;
  fundo?: string;
  flutuante?: ReactNode;
  /** margem abaixo da tela, pro cartão flutuante que passa do pé dela */
  folga?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className={`scroll-mt-11 overflow-hidden px-5 py-20 sm:py-28 ${fundo}`}>
      <div className="mx-auto grid max-w-[1024px] items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div className={`min-w-0 ${invertido ? "lg:order-2" : ""}`}>
          <p className="text-[17px] font-semibold text-brand-text">{rotulo}</p>
          <h2 id={`${id}-titulo`} className="mt-2 text-[34px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-5xl">
            {titulo}
          </h2>
          <p className="mt-4 text-[17px] leading-[1.47] text-ink-muted sm:text-[19px]">{texto}</p>
          <ul className="mt-6 flex flex-col gap-2.5">
            {pontos.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[15px] text-ink-2 sm:text-[17px]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-text">
                  <IconCheck width={12} height={12} strokeWidth={2.6} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div className={`relative mx-auto w-full min-w-0 max-w-[380px] ${invertido ? "lg:order-1" : ""} ${folga}`}>
          <Cena giro={invertido ? -2.5 : 2.5}>{children}</Cena>
          {flutuante}
        </div>
      </div>
    </section>
  );
}

function PlanoItens({ itens }: { itens: readonly string[] }) {
  return (
    // flex-1 empurra o botão para o pé do cartão, alinhando os dois planos
    <ul className="mt-5 flex flex-1 flex-col gap-2">
      {itens.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-[15px] text-ink-2">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-text">
            <IconCheck width={12} height={12} strokeWidth={2.6} />
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Landing({ publico }: { publico: Publico }) {
  const p = PUBLICOS[publico];
  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <BarraTopo secoes={SECOES} logo={<Icone tamanho={28} />} />

      <main id="topo" className="flex flex-1 flex-col">
        <section className="relative flex flex-col items-center overflow-hidden px-5 pb-20 pt-14 text-center sm:pb-28 sm:pt-16">
          <div className="drop-shadow-[0_24px_40px_rgba(212,95,48,0.28)] drop-shadow-[0_4px_10px_rgba(0,0,0,0.12)]">
            <Icone tamanho={96} brilho />
          </div>
          <p className="mt-5 text-[17px] font-semibold tracking-tight text-brand-text">{p.selo}</p>
          <h1 className="mt-3 max-w-[980px] text-[42px] font-bold leading-[1.02] tracking-[-0.05em] sm:text-7xl lg:text-[80px]">
            {p.manchete[0]}
            <br />
            {p.manchete[1]}
          </h1>
          <p className="mt-5 max-w-[640px] text-[19px] font-medium leading-[1.4] tracking-[-0.015em] text-ink-muted sm:text-[22px]">
            {p.apoio}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
            <Link
              href="/login?modo=signup"
              className="bg-botao-chapado inline-flex items-center rounded-[9px] px-6 py-3 text-[17px] font-semibold transition active:scale-[0.98]"
            >
              Começar grátis
            </Link>
            <Link href="/login" className="text-[17px] font-medium text-brand-text hover:underline">
              Já tenho conta ›
            </Link>
          </div>
          <p className="mt-4 text-[13px] text-ink-muted">{DIAS_DE_TESTE} dias com tudo liberado, sem cartão.</p>

          <div className="relative mx-auto mt-16 w-full max-w-[400px]">
            <Cena giro={-2}>
              <Tela>
                <PainelVendas />
              </Tela>
            </Cena>
            <div className="mt-3.5 flex flex-col gap-2 lg:-mt-3 lg:-mr-24 lg:ml-24 lg:px-2">
              <Cena giro={1.5} className="flutuar-atrasado">
                <div className="flex flex-col gap-2">
                  <Notificacao titulo="Caiu mais uma! 💸" corpo={`Fone KZ ZSN Pro +1 · R$ 129,80 · lucro R$ 64,30 · ${p.canal}`} />
                  <Notificacao titulo="Mais uma pra conta 🙌" corpo="Parafusadeira 12V Bivolt · R$ 169,90 · lucro R$ 71,90" quando="11:05" />
                </div>
              </Cena>
            </div>
          </div>
        </section>

        <Recurso
          id="estoque"
          rotulo="Estoque e custo"
          fundo="bg-panel"
          titulo={
            <>
              Tem? Quanto custou?
              <br />
              Tá tudo aqui.
            </>
          }
          texto="O cliente chamou perguntando? Abre o produto e vê na hora se tem, quanto você pagou e quanto ganha em cada preço. Dá pra negociar sem medo de vender no prejuízo."
          pontos={[
            "Estoque por cor, modelo ou voltagem",
            "Custo, preço e margem de cada produto",
            "Aviso quando algo está acabando",
          ]}
          flutuante={
            <Flutuante className="hidden lg:-bottom-18 lg:-right-4 xl:-right-16 lg:block">
              <div className="hairline overflow-hidden rounded-3xl bg-surface shadow-[0_24px_40px_-18px_rgba(0,0,0,0.35)]">
                <LinhaResumo icone={<IconBox width={15} height={15} />} tom="bg-brand text-on-brand" rotulo="Repor estoque" valor="3 itens" />
              </div>
            </Flutuante>
          }
        >
          <TelaProdutos />
        </Recurso>

        <Recurso
          id="vendas"
          rotulo="Vendas"
          invertido
          titulo={
            <>
              Vendeu? Plim.
              <br />
              O lucro já aparece.
            </>
          }
          texto="Registra a venda em segundos e o Marcon faz a conta: baixa o estoque, soma no caixa e mostra o lucro, já tirando frete e embalagem. E o app avisa a cada venda."
          pontos={[
            "Pix, dinheiro, cartão ou parcelado",
            "Saiba se a venda veio do Marketplace, do WhatsApp ou do Instagram",
            "Frete, motoboy e embalagem descontados do lucro",
          ]}
          flutuante={
            <Flutuante className="lg:-left-4 xl:-left-16 lg:-top-16">
              <Notificacao titulo="Vendeu! 🎉" corpo={`Fone KZ ZSN Pro +1 · R$ 129,80 · lucro R$ 64,30 · ${p.canal}`} />
            </Flutuante>
          }
        >
          <TelaNovaVenda />
        </Recurso>

        <Recurso
          id="anuncios"
          rotulo="Anúncios"
          fundo="bg-panel"
          titulo={
            <>
              Fotos e texto prontos.
              <br />
              É só copiar e colar.
            </>
          }
          texto="Cada produto guarda as fotos e o anúncio pronto. Na hora de postar no Marketplace ou no status, você copia, cola e pronto. Deu branco? A IA escreve pra você revisar."
          pontos={[
            "Até 10 fotos por produto, pra copiar ou baixar todas",
            "Título de até 120 letras e descrição prontos pra colar",
            "IA que escreve título e descrição a partir do cadastro",
          ]}
          flutuante={
            <Flutuante className="hidden lg:-bottom-18 lg:-right-4 xl:-right-16 lg:block">
              <div className="hairline glass flex items-center gap-2.5 rounded-[22px] px-3.5 py-3 text-left shadow-[0_24px_40px_-18px_rgba(0,0,0,0.35)]">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand-text">
                  <IconSparkles width={18} height={18} />
                </span>
                <span className="text-[13px] leading-snug text-ink-2">
                  <span className="block font-semibold text-ink">Anúncio escrito</span>
                  Revise antes de usar.
                </span>
              </div>
            </Flutuante>
          }
        >
          <TelaAnuncios />
        </Recurso>

        <Recurso
          id="vitrine"
          folga="lg:mb-12"
          rotulo="Vitrine · no plano Marcon"
          invertido
          titulo={
            <>
              Mandou o link.
              <br />O pedido chega pronto.
            </>
          }
          texto="Sua loja com link pra mandar no status e nos grupos. O cliente vê fotos e preços, monta o carrinho e o pedido cai no seu WhatsApp com tudo escrito. Sem responder “ainda tem?” um por um."
          pontos={[
            "Você escolhe quais produtos aparecem",
            "Esgotado aparece marcado, sem você mexer",
            "Cupom de desconto, frete e retirada no local",
          ]}
          flutuante={
            <Flutuante className="lg:-bottom-36 lg:-left-4 xl:-left-16">
              <div className="hairline glass rounded-[22px] p-3 text-left shadow-[0_24px_40px_-18px_rgba(0,0,0,0.35)]">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25d366] text-white">
                    <IconWhatsapp width={15} height={15} />
                  </span>
                  <span className="text-[13px] font-semibold text-ink">Novo pedido</span>
                  <span className="ml-auto text-[11px] text-ink-muted">agora</span>
                </div>
                <p className="rounded-2xl rounded-tl-md bg-[#dcf8c6] px-3 py-2 text-[12px] leading-snug text-[#111]">
                  Olá! Quero fazer um pedido:
                  <br />• 1x Fone KZ ZSN Pro (Preto): R$ 89,90
                  <br />• 1x Carregador turbo 20W: R$ 39,90
                  <br />
                  Total: R$ 129,80
                </p>
              </div>
            </Flutuante>
          }
        >
          <TelaVitrine />
        </Recurso>

        <Recurso
          id="importar"
          rotulo="Importar"
          fundo="bg-panel"
          titulo={
            <>
              Já usa outro app?
              <br />
              Não começa do zero.
            </>
          }
          texto="Traga todo o seu histórico pro Marcon: produtos, vendas e caixa. Você confere tudo numa prévia, corrige o que quiser e só então importa."
          pontos={[
            "Produtos com custo, preço e estoque",
            "Histórico de vendas e de caixa, no plano Marcon",
            "Nada entra antes de você conferir",
          ]}
        >
          <TelaImportar />
        </Recurso>

        <Recurso
          id="lucro"
          rotulo="Lucro"
          invertido
          titulo={
            <>
              Tá valendo a pena?
              <br />
              Agora você sabe.
            </>
          }
          texto="O Início mostra quanto você vendeu, quanto lucrou e qual foi o melhor dia, no dia, na semana ou no mês. Tudo que entra e sai vai pro caixa sozinho."
          pontos={[
            "Lucro de cada venda e do mês inteiro",
            "Vendas por dia num gráfico, com o melhor dia em destaque",
            "Fluxo de caixa com o que entrou e o que saiu",
          ]}
        >
          <TelaInicio />
        </Recurso>

        <section aria-labelledby="quem-fez-titulo" className="px-5 py-20 sm:py-28">
          <div className="mx-auto max-w-[720px] text-center">
            <p className="text-[17px] font-semibold text-brand-text">Feito por quem também vende.</p>
            <h2 id="quem-fez-titulo" className="mt-2 text-[34px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-5xl">
              Eu vendo como você.
              <br />
              <span className="text-ink-muted">Por isso fiz o Marcon.</span>
            </h2>
            <p className="mx-auto mt-6 max-w-[600px] text-[17px] leading-[1.6] text-ink-2 sm:text-[19px]">
              Vendo no Marketplace e no WhatsApp e cansei de planilha, de caderninho e de app lotado de coisa que eu não usava.
              Cada tela do Marcon foi pensada pro jeito que a gente vende: rápido, entre uma conversa e outra.
            </p>
          </div>
        </section>

        <section aria-labelledby="app-titulo" className="px-5 py-20 text-center sm:py-28">
          <div className="mx-auto max-w-[720px]">
            <Icone tamanho={72} />
            <h2 id="app-titulo" className="mt-6 text-[34px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-5xl">
              Nada pra baixar.
              <br />
              <span className="text-ink-muted">Abre e já tá na tela de início.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-[560px] text-[17px] leading-[1.47] text-ink-muted sm:text-[19px]">
              Abre o Marcon no navegador e toca em “Adicionar à tela de início”. Ele abre em tela cheia, como um app, e avisa
              cada venda.
            </p>
            <ol className="mx-auto mt-10 grid max-w-[640px] gap-3 text-left sm:grid-cols-3">
              {["Crie sua conta", "Cadastre os produtos", "Registre a primeira venda"].map((passo, i) => (
                <li key={passo} className="hairline flex items-center gap-3 rounded-2xl bg-panel px-4 py-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-surface">
                    {i + 1}
                  </span>
                  <span className="text-[15px] font-medium">{passo}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="planos" aria-labelledby="planos-titulo" className="scroll-mt-11 bg-panel px-5 py-20 sm:py-28">
          <div className="mx-auto max-w-[880px]">
            <p className="text-center text-[17px] font-semibold text-brand-text">Planos</p>
            <h2
              id="planos-titulo"
              className="mx-auto mt-2 max-w-[640px] text-center text-[34px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-5xl"
            >
              Comece grátis.
              <br />
              Assine se fizer sentido.
            </h2>
            <p className="mx-auto mt-4 max-w-[560px] text-center text-[17px] leading-[1.47] text-ink-muted sm:text-[19px]">
              {DIAS_DE_TESTE} dias com tudo liberado, sem cartão. Depois você escolhe.
            </p>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-4">
              <div className="hairline order-2 flex flex-col rounded-3xl bg-surface p-6 sm:order-none sm:p-8">
                <h3 className="text-[19px] font-semibold tracking-tight">{PLANO_GRATIS.nome}</h3>
                <p className="mt-1 text-[15px] text-ink-muted">Pra quem está começando.</p>
                <p className="mt-5 text-[40px] font-bold tracking-[-0.04em] tabular-nums">
                  R$ 0<span className="text-[15px] font-medium tracking-normal text-ink-muted"> /mês</span>
                </p>
                <PlanoItens itens={PLANO_GRATIS.inclui} />
                <Link
                  href="/login?modo=signup"
                  className="mt-8 inline-flex items-center justify-center rounded-[9px] bg-fill px-6 py-3 text-[17px] font-medium text-ink transition hover:bg-fill-strong active:scale-[0.98]"
                >
                  Começar grátis
                </Link>
              </div>

              <div className="relative order-1 flex flex-col rounded-3xl border border-brand bg-surface p-6 shadow-[0_30px_60px_-30px_rgba(212,95,48,0.45)] sm:order-none sm:p-8">
                <span className="absolute -top-3 left-6 rounded-full bg-botao-chapado px-3 py-1 text-[12px] font-semibold sm:left-8">
                  {DIAS_DE_TESTE} dias grátis
                </span>
                <h3 className="text-[19px] font-semibold tracking-tight">{PLANOS.marcon.nome}</h3>
                <p className="mt-1 text-[15px] text-ink-muted">
                  Com vitrine pra mandar no status e nos grupos.
                </p>
                <p className="mt-5 text-[40px] font-bold tracking-[-0.04em] tabular-nums">
                  {formatBRL(PLANOS.marcon.valor)}
                  <span className="text-[15px] font-medium tracking-normal text-ink-muted"> /mês</span>
                </p>
                {/* o anual, sem chave de mensal/anual: os dois preços à vista, o anual com a conta feita */}
                <p className="mt-1 text-[15px] text-ink-muted">
                  ou <span className="font-semibold text-ink">{formatBRL(PLANOS.marcon.valorAnual)} por ano</span> ({formatBRL(ANUAL_POR_MES)} por mês):{" "}
                  {MESES_GRATIS_ANUAL}.
                </p>
                <PlanoItens itens={PLANOS.marcon.inclui} />
                <Link
                  href="/login?modo=signup"
                  className="bg-botao-chapado mt-6 inline-flex items-center justify-center rounded-[9px] px-6 py-3 text-[17px] font-semibold transition active:scale-[0.98]"
                >
                  Começar teste grátis
                </Link>
                <p className="mt-3 text-center text-[13px] text-ink-muted">Sem fidelidade. Cancele quando quiser.</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="perguntas-titulo" className="px-5 py-20 sm:py-28">
          <div className="mx-auto max-w-[720px]">
            <h2 id="perguntas-titulo" className="text-center text-[34px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-5xl">
              Perguntas frequentes
            </h2>
            <div className="hairline mt-10 overflow-hidden rounded-3xl bg-panel">
              {PERGUNTAS.map((q) => (
                <details key={q.p} className="group border-t border-line first:border-t-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-medium [&::-webkit-details-marker]:hidden">
                    {q.p}
                    <span aria-hidden="true" className="text-xl leading-none text-ink-faint transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="px-5 pb-5 text-[15px] leading-[1.5] text-ink-muted">{q.r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="cta-titulo" className="bg-panel px-5 py-24 text-center sm:py-32">
          <h2 id="cta-titulo" className="mx-auto max-w-[800px] text-[40px] font-bold leading-[1.04] tracking-[-0.045em] sm:text-6xl">
            De renda extra
            <br />
            a negócio de verdade.
          </h2>
          <p className="mx-auto mt-4 max-w-[520px] text-xl font-medium text-ink-muted">
            Comece hoje, de graça. {DIAS_DE_TESTE} dias com tudo liberado.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
            <Link
              href="/login?modo=signup"
              className="bg-botao-chapado inline-flex items-center rounded-[9px] px-6 py-3 text-[17px] font-semibold transition active:scale-[0.98]"
            >
              Começar grátis
            </Link>
            <Link href="/login" className="text-[17px] font-medium text-brand-text hover:underline">
              Já tenho conta ›
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-panel px-5 py-8 text-xs text-ink-muted">
        <div className="mx-auto flex max-w-[1024px] flex-col items-center justify-between gap-4 sm:flex-row">
          <span className="flex items-center gap-2">
            <Icone tamanho={16} />
            Marcon · O app de quem vende no Marketplace e no WhatsApp
          </span>
          <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {SECOES.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="hover:text-ink">
                {s.rotulo}
              </a>
            ))}
            <Link href="/login" className="hover:text-ink">
              Entrar
            </Link>
            <Link href="/termos" className="hover:text-ink">
              Termos
            </Link>
            <Link href="/privacidade" className="hover:text-ink">
              Privacidade
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
