"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconAlert, IconCheck, IconX } from "./icons";

type ToastTipo = "success" | "error";
interface Toast {
  id: number;
  tipo: ToastTipo;
  mensagem: string;
  desfazer?: () => void;
}

interface ToastApi {
  // com `desfazer`, o aviso ganha um botão e fica um pouco mais na tela
  success: (mensagem: string, opts?: { desfazer?: () => void }) => void;
  error: (mensagem: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const proximoId = useRef(0);
  const camada = useRef<HTMLDivElement>(null);

  // Os avisos ficam na camada de cima do navegador (popover): com uma janela aberta (dialog modal),
  // z-index não passa por cima dela e o aviso ficava escondido. Reabrir põe o aviso acima da janela.
  useEffect(() => {
    const el = camada.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (el.matches(":popover-open")) el.hidePopover();
      if (toasts.length > 0) el.showPopover();
    } catch {
      // navegador sem popover: fica o z-index de antes
    }
  }, [toasts]);

  const remover = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const mostrar = useCallback(
    (tipo: ToastTipo, mensagem: string, desfazer?: () => void) => {
      const id = ++proximoId.current;
      setToasts((prev) => [...prev.slice(-2), { id, tipo, mensagem, desfazer }]);
      setTimeout(() => remover(id), tipo === "error" || desfazer ? 6000 : 3500);
    },
    [remover],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m, opts) => mostrar("success", m, opts?.desfazer),
      error: (m) => mostrar("error", m),
    }),
    [mostrar],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        ref={camada}
        popover="manual"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 top-auto z-[60] m-0 flex h-auto w-full max-w-none flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0 px-4 lg:bottom-6 lg:items-end lg:px-6"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tipo === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-2xl border px-4 py-3 text-sm shadow-lg shadow-black/40 ${
              t.tipo === "error"
                ? "border-danger/30 bg-surface text-danger"
                : "border-positive/30 bg-surface text-positive"
            }`}
          >
            {t.tipo === "error" ? (
              <IconAlert className="mt-0.5 shrink-0" />
            ) : (
              <IconCheck className="mt-0.5 shrink-0" />
            )}
            <span className="flex-1">{t.mensagem}</span>
            {t.desfazer && (
              <button
                onClick={() => {
                  remover(t.id);
                  t.desfazer?.();
                }}
                className="-my-2 shrink-0 rounded-full px-3 py-2.5 text-sm font-semibold text-brand-text hover:bg-fill"
              >
                Desfazer
              </button>
            )}
            <button
              onClick={() => remover(t.id)}
              aria-label="Fechar aviso"
              className="-m-2 shrink-0 p-2 text-ink-muted hover:text-ink"
            >
              <IconX width={16} height={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa estar dentro de <ToastProvider>");
  return ctx;
}
