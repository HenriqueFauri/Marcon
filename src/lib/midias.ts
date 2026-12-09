// Biblioteca de mídia (extensão do WhatsApp Web, parte 3, e área WhatsApp do app): fotos, vídeos,
// documentos e áudios que o dono anexa na conversa. Regras usadas pelo app e pela extensão
// (extensao/src/midias.ts reexporta este arquivo): sem import, para os dois lados compilarem igual.
// Os limites são os mesmos das migrations 0074 e 0077, que travam tudo de novo no banco e no Storage.

export type TipoMidia = "imagem" | "video" | "documento" | "audio";

export interface Midia {
  id: string;
  tipo: TipoMidia;
  titulo: string;
  nome_arquivo: string;
  path: string;
  mime: string;
  tamanho: number;
  duracao: number | null;
  origem: "arquivo" | "gravacao";
  resposta_id: string | null;
  favorito?: boolean;
  created_at?: string;
}

export const BUCKET_MIDIAS = "midias";
export const LIMITE_ARQUIVO = 10 * 1024 * 1024; // 10 MB por foto, documento ou áudio
export const LIMITE_VIDEO = 16 * 1024 * 1024; // 16 MB por vídeo (file_size_limit do bucket desde a 0077)
export const LIMITE_CONTA = 50 * 1024 * 1024; // 50 MB por conta
export const LIMITE_ARQUIVOS = 200; // arquivos por conta
export const LIMITE_TITULO_MIDIA = 80;
export const LIMITE_GRAVACAO_SEG = 120; // gravação na extensão: até 2 minutos

export function limiteDoTipo(tipo: TipoMidia): number {
  return tipo === "video" ? LIMITE_VIDEO : LIMITE_ARQUIVO;
}

