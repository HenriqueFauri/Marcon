// Área WhatsApp (migration 0077): mensagens (respostas prontas), áudios, fotos e vídeos, documentos e
// sequências como uma lista só de itens. Usada pela extensão (lista única do painel e barra de
// favoritos) e pelo app (uso da conta, duplicar). Arquivo puro, sem import, como respostas.ts e
// midias.ts, para o app e a extensão compilarem igual. Testes em extensao/teste/itens.test.ts.

export type TipoItem = "mensagem" | "audio" | "imagem" | "video" | "documento" | "sequencia";

// filtros do painel e da área no app: fotos e vídeos ficam juntos
export type FiltroItem = "tudo" | "mensagens" | "audios" | "fotos" | "documentos" | "sequencias";

export interface Item {
  tipo: TipoItem;
  id: string;
  titulo: string;
  favorito: boolean;
  // o que mais a busca olha: texto e atalho da mensagem, nome do arquivo
  busca: string;
  atalho?: string | null;
}

export const FILTROS_ITEM: { valor: FiltroItem; rotulo: string }[] = [
  { valor: "tudo", rotulo: "Tudo" },
  { valor: "mensagens", rotulo: "Mensagens" },
  { valor: "audios", rotulo: "Áudios" },
  { valor: "fotos", rotulo: "Fotos e vídeos" },
  { valor: "documentos", rotulo: "Documentos" },
  { valor: "sequencias", rotulo: "Sequências" },
];

export const ROTULO_ITEM: Record<TipoItem, string> = {
  mensagem: "Mensagem",
  audio: "Áudio",
  imagem: "Foto",
  video: "Vídeo",
  documento: "Documento",
  sequencia: "Sequência",
};

const DO_FILTRO: Record<FiltroItem, TipoItem[] | null> = {
  tudo: null,
  mensagens: ["mensagem"],
  audios: ["audio"],
  fotos: ["imagem", "video"],
  documentos: ["documento"],
  sequencias: ["sequencia"],
};

export function tiposDoFiltro(f: FiltroItem): TipoItem[] | null {
  return DO_FILTRO[f];
}

