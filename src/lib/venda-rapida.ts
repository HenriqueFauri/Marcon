// Venda rápida (extensão do WhatsApp Web, parte 5). Regras puras, sem import: usadas pela rota
// /api/extensao/venda (que valida de novo tudo que chega), pelo app (venda-form.tsx) e pela
// extensão (extensao/src/venda.ts). Encomenda fica no app.

export type TipoPagamento = "a_vista" | "a_prazo";

export interface ItemVendaRapida {
  produto_id: string;
  variacao_id: string | null;
  quantidade: number;
  preco_unitario: number;
}

export interface VendaRapida {
  chave: string; // uuid por tentativa: repetir a mesma chave devolve a mesma venda
  itens: ItemVendaRapida[];
  formaPagamentoId: string | null;
  formaNome?: string | null;
  canalId: string | null;
  canalNome?: string | null;
  clienteId: string | null;
  clienteNome: string | null; // nome livre, quando não escolheu um cliente cadastrado
  desconto?: number;
  outrosGastos?: number;
  tipoPagamento?: TipoPagamento;
  numeroParcelas?: number;
  primeiroVencimento?: string | null;
  entrada?: number;
  data?: string | null;
}

export const MAX_ITENS = 50;
export const MAX_QUANTIDADE = 100000;
export const MAX_PRECO = 10000000;
export const MAX_NOME_CLIENTE = 120;
export const MAX_NOME_OPCAO = 60;
export const MAX_PARCELAS = 60;

// O que aparece na lista enquanto a pessoa ainda não cadastrou os próprios (Configurações).
export const FORMAS_SUGERIDAS = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Transferência"];
export const CANAIS_SUGERIDOS = ["Facebook Marketplace", "OLX", "WhatsApp", "Instagram", "Mercado Livre", "Vitrine"];

// "Marketplace" cadastrado já cobre a sugestão "Facebook Marketplace" (e vice-versa).
export function sugestoesExtras(opcoes: { nome: string }[], sugestoes: readonly string[]): string[] {
  const cadastrados = new Set(opcoes.map((o) => o.nome.trim().toLowerCase()));
  return sugestoes.filter((n) => {
    const x = n.toLowerCase();
    return ![...cadastrados].some((c) => c === x || c.includes(x) || x.includes(c));
  });
}

