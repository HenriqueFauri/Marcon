import { dataISONoFuso, deslocarMes, formatBRL, intervaloDoMes, nomeDoMes, somarDias } from "@/lib/format";
import { diasEntre, formatPct, margem, serieEvolucao, type Granularidade, type GrupoDeVendas, type VendaResumo } from "@/lib/relatorios";

// Contas e frases dos gráficos de Relatórios. Só funções puras: quem lê o banco é a página.

// R$ 1.240 (sem centavos): para frases e eixos, nunca para o número principal
export const reais = (v: number) => formatBRL(Math.round(v)).replace(/,00$/, "");

// sobra de ponto flutuante não pode virar "prejuízo R$ 0,00"
export const emCentavos = (v: number) => Math.round(v * 100) / 100 || 0;

// valor negativo nunca sai com hífen: vira "prejuízo", ou o sinal de menos
export const lucroEscrito = (v: number, formatar: (v: number) => string = formatBRL) => `${emCentavos(v) < 0 ? "prejuízo" : "lucro"} ${formatar(Math.abs(v))}`;
export const pctEscrito = (v: number) => formatPct(v).replace("-", "−");

const nomeCurtoDoMes = (mes: string) => nomeDoMes(mes).split(" ")[0].toLowerCase();

// ---------------------------------------------------------------------------
// ritmo: vendido por dia, semana ou mês e, quando o período é um mês, o acumulado contra o anterior
// ---------------------------------------------------------------------------

export interface Ritmo {
  achado: string;
  unidade: "dia" | "semana" | "mês";
  barras: { rotulo: string; titulo: string; valor: number; lucro: number }[];
  acumulado: { atual: number[]; anterior: number[]; dias: number; nome: string; nomeAnterior: string } | null;
}

const UNIDADES: Record<Granularidade, Ritmo["unidade"]> = { dia: "dia", semana: "semana", mes: "mês" };

function acumular(valores: number[]) {
  let soma = 0;
  return valores.map((v) => (soma += v));
}

export function ritmoDasVendas(vendas: VendaResumo[], de: string, ate: string, hoje: string, mes: string | null, doMesAnterior: VendaResumo[]): Ritmo | null {
  if (vendas.length === 0) return null;
  // o período em andamento vai até hoje (ou até a última venda, se alguém lançou com data futura)
  const ultima = vendas.reduce((m, v) => (v.data > m ? v.data : m), hoje);
  const fim = ultima < ate ? ultima : ate;
  const { gran, pontos } = serieEvolucao(vendas, de, fim);
  const barras = pontos.map((p) => ({ rotulo: gran === "dia" ? String(Number(p.rotulo)) : p.rotulo, titulo: p.titulo, valor: p.faturamento, lucro: p.lucro }));
  const unidade = UNIDADES[gran];

  if (mes && doMesAnterior.length > 0) {
    const anterior = deslocarMes(mes, -1);
    const i = intervaloDoMes(anterior);
    const antes = acumular(serieEvolucao(doMesAnterior, i.inicio, somarDias(i.fimExclusivo, -1)).pontos.map((p) => p.faturamento));
    const agora = acumular(barras.map((b) => b.valor));
    // mês fechado compara os totais; em andamento, os dois até o dia de hoje
    const dia = hoje >= ate ? Infinity : Math.max(diasEntre(de, hoje), 1);
    const ateODia = (v: number[]) => v[Math.min(dia, v.length) - 1];
    const diferenca = Math.round(ateODia(agora) - ateODia(antes));
    const nomeAnterior = nomeCurtoDoMes(anterior);
    return {
      unidade,
      barras,
      achado: diferenca === 0 ? `No mesmo passo de ${nomeAnterior}` : `${reais(Math.abs(diferenca))} ${diferenca > 0 ? "à frente" : "atrás"} de ${nomeAnterior}`,
      acumulado: { atual: agora, anterior: antes, dias: Math.max(diasEntre(de, ate), antes.length), nome: nomeCurtoDoMes(mes), nomeAnterior },
    };
  }
  if (barras.length < 2) return null; // um dia só: o total já está no cartão de cima
  const melhor = barras.reduce((a, b) => (b.valor > a.valor ? b : a));
  return { unidade, barras, achado: `${unidade === "semana" ? "Melhor semana" : `Melhor ${unidade}`}: ${melhor.titulo}`, acumulado: null };
}

// ---------------------------------------------------------------------------
// horário: dia da semana por faixa de 2 horas
// ---------------------------------------------------------------------------

export interface Calor {
  achado: string;
  faixas: number[]; // hora em que cada faixa começa
  celulas: number[][]; // [faixa][dia], segunda = 0
  pico: { faixa: number; dia: number };
}

export const DIAS_DA_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

// menos que isso não mostra hábito nenhum, só acaso
const MINIMO_DE_VENDAS = 15;
const MINIMO_NO_PICO = 3;

const horaNoFuso = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" });