// Tipos que o WhatsApp abre como foto, vídeo, documento ou áudio. extensão do arquivo -> mime e tipo.
// Na extensão o áudio vai como mensagem de voz: ver extensao/README.md.
export const FORMATOS: Record<string, { mime: string; tipo: TipoMidia }> = {
  jpg: { mime: "image/jpeg", tipo: "imagem" },
  png: { mime: "image/png", tipo: "imagem" },
  webp: { mime: "image/webp", tipo: "imagem" },
  mp4: { mime: "video/mp4", tipo: "video" },
  pdf: { mime: "application/pdf", tipo: "documento" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", tipo: "documento" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", tipo: "documento" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", tipo: "documento" },
  csv: { mime: "text/csv", tipo: "documento" },
  txt: { mime: "text/plain", tipo: "documento" },
  m4a: { mime: "audio/mp4", tipo: "audio" },
  mp3: { mime: "audio/mpeg", tipo: "audio" },
  ogg: { mime: "audio/ogg", tipo: "audio" },
  aac: { mime: "audio/aac", tipo: "audio" },
  amr: { mime: "audio/amr", tipo: "audio" },
};

// o que o celular e o computador costumam informar para o mesmo arquivo
const APELIDOS_EXTENSAO: Record<string, string> = { jpeg: "jpg", jfif: "jpg", opus: "ogg", oga: "ogg", m4v: "mp4" };
const APELIDOS_MIME: Record<string, string> = {
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/mp4a-latm": "m4a",
  "audio/x-mp3": "mp3",
  "audio/mp3": "mp3",
  "audio/opus": "ogg",
  "audio/x-aac": "aac",
  "audio/3gpp": "amr",
  "application/csv": "csv",
  "text/comma-separated-values": "csv",
};

// Atributo accept do campo de arquivo (o navegador do celular abre galeria, arquivos e gravações)
// .mp4: gravação do celular (vira M4A na lista de áudio; vídeo de verdade é recusado lá)
export const ACEITA_AUDIO = [".m4a", ".mp4", ".mp3", ".ogg", ".opus", ".aac", ".amr", "audio/*"].join(",");
export const ACEITA_IMAGEM_VIDEO = [".jpg", ".jpeg", ".png", ".webp", ".mp4", "image/jpeg", "image/png", "image/webp", "video/mp4"].join(",");
export const ACEITA_DOCUMENTO = [".pdf", ".docx", ".xlsx", ".pptx", ".csv", ".txt", "application/pdf"].join(",");
export const ACEITA = [ACEITA_IMAGEM_VIDEO, ACEITA_DOCUMENTO, ACEITA_AUDIO].join(",");

// Extensão canônica de um arquivo, pelo nome e pelo tipo que o navegador informa. null: não aceito.
export function formatoDoArquivo(nome: string, mimeInformado: string): string | null {
  const bruto = (nome.split(".").pop() ?? "").toLowerCase();
  const pelaExtensao = nome.includes(".") ? (APELIDOS_EXTENSAO[bruto] ?? bruto) : "";
  const mime = (mimeInformado || "").toLowerCase().split(";")[0].trim();
  if (pelaExtensao && FORMATOS[pelaExtensao]) {
    // .mp4 que o navegador diz ser áudio é áudio M4A; o resto do .mp4 só entra como vídeo
    if (pelaExtensao === "mp4" && mime.startsWith("audio/")) return "m4a";
    if (pelaExtensao === "mp4" && mime && mime !== "video/mp4") return null;
    return pelaExtensao;
  }
  if (APELIDOS_MIME[mime]) return APELIDOS_MIME[mime];
  for (const [ext, f] of Object.entries(FORMATOS)) if (f.mime === mime) return ext;
  return null;
}

// Gravação do MediaRecorder: o formato que ele grava e que o WhatsApp aceita, na ordem de
// preferência. WebM fica de fora: o WhatsApp manda como documento, não como áudio.
export const GRAVACAO_FORMATOS = [
  { mime: "audio/mp4;codecs=mp4a.40.2", ext: "m4a" },
  { mime: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
] as const;

export function formatoDeGravacao(suporta: (mime: string) => boolean): (typeof GRAVACAO_FORMATOS)[number] | null {
  return GRAVACAO_FORMATOS.find((f) => suporta(f.mime)) ?? null;
}

export function caminhoDaMidia(dono: string, id: string, ext: string): string {
  return `${dono}/${id}.${ext}`;
}

const CAMINHO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|mp4|pdf|docx|xlsx|pptx|csv|txt|m4a|mp3|ogg|aac|amr)$/;
export function caminhoValido(path: string, dono: string): boolean {
  return CAMINHO.test(path) && path.startsWith(`${dono}/`);
}

// Título a partir do nome do arquivo ("catalogo_natal-2026.pdf" -> "catalogo natal 2026")
export function tituloDoArquivo(nome: string): string {
  const sem = nome.replace(/\.[^.]+$/, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  return (sem || "Arquivo").slice(0, LIMITE_TITULO_MIDIA);
}

// Nome com que o arquivo chega na conversa: o título, sem barra nem caractere estranho, com a extensão
export function nomeParaEnvio(titulo: string, ext: string): string {
  const base = titulo
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return `${base || "arquivo"}.${ext}`;
}

export function extensaoDoCaminho(path: string): string {
  return path.split(".").pop() ?? "";
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function formatarDuracao(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const ROTULO_TIPO: Record<TipoMidia, string> = { imagem: "Foto", video: "Vídeo", documento: "Documento", audio: "Áudio" };

const ROTULO_DOCUMENTO: Record<string, string> = { pdf: "PDF", docx: "Word", xlsx: "Excel", pptx: "PowerPoint", csv: "CSV", txt: "Texto" };

// "PDF", "Word", "Vídeo": nome curto do tipo nas listas. Documento sem tipo conhecido é PDF (o único de antes).
export function rotuloDaMidia(m: { tipo: TipoMidia; mime?: string | null; path?: string | null }): string {
  if (m.tipo !== "documento") return ROTULO_TIPO[m.tipo];
  const ext = m.path ? extensaoDoCaminho(m.path) : Object.entries(FORMATOS).find(([, f]) => f.mime === m.mime)?.[0];
  return ROTULO_DOCUMENTO[ext ?? "pdf"] ?? "PDF";
}

// Linha de detalhe da lista ("PDF · 1,2 MB", "Áudio · 0:32 · gravado")
export function detalheDaMidia(m: Pick<Midia, "tipo" | "tamanho" | "duracao" | "origem"> & { mime?: string | null; path?: string | null }): string {
  const partes: string[] = [rotuloDaMidia(m)];
  if ((m.tipo === "audio" || m.tipo === "video") && m.duracao) partes.push(formatarDuracao(m.duracao));
  partes.push(formatarTamanho(m.tamanho));
  if (m.origem === "gravacao") partes.push("gravado");
  return partes.join(" · ");
}

export function semAcento(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Busca: cada palavra no título, no tipo ou no nome do arquivo, sem ligar para acento
export function filtrarMidias<T extends Pick<Midia, "titulo" | "nome_arquivo" | "tipo"> & { mime?: string | null; path?: string | null }>(lista: T[], termo: string): T[] {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return lista;
  return lista.filter((m) => {
    const alvo = semAcento(`${m.titulo} ${m.nome_arquivo} ${ROTULO_TIPO[m.tipo]} ${rotuloDaMidia(m)}`);
    return palavras.every((p) => alvo.includes(p));
  });
}

// Confere um arquivo escolhido antes de enviar. Devolve a extensão canônica ou a mensagem de erro.
// Com `tipos`, só aceita esses (ex.: a página Áudios só aceita áudio).
export function conferirArquivo(
  nome: string,
  mime: string,
  tamanho: number,
  tipos?: TipoMidia[],
): { ok: true; ext: string } | { ok: false; erro: string } {
  let ext = formatoDoArquivo(nome, mime);
  // gravação do celular chega como .mp4 sem tipo informado: numa lista só de áudio, é áudio M4A
  const soAudio = !!tipos && tipos.includes("audio") && !tipos.includes("video");
  if (ext === "mp4" && soAudio && !(mime || "").trim()) ext = "m4a";
  if (!ext || (tipos && !tipos.includes(FORMATOS[ext].tipo))) return { ok: false, erro: erroDeFormato(tipos) };
  if (tamanho <= 0) return { ok: false, erro: "O arquivo está vazio." };
  const tipo = FORMATOS[ext].tipo;
  const limite = limiteDoTipo(tipo);
  if (tamanho > limite) return { ok: false, erro: `${tipo === "video" ? "O vídeo" : "O arquivo"} passa de ${formatarTamanho(limite)}. Use um menor.` };
  return { ok: true, ext };
}

const FORMATOS_ACEITOS: Record<TipoMidia, string> = {
  imagem: "foto (JPG, PNG, WebP)",
  video: "vídeo MP4",
  documento: "documento (PDF, Word, Excel, PowerPoint, CSV, TXT)",
  audio: "áudio (M4A, MP3, OGG, OPUS, AAC, AMR)",
};

function erroDeFormato(tipos?: TipoMidia[]): string {
  const lista = (tipos ?? (["imagem", "video", "documento", "audio"] as TipoMidia[])).map((t) => FORMATOS_ACEITOS[t]);
  const texto = lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(", ")} ou ${lista[lista.length - 1]}`;
  return `Esse tipo de arquivo não vai. Use ${texto}.`;
}

// Nome do arquivo na biblioteca (também é o nome com que ele chega na conversa)
export function conferirTituloMidia(bruto: unknown): { ok: true; titulo: string } | { ok: false; erro: string } {
  const titulo = String(bruto ?? "").trim().replace(/\s+/g, " ");
  if (!titulo) return { ok: false, erro: "Dê um nome para o arquivo." };
  if (titulo.length > LIMITE_TITULO_MIDIA) return { ok: false, erro: `O nome vai até ${LIMITE_TITULO_MIDIA} letras.` };
  return { ok: true, titulo };
}

// Mensagens do gatilho preparar_midia (limite da conta, arquivo sumido, tamanho do tipo) já vêm em português
export function erroDaMidiaNoBanco(m: string): string | null {
  if (/Limite de 200|passou de 50 MB|Arquivo não encontrado|passa de 1[06] MB/.test(m)) return m;
  if (/relacionado/.test(m)) return "Mensagem não encontrada.";
  return null;
}

// Storage recusou a subida pela política do bucket: a conta chegou ao limite
export const ERRO_BIBLIOTECA_CHEIA = `A biblioteca chegou ao limite (${formatarTamanho(LIMITE_CONTA)} ou ${LIMITE_ARQUIVOS} arquivos). Apague algum arquivo antes.`;
