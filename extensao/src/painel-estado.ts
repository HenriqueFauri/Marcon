// O painel pergunta ao script da aba o que está à vista (conversa, sugestão, ofertas e o modo) e
// pergunta de novo quando a aba avisa que mudou.
import { pedir, type AvisoDaAba, type EstadoDaAba } from "./mensagens.ts";

let estado: EstadoDaAba | null = null;
const ouvintes = new Set<(e: EstadoDaAba | null) => void>();

export const estadoDaAba = () => estado;

export function ouvirEstado(fazer: (e: EstadoDaAba | null) => void) {
  ouvintes.add(fazer);
  fazer(estado);
}

export async function lerEstado() {
  const r = await pedir<EstadoDaAba>({ tipo: "estadoAba" });
  // sem resposta (página recarregando): fica o que havia
  if (!r.ok || !r.dados) return;
  if (JSON.stringify(r.dados) === JSON.stringify(estado)) return;
  estado = r.dados;
  for (const f of ouvintes) f(estado);
}

let iniciado = false;
export function iniciarEstado() {
  if (iniciado) return;
  iniciado = true;
  // só os recados da aba em que este quadro está
  const minhaAba = new Promise<number | undefined>((resolve) => {
    if (!chrome.tabs?.getCurrent) return resolve(undefined);
    chrome.tabs.getCurrent((t) => resolve(t?.id));
  });
  chrome.runtime.onMessage?.addListener((recado: AvisoDaAba, remetente) => {
    if (remetente.id !== chrome.runtime.id || !remetente.tab || recado.tipo !== "abaMudou") return false;
    void minhaAba.then((aba) => {
      if (aba === undefined || remetente.tab?.id === aba) void lerEstado();
    });
    return false;
  });
  window.addEventListener("focus", () => void lerEstado());
  window.addEventListener("resize", () => void lerEstado());
  // reserva, caso um recado se perca (página recarregando)
  window.setInterval(() => document.visibilityState === "visible" && void lerEstado(), 5000);
  void lerEstado();
}
