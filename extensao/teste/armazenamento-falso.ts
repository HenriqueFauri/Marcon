// chrome.storage.local falso para a simulação: guarda no localStorage da página (mesma origem para o
// painel, a barra e a página da conversa) e avisa as outras páginas pelo evento "storage", como o
// chrome.storage.onChanged faz entre as páginas da extensão. Nunca entra no build da extensão.

type Ouvinte = (mudou: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => void;
const ouvintes: Ouvinte[] = [];
const PREFIXO = "chrome-falso:";

function ler(k: string): unknown {
  const v = localStorage.getItem(PREFIXO + k);
  return v === null ? undefined : JSON.parse(v);
}

window.addEventListener("storage", (e) => {
  if (!e.key?.startsWith(PREFIXO)) return;
  const k = e.key.slice(PREFIXO.length);
  const mudou = { [k]: { oldValue: e.oldValue ? JSON.parse(e.oldValue) : undefined, newValue: e.newValue ? JSON.parse(e.newValue) : undefined } };
  for (const o of ouvintes) o(mudou, "local");
});

export const armazenamentoFalso = {
  local: {
    async get(chave: string | string[]) {
      const chaves = Array.isArray(chave) ? chave : [chave];
      return Object.fromEntries(chaves.map((k) => [k, ler(k)]).filter(([, v]) => v !== undefined));
    },
    async set(valores: Record<string, unknown>) {
      for (const [k, v] of Object.entries(valores)) {
        const antes = ler(k);
        localStorage.setItem(PREFIXO + k, JSON.stringify(v));
        // a própria página também ouve (o chrome.storage avisa todas as páginas da extensão)
        for (const o of ouvintes) o({ [k]: { oldValue: antes, newValue: v } }, "local");
      }
    },
    async remove(chave: string) {
      localStorage.removeItem(PREFIXO + chave);
    },
  },
  onChanged: { addListener: (o: Ouvinte) => ouvintes.push(o) },
};