// A venda não guarda o horário, só o dia. O horário é o do registro, então vale só para a venda
// registrada no próprio dia (a lançada depois e a importada ficam de fora).
export function calorDasVendas(vendas: VendaResumo[]): Calor | null {
  const porFaixa = Array.from({ length: 12 }, () => Array<number>(7).fill(0));
  let total = 0;
  for (const v of vendas) {
    const registro = new Date(v.created_at);
    if (dataISONoFuso(registro) !== v.data) continue;
    const dia = (new Date(`${v.data}T12:00:00Z`).getUTCDay() + 6) % 7;
    porFaixa[Math.floor(Number(horaNoFuso.format(registro)) / 2)][dia] += 1;
    total += 1;
  }
  if (total < MINIMO_DE_VENDAS) return null;
  // da primeira à última faixa com venda, com pelo menos 5 linhas para o quadro não virar uma tira
  const comVenda = porFaixa.flatMap((f, i) => (f.some((n) => n > 0) ? [i] : []));
  let primeira = comVenda[0];
  let ultima = comVenda[comVenda.length - 1];
  while (ultima - primeira < 4) {
    if (primeira > 4 || ultima === 11) primeira -= 1;
    else ultima += 1;
  }
  const celulas = porFaixa.slice(primeira, ultima + 1);
  const faixas = celulas.map((_, i) => (primeira + i) * 2);
  // empate entre horários: fica o do dia que mais vende
  const doDia = (d: number) => celulas.reduce((s, linha) => s + linha[d], 0);
  let pico = { faixa: 0, dia: 0 };
  celulas.forEach((linha, faixa) =>
    linha.forEach((n, dia) => {
      const maior = celulas[pico.faixa][pico.dia];
      if (n > maior || (n === maior && doDia(dia) > doDia(pico.dia))) pico = { faixa, dia };
    }),
  );
  if (celulas[pico.faixa][pico.dia] < MINIMO_NO_PICO) return null;
  const hora = faixas[pico.faixa];
  return { achado: `Seu pico: ${DIAS_DA_SEMANA[pico.dia].toLowerCase()}, das ${hora}h às ${hora + 2}h`, faixas, celulas, pico };
}

// ---------------------------------------------------------------------------
// partes de um todo (canal, pagamento, despesas): até 5, as menores viram "Outros"
// ---------------------------------------------------------------------------

export interface Parte {
  nome: string;
  valor: number;
  pct: number;
  margem: number | null;
  outros: boolean;
}

export function partesDe(itens: { nome: string; valor: number; lucro?: number }[], max = 5): Parte[] {
  const ordem = itens.filter((i) => i.valor > 0).sort((a, b) => b.valor - a.valor);
  const total = ordem.reduce((s, i) => s + i.valor, 0);
  const montar = (nome: string, lista: typeof ordem, outros: boolean): Parte => {
    const valor = lista.reduce((s, i) => s + i.valor, 0);
    const lucro = lista.every((i) => i.lucro !== undefined) ? lista.reduce((s, i) => s + (i.lucro ?? 0), 0) : null;
    return { nome, valor, pct: (valor / total) * 100, margem: lucro === null ? null : margem(lucro, valor), outros };
  };
  if (ordem.length <= max) return ordem.map((i) => montar(i.nome, [i], false));
  // uma categoria que já se chama "Outros" entra no mesmo balde; se ela sozinha for a maior, vem na frente
  const nomeadas = ordem.filter((i) => i.nome !== "Outros").slice(0, max - 1);
  const partes = nomeadas.map((i) => montar(i.nome, [i], false));
  const outros = montar("Outros", ordem.filter((i) => !nomeadas.includes(i)), true);
  return ordem[0].nome === "Outros" ? [outros, ...partes] : [...partes, outros];
}

export const partesDasVendas = (grupos: GrupoDeVendas[]) => partesDe(grupos.map((g) => ({ nome: g.nome, valor: g.receita, lucro: g.lucro })));

// "Pix é mais da metade e rende mais"
export function achadoDasVendas(partes: Parte[], semNome: string, campo: "canal" | "pagamento") {
  const [maior, ...resto] = partes;
  if (!maior) return "";
  if (maior.nome === semNome) return `${Math.round(maior.pct)}% sem ${campo} informado`;
  if (resto.length === 0) return `Tudo veio de ${maior.nome}`;
  const rende = resto.every((p) => (maior.margem ?? 0) > (p.margem ?? 0));
  return `${maior.nome} ${maior.pct > 50 ? "é mais da metade" : "vende mais"}${rende ? " e rende mais" : ""}`;
}

export function achadoDasDespesas(partes: Parte[]) {
  const maior = partes[0];
  if (!maior) return "";
  if (partes.length === 1) return `Tudo em ${maior.nome}`;
  return `${maior.nome} ${maior.pct > 50 ? "leva mais da metade" : "pesa mais"}`;
}

// ---------------------------------------------------------------------------
// eixo: 3 ou 4 linhas em valores redondos
// ---------------------------------------------------------------------------

export function eixo(maximo: number) {
  if (maximo <= 0) return { topo: 1, marcas: [0] };
  const bruto = maximo / 2.5;
  const casa = 10 ** Math.floor(Math.log10(bruto));
  const passo = ([1, 1.5, 2, 2.5, 5, 10].find((n) => n * casa >= bruto) ?? 10) * casa;
  const marcas = Array.from({ length: Math.floor(maximo / passo) + 1 }, (_, i) => i * passo);
  return { topo: maximo * 1.04, marcas };
}
