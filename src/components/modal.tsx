"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconX } from "./icons";
import { btnDanger, btnSecondary } from "./ui";

// <dialog> nativo: Esc fecha, o foco fica preso dentro e o conteúdo atrás fica inerte.
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
  folha = false,
  confirmarFechar = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  // no celular, sobe de baixo com a largura toda (como as folhas do iPhone)
  folha?: boolean;
  // quando true, pergunta antes de fechar por X, Esc ou toque fora
  confirmarFechar?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.matches(":modal")) {
      // aberto já no primeiro desenho (ex.: ?novo=1): o HTML pode chegar com o atributo open, que
      // mostra o dialog sem ser modal. Tira o atributo (sem disparar o fechar) e abre como modal.
      if (dialog.open) dialog.removeAttribute("open");
      dialog.showModal();
      // o foco fica na janela, não no X: o Safari contorna o botão mesmo no toque. Se o
      // navegador levou o foco para um campo, ele fica lá; no teclado, o Tab chega no X.
      if (!document.activeElement?.matches("input, textarea, select")) dialog.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const tentarFechar = () => {
    if (confirmarFechar) setConfirmando(true);
    else onClose();
  };

  const largura = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl" }[size];

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      // o React propaga o close de um dialog aninhado (ex.: confirmar exclusão dentro do editar)
      // até o dialog de fora; só fecha quando quem fechou foi este
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        if (confirmarFechar) {
          e.preventDefault();
          setConfirmando(true);
        }
      }}
      onClose={(e) => {
        if (e.target === ref.current) {
          setConfirmando(false);
          onClose();
        }
      }}
      onClick={(e) => {
        if (e.target === ref.current) tentarFechar();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-2rem)] ${largura} overflow-y-auto rounded-[28px] bg-surface p-0 text-ink outline-none shadow-2xl shadow-black/30 backdrop:bg-black/40 backdrop:backdrop-blur-sm ${
        folha
          ? "folha max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]"
          : ""
      }`}
    >
      {open && (
        <div className="p-5">
          {folha && <div aria-hidden="true" className="mx-auto -mt-2 mb-3 h-[5px] w-9 rounded-full bg-fill-strong sm:hidden" />}
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">{title}</h2>
              {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={tentarFechar}
              aria-label="Fechar"
              className="-mr-1 -mt-1 rounded-md p-1 text-ink-muted hover:bg-fill hover:text-ink"
            >
              <IconX />
            </button>
          </div>
          {confirmando && (
            <div className="flex flex-col gap-4 py-2">
              <div>
                <p className="text-base font-semibold text-ink">Sair sem salvar?</p>
                <p className="mt-1 text-sm text-ink-muted">O que você mudou aqui se perde.</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmando(false);
                    onClose();
                  }}
                  className={`${btnDanger} w-full sm:w-auto`}
                >
                  Sair sem salvar
                </button>
                <button type="button" onClick={() => setConfirmando(false)} className={`${btnSecondary} w-full sm:w-auto`}>
                  Continuar editando
                </button>
              </div>
            </div>
          )}
          <div hidden={confirmando}>{children}</div>
        </div>
      )}
    </dialog>
  );
}
