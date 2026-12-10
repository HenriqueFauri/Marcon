// Tema em uso na aba (script da aba). Automático acompanha o WhatsApp (body.dark) ou, no Facebook, o
// sistema. O resultado vai para chrome.storage.local por site: painel, barra, pílula e paleta mudam juntos.
import { CHAVE_ESCOLHA_TEMA, chaveDoTema, lerEscolhaDeTema } from "./ajustes.ts";
import { temaEfetivo, type EscolhaTema, type Site, type Tema } from "./regras-painel.ts";

const sistemaEscuro = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

// o WhatsApp marca o escuro com body.dark; de reserva, a claridade do fundo da página
function whatsappEscuro(): boolean {
  const corpo = document.body;
  if (!corpo) return sistemaEscuro();
  if (corpo.classList.contains("dark")) return true;
  if (corpo.classList.contains("light")) return false;
  const m = getComputedStyle(corpo).backgroundColor.match(/[\d.]+/g)?.map(Number);
  if (!m || m.length < 3 || m[3] === 0) return false;
  return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 < 0.4;
}

let tema: Tema = "light";
export const temaDaAba = () => tema;

export function iniciarTema(site: Site, aoMudar: (t: Tema) => void) {
  let escolha: EscolhaTema = "auto";
  let gravado: Tema | null = null;
  const conferir = () => {
    const novo = temaEfetivo(escolha, site === "whatsapp" ? whatsappEscuro() : sistemaEscuro());
    if (novo === gravado) return;
    gravado = tema = novo;
    chrome.storage.local.set({ [chaveDoTema(site)]: novo }).catch(() => {});
    aoMudar(novo);
  };
  const ler = () =>
    lerEscolhaDeTema().then((e) => {
      escolha = e;
      conferir();
    });
  void ler();
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && mudou[CHAVE_ESCOLHA_TEMA]) void ler();
  });
  if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", conferir);
  if (typeof MutationObserver === "function" && document.body) new MutationObserver(conferir).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  // reserva: o WhatsApp pode trocar o body inteiro
  window.setInterval(conferir, 3000);
}