function semAcento(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

interface RespostaBase {
  id: string;
  titulo: string;
  texto: string;
  atalho: string | null;
  favorito?: boolean | null;
}
interface MidiaBase {
  id: string;
  tipo: "imagem" | "video" | "documento" | "audio";
  titulo: string;
  nome_arquivo?: string | null;
  favorito?: boolean | null;
}
interface SequenciaBase {
  id: string;
  titulo: string;
  favorito?: boolean | null;
}

// Junta as três tabelas numa lista. Ordem: mensagens na ordem do dono, depois os arquivos (mais novos
// primeiro, como chegam do banco) e as sequências na ordem do dono.
export function juntarItens(respostas: RespostaBase[], midias: MidiaBase[], sequencias: SequenciaBase[]): Item[] {
  return [
    ...respostas.map((r) => ({ tipo: "mensagem" as const, id: r.id, titulo: r.titulo, favorito: !!r.favorito, busca: `${r.texto}\n${r.atalho ?? ""}`, atalho: r.atalho })),
    ...midias.map((m) => ({ tipo: m.tipo, id: m.id, titulo: m.titulo, favorito: !!m.favorito, busca: m.nome_arquivo ?? "" })),
    ...sequencias.map((s) => ({ tipo: "sequencia" as const, id: s.id, titulo: s.titulo, favorito: !!s.favorito, busca: "" })),
  ];
}

// Busca (cada palavra no título, no tipo ou no conteúdo, sem acento; "/pix" acha o atalho primeiro),
// filtro por tipo e "Só favoritos". A ordem da lista é mantida, com o atalho exato na frente.
export function filtrarItens<T extends Item>(lista: T[], termo: string, filtro: FiltroItem = "tudo", soFavoritos = false): T[] {
  const tipos = DO_FILTRO[filtro];
  const base = lista.filter((i) => (!tipos || tipos.includes(i.tipo)) && (!soFavoritos || i.favorito));
  const busca = semAcento(termo).trim();
  if (!busca) return base;
  const atalho = busca.replace(/^\//, "").replace(/[^a-z0-9]/g, "");
  const palavras = busca.replace(/^\//, "").split(/\s+/).filter(Boolean);
  const nota = (i: T) => {
    if (atalho && i.atalho === atalho) return 3;
    if (atalho && i.atalho?.startsWith(atalho)) return 2;
    const alvo = semAcento(`${i.titulo}\n${ROTULO_ITEM[i.tipo]}\n${i.busca}`);
    return palavras.every((p) => alvo.includes(p)) ? 1 : 0;
  };
  return base
    .map((i, k) => ({ i, k, n: nota(i) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.k - b.k)
    .map((x) => x.i);
}

// Barra de favoritos acima da caixa do WhatsApp: só o que vai direto para a conversa com um clique
// (mensagem insere o texto, foto, vídeo e documento abrem a prévia, áudio vai como voz depois da
// confirmação). Sequência fica no painel, onde o dono avança passo a passo.
export function favoritosDaBarra<T extends Item>(lista: T[], limite = 30): T[] {
  return lista.filter((i) => i.favorito && i.tipo !== "sequencia").slice(0, limite);
}

// Nome da cópia ao duplicar: "Pix (cópia)", "Pix (cópia 2)" se já existe, sem passar do limite do
// campo. Duplicar uma cópia não empilha "(cópia) (cópia)": volta ao nome de origem e numera.
export function nomeDaCopia(titulo: string, limite: number, existentes: string[] = []): string {
  const limpo = titulo.trim().replace(/\s+/g, " ");
  const base = limpo.replace(/ \(cópia(?: \d+)?\)$/, "") || limpo;
  const usados = new Set(existentes.map((t) => t.trim().replace(/\s+/g, " ").toLowerCase()));
  for (let n = 1; n < 1000; n++) {
    const sufixo = n === 1 ? " (cópia)" : ` (cópia ${n})`;
    const nome = `${base.slice(0, Math.max(1, limite - sufixo.length)).trimEnd()}${sufixo}`;
    if (!usados.has(nome.toLowerCase())) return nome;
  }
  return `${base.slice(0, Math.max(1, limite - 8)).trimEnd()} (cópia)`;
}

// Uso da conta (uso_whatsapp, migration 0077)
export interface UsoWhatsapp {
  mensagens: number;
  sequencias: number;
  audios: number;
  imagens: number;
  videos: number;
  documentos: number;
  fluxos: number;
  envios_hoje: number;
  bytes: number;
  arquivos_storage: number;
}

export function lerUsoWhatsapp(bruto: unknown): UsoWhatsapp {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const n = (k: string) => {
    const v = Number(o[k]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  return {
    mensagens: n("mensagens"),
    sequencias: n("sequencias"),
    audios: n("audios"),
    imagens: n("imagens"),
    videos: n("videos"),
    documentos: n("documentos"),
    fluxos: n("fluxos"),
    envios_hoje: n("envios_hoje"),
    bytes: n("bytes"),
    arquivos_storage: n("arquivos_storage"),
  };
}

export function totalDeArquivos(u: UsoWhatsapp): number {
  return u.audios + u.imagens + u.videos + u.documentos;
}

export function temAlgumItem(u: UsoWhatsapp): boolean {
  return u.mensagens + u.sequencias + totalDeArquivos(u) > 0;
}

// ---------------------------------------------------------------------------------------------
// Ordem mudada na tela (Organizar) até o servidor devolver a lista nova. Vale só para a lista de
// onde saiu (mesma assinatura): quando a lista do servidor muda (reordenou, criou, duplicou, apagou),
// a ordem local sai e a do servidor manda. Item que não estava na ordem local vai para o fim.

export interface OrdemLocal {
  de: string;
  ids: string[];
}

export function assinaturaDaOrdem(lista: { id: string; ordem: number }[]): string {
  return lista.map((i) => `${i.id}:${i.ordem}`).join(",");
}

export function ordemVisivel<T extends { id: string; ordem: number }>(servidor: T[], local: OrdemLocal | null): T[] {
  if (!local || local.de !== assinaturaDaOrdem(servidor)) return servidor;
  const porId = new Map(servidor.map((i) => [i.id, i]));
  const naOrdem = local.ids.map((id) => porId.get(id)).filter((i): i is T => !!i);
  const vistos = new Set(local.ids);
  return [...naOrdem, ...servidor.filter((i) => !vistos.has(i.id))];
}
