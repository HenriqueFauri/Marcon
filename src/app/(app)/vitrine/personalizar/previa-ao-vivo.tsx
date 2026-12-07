"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { PREVIA_DADOS, PREVIA_PRONTA, type DadosDaPrevia } from "@/lib/vitrine";

const LARGO = "(min-width: 1024px)";
const assinarLargura = (avisar: () => void) => {
  const mq = window.matchMedia(LARGO);
  mq.addEventListener("change", avisar);
  return () => mq.removeEventListener("change", avisar);
};

// A loja de verdade (/previa-da-loja) num iframe, com o que está no formulário por cima do salvo.
// Computador: moldura de celular fixa ao lado do formulário. Celular: aba "Prévia", no lugar do formulário.
// Um iframe só por vez, para não carregar a loja duas vezes.
export function PreviaAoVivo({ dados, aberta }: { dados: DadosDaPrevia; aberta: boolean }) {
  const largo = useSyncExternalStore(assinarLargura, () => window.matchMedia(LARGO).matches, () => false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const atual = useRef(dados);

  const enviar = useCallback(() => {
    iframe.current?.contentWindow?.postMessage({ tipo: PREVIA_DADOS, dados: atual.current }, window.location.origin);
  }, []);

  useEffect(() => {
    atual.current = dados;
    enviar();
  }, [dados, enviar]);

  // a loja avisa quando carregou (e de novo se recarregar); aí recebe o estado atual
  useEffect(() => {
    function receber(e: MessageEvent) {
      if (e.origin === window.location.origin && e.source === iframe.current?.contentWindow && e.data?.tipo === PREVIA_PRONTA) enviar();
    }
    window.addEventListener("message", receber);
    return () => window.removeEventListener("message", receber);
  }, [enviar]);

  const loja = <iframe ref={iframe} src="/previa-da-loja" title="Prévia da loja" className="h-full w-full border-0 bg-canvas" />;

  if (largo) {
    return (
      <aside aria-label="Prévia da loja" className="sticky top-6">
        <p className="mb-1.5 px-4 text-[13px] uppercase text-ink-muted">Prévia</p>
        <div className="h-[min(760px,calc(100dvh-7rem))] w-[390px] overflow-hidden rounded-[44px] border-[8px] border-[#1d1d1f] bg-[#1d1d1f] shadow-xl">
          <div className="h-full overflow-hidden rounded-[36px]">{loja}</div>
        </div>
        <p className="mt-1.5 px-4 text-[13px] text-ink-muted">Mostra o que ainda não foi salvo. Toque nos produtos para testar.</p>
      </aside>
    );
  }

  return aberta ? (
    <div className="hairline h-[min(720px,calc(100dvh-14rem))] overflow-hidden rounded-3xl bg-surface">{loja}</div>
  ) : null;
}