// Campo de dinheiro: só dígitos, que entram como centavos (1 → 0,01; 12 → 0,12; 125 → 1,25).
export function mascaraDinheiro(digitado: string): string {
  const digitos = digitado.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  return digitos ? (Number(digitos) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

export function somarMeses(dataISO: string, meses: number): string {
  const [a, m, d] = dataISO.split("-").map(Number);
  const alvo = new Date(a, m - 1 + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimoDia));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
export function ehDataReal(s: string): boolean {
  if (!DATA_RE.test(s)) return false;
  const [a, m, d] = s.split("-").map(Number);
  const dt = new Date(a, m - 1, d);
  return dt.getFullYear() === a && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function hojeBrasilISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ehUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

// Preço com centavos exatos (0,1 + 0,2 vira 0,3 e não 0,30000000000000004).
export function emCentavos(valor: number): number {
  return Math.round(valor * 100);
}

export function totalDaVenda(itens: Pick<ItemVendaRapida, "quantidade" | "preco_unitario">[]): number {
  return itens.reduce((s, i) => s + i.quantidade * emCentavos(i.preco_unitario), 0) / 100;
}

// "49,90", "49.90", "1.234,56" e "R$ 10" viram número; vazio ou lixo viram NaN.
export function lerPreco(texto: string): number {
  let t = texto.replace(/[R$\s]/g, "");
  if (!t) return NaN;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Number(t);
}

export function soDigitos(texto: string | null | undefined): string {
  return (texto ?? "").replace(/\D/g, "");
}

// Sem acento e em minúsculas, para a busca de cliente achar "Joao" em "João".
export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export interface ClienteBusca {
  id: string;
  nome: string;
  telefone: string | null;
}

// Cliente pelo nome (cada palavra, sem acento) ou pelo telefone (só os dígitos, 3 ou mais).
export function filtrarClientes<T extends ClienteBusca>(clientes: T[], termo: string, limite = 8): T[] {
  const bruto = termo.trim();
  if (!bruto) return [];
  const digitos = soDigitos(bruto);
  const soNumero = digitos.length >= 3 && /^[\d\s()+.-]+$/.test(bruto);
  const palavras = semAcento(bruto).split(/\s+/).filter(Boolean);
  const achados = clientes.filter((c) => {
    if (soNumero) return soDigitos(c.telefone).includes(digitos);
    const nome = semAcento(c.nome);
    return palavras.every((p) => nome.includes(p));
  });
  return achados.slice(0, limite);
}

// Canal padrão: o que combina com a conversa à vista (WhatsApp; no Facebook, Marketplace ou
// Facebook), se existir na conta. Nunca cria canal.
export function canalPadrao<T extends { id: string; nome: string }>(canais: T[], onde: "whatsapp" | "facebook" = "whatsapp"): T | null {
  const nome = (c: T) => semAcento(c.nome).replace(/[\s-]/g, "");
  for (const alvo of onde === "facebook" ? ["marketplace", "facebook"] : ["whatsapp"]) {
    const achado = canais.find((c) => nome(c) === alvo) ?? canais.find((c) => nome(c).includes(alvo));
    if (achado) return achado;
  }
  return null;
}

// O que identifica o conteúdo da venda. Mesma assinatura = mesma tentativa (reaproveita a chave);
// mudou qualquer coisa = venda nova (chave nova), para nunca devolver uma venda diferente da tela.
export function assinaturaDaVenda(v: Omit<VendaRapida, "chave">): string {
  return JSON.stringify([
    v.itens.map((i) => [i.produto_id, i.variacao_id, i.quantidade, emCentavos(i.preco_unitario)]),
    v.formaPagamentoId,
    v.formaNome?.trim() || null,
    v.canalId,
    v.canalNome?.trim() || null,
    v.clienteId,
    v.clienteNome?.trim() || null,
    emCentavos(v.desconto ?? 0),
    emCentavos(v.outrosGastos ?? 0),
    v.tipoPagamento ?? "a_vista",
    v.tipoPagamento === "a_prazo" ? (v.numeroParcelas ?? 1) : 1,
    v.tipoPagamento === "a_prazo" ? (v.primeiroVencimento ?? null) : null,
    v.tipoPagamento === "a_prazo" ? emCentavos(v.entrada ?? 0) : 0,
    v.data ?? null,
  ]);
}

export type Validacao<T> = { ok: true; dados: T } | { ok: false; erro: string };

// Confere tudo que chega do navegador. Nada de campo extra: só o que a venda rápida usa.
export function validarVendaRapida(bruto: unknown, hoje = hojeBrasilISO()): Validacao<VendaRapida> {
  if (!bruto || typeof bruto !== "object") return { ok: false, erro: "Pedido inválido." };
  const b = bruto as Record<string, unknown>;
  if (!ehUuid(b.chave)) return { ok: false, erro: "Pedido inválido." };
  if (!Array.isArray(b.itens) || b.itens.length === 0) return { ok: false, erro: "Adicione pelo menos um produto." };
  if (b.itens.length > MAX_ITENS) return { ok: false, erro: `No máximo ${MAX_ITENS} itens por venda.` };

  const itens: ItemVendaRapida[] = [];
  for (const cru of b.itens) {
    if (!cru || typeof cru !== "object") return { ok: false, erro: "Confira os itens da venda." };
    const i = cru as Record<string, unknown>;
    if (!ehUuid(i.produto_id)) return { ok: false, erro: "Confira os itens da venda." };
    if (i.variacao_id !== null && i.variacao_id !== undefined && !ehUuid(i.variacao_id)) {
      return { ok: false, erro: "Confira os itens da venda." };
    }
    const q = i.quantidade;
    if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > MAX_QUANTIDADE) {
      return { ok: false, erro: "Confira as quantidades." };
    }
    const p = i.preco_unitario;
    if (typeof p !== "number" || !Number.isFinite(p) || p < 0 || p > MAX_PRECO) {
      return { ok: false, erro: "Confira os preços." };
    }
    itens.push({
      produto_id: i.produto_id,
      variacao_id: (i.variacao_id as string | null | undefined) ?? null,
      quantidade: q,
      preco_unitario: emCentavos(p) / 100,
    });
  }

  const idOuNull = (v: unknown): string | null | false => (v === null || v === undefined || v === "" ? null : ehUuid(v) ? v : false);
  const forma = idOuNull(b.formaPagamentoId);
  const canal = idOuNull(b.canalId);
  const cliente = idOuNull(b.clienteId);
  if (forma === false || canal === false || cliente === false) return { ok: false, erro: "Pedido inválido." };

  const textoCurto = (v: unknown, max: number, erroTipo: string, erroTam: string): Validacao<string | null> => {
    if (v === null || v === undefined) return { ok: true, dados: null };
    if (typeof v !== "string") return { ok: false, erro: erroTipo };
    const limpo = v.replace(/\s+/g, " ").trim() || null;
    if (limpo && limpo.length > max) return { ok: false, erro: erroTam };
    return { ok: true, dados: limpo };
  };

  const cNome = textoCurto(b.clienteNome, MAX_NOME_CLIENTE, "Confira o nome do cliente.", "Nome do cliente muito longo.");
  if (!cNome.ok) return cNome;
  const fNome = textoCurto(b.formaNome, MAX_NOME_OPCAO, "Confira a forma de pagamento.", "Nome da forma de pagamento muito longo.");
  if (!fNome.ok) return fNome;
  const canNome = textoCurto(b.canalNome, MAX_NOME_OPCAO, "Confira o canal de venda.", "Nome do canal muito longo.");
  if (!canNome.ok) return canNome;

  const valorNaoNeg = (v: unknown, erro: string): Validacao<number> => {
    if (v === undefined || v === null) return { ok: true, dados: 0 };
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > MAX_PRECO) return { ok: false, erro };
    return { ok: true, dados: emCentavos(v) / 100 };
  };

  const desc = valorNaoNeg(b.desconto, "Confira o desconto.");
  if (!desc.ok) return desc;
  const gastos = valorNaoNeg(b.outrosGastos, "Confira os outros gastos.");
  if (!gastos.ok) return gastos;

  const subtotalCent = Math.round(totalDaVenda(itens) * 100);
  const descCent = emCentavos(desc.dados);
  if (descCent > subtotalCent) return { ok: false, erro: "O desconto é maior que o total da venda." };
  const totalCent = subtotalCent - descCent;

  let tipoPagamento: TipoPagamento = "a_vista";
  if (b.tipoPagamento !== undefined && b.tipoPagamento !== null) {
    if (b.tipoPagamento !== "a_vista" && b.tipoPagamento !== "a_prazo") return { ok: false, erro: "Confira a forma de pagamento." };
    tipoPagamento = b.tipoPagamento;
  }

  let numeroParcelas = 1;
  let entrada = 0;
  let primeiroVencimento: string | null = null;
  if (tipoPagamento === "a_prazo") {
    if (!cliente && !cNome.dados) {
      return { ok: false, erro: "Informe o cliente: venda a prazo precisa saber de quem cobrar." };
    }
    if (b.numeroParcelas !== undefined && b.numeroParcelas !== null) {
      if (typeof b.numeroParcelas !== "number" || !Number.isInteger(b.numeroParcelas) || b.numeroParcelas < 1 || b.numeroParcelas > MAX_PARCELAS) {
        return { ok: false, erro: `Parcelas: de 1 a ${MAX_PARCELAS}.` };
      }
      numeroParcelas = b.numeroParcelas;
    }
    const ent = valorNaoNeg(b.entrada, "Confira a entrada.");
    if (!ent.ok) return ent;
    entrada = ent.dados;
    if (entrada > 0 && emCentavos(entrada) >= totalCent) {
      return { ok: false, erro: "A entrada precisa ser menor que o total. Se pagou tudo, escolha À vista." };
    }
    if (b.primeiroVencimento !== undefined && b.primeiroVencimento !== null && b.primeiroVencimento !== "") {
      if (typeof b.primeiroVencimento !== "string" || !ehDataReal(b.primeiroVencimento)) {
        return { ok: false, erro: "Confira o primeiro vencimento." };
      }
      primeiroVencimento = b.primeiroVencimento;
    }
  }

  let data: string | null = null;
  if (b.data !== undefined && b.data !== null && b.data !== "") {
    if (typeof b.data !== "string" || !ehDataReal(b.data) || b.data > hoje) {
      return { ok: false, erro: "Confira a data da venda." };
    }
    data = b.data;
  }

  return {
    ok: true,
    dados: {
      chave: b.chave,
      itens,
      formaPagamentoId: forma,
      formaNome: fNome.dados,
      canalId: canal,
      canalNome: canNome.dados,
      clienteId: cliente,
      clienteNome: cNome.dados,
      desconto: desc.dados,
      outrosGastos: gastos.dados,
      tipoPagamento,
      numeroParcelas,
      primeiroVencimento,
      entrada,
      data,
    },
  };
}

// Erros do banco em texto claro para o painel. As mensagens das funções já vêm em português.
export function erroDaVenda(bruto: string | null | undefined): string {
  const m = (bruto ?? "").trim();
  if (!m) return "Não deu para registrar a venda. Tente de novo.";
  if (/estoque insuficiente/i.test(m)) {
    return `${m.charAt(0).toUpperCase()}${m.slice(1)}. Ajuste a quantidade ou venda como encomenda pelo app.`;
  }
  if (/limite de \d+ vendas/i.test(m)) return m;
  if (/JWT|não autenticado|not authenticated/i.test(m)) return "Sua sessão acabou. Entre de novo.";
  if (/Could not find the function|registrar_venda_unica/i.test(m)) return "O Marcon está atualizando. Tente de novo em alguns minutos.";
  if (/duplicate key|unique constraint/i.test(m)) return "Essa venda já foi registrada. Confira em Vendas, no Marcon.";
  if (/relacionado/i.test(m)) return "Algum item não é desta conta. Busque o produto de novo.";
  return `${m.charAt(0).toUpperCase()}${m.slice(1)}`;
}
