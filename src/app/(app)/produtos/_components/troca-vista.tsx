"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconGrid, IconList } from "@/components/icons";
import { lembrarPreferencia } from "@/lib/cookie";
import { COOKIE_VISTA, type Vista } from "./vista";

const VISTAS = [
  { valor: "lista", rotulo: "Ver em lista", Icone: IconList },
  { valor: "fotos", rotulo: "Ver em fotos", Icone: IconGrid },
] as const;

// Lista ou Fotos: a escolha fica num cookie, então a tela abre sempre do jeito que a pessoa deixou.
export function TrocaVista({ vista }: { vista: Vista }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [atual, setAtual] = useOptimistic(vista);

  function trocar(v: Vista) {
    if (v === atual) return;
    lembrarPreferencia(COOKIE_VISTA, v);
    startTransition(() => {
      setAtual(v);
      router.refresh();
    });
  }

  return (
    <div role="radiogroup" aria-label="Como mostrar os produtos" className="flex h-10 shrink-0 rounded-full bg-fill p-[3px]">
      {VISTAS.map(({ valor, rotulo, Icone }) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={atual === valor}
          aria-label={rotulo}
          onClick={() => trocar(valor)}
          className={`flex w-9 items-center justify-center rounded-full transition sm:w-10 ${atual === valor ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
        >
          <Icone width={17} height={17} />
        </button>
      ))}
    </div>
  );
}
