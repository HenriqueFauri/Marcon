// Miniaturas do Storage num <img> do painel embutido: baixa por fetch e mostra por Blob URL (o iframe
// dentro do WhatsApp pode barrar <img> de outra origem). Cache por caminho, só em memória.
// Chave do cache: bucket/path (a URL assinada muda a cada busca, o caminho não).

interface Entrada {
  promessa: Promise<string | null>;
  url: string | null;
}

export const LIMITE_CACHE = 120;
export const MAX_SIMULTANEOS = 4;

const cache = new Map<string, Entrada>(); // a ordem de inserção dá a mais antiga
let rodando = 0;
const fila: (() => void)[] = [];

function liberar() {
  rodando--;
  fila.shift()?.();
}

function vez(): Promise<void> {
  if (rodando < MAX_SIMULTANEOS) {
    rodando++;
    return Promise.resolve();
  }
  return new Promise((ok) =>
    fila.push(() => {
      rodando++;
      ok();
    }),
  );
}

async function baixar(url: string): Promise<string | null> {
  await vez();
  try {
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  } finally {
    liberar();
  }
}

function enxugar() {
  while (cache.size > LIMITE_CACHE) {
    const [chave, antiga] = cache.entries().next().value as [string, Entrada];
    cache.delete(chave);
    if (antiga.url) URL.revokeObjectURL(antiga.url);
  }
}

export function urlDaMiniatura(chave: string, url: string): Promise<string | null> {
  const guardada = cache.get(chave);
  if (guardada) return guardada.promessa;
  const entrada: Entrada = { promessa: Promise.resolve(null), url: null };
  entrada.promessa = baixar(url).then((blob) => {
    if (blob === null) {
      // falhou: a próxima busca, com URL nova, tenta de novo
      if (cache.get(chave) === entrada) cache.delete(chave);
    } else if (cache.get(chave) === entrada) entrada.url = blob;
    else URL.revokeObjectURL(blob); // saiu do cache enquanto baixava
    return blob;
  });
  cache.set(chave, entrada);
  enxugar();
  return entrada.promessa;
}

// Revoga todos os Blob URLs (pagehide do painel)
export function soltarMiniaturas() {
  for (const e of cache.values()) if (e.url) URL.revokeObjectURL(e.url);
  cache.clear();
}

export function tamanhoDoCache() {
  return cache.size;
}
