"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconSearch } from "./icons";
import { inputClass } from "./ui";

// Busca dentro da própria tela (sem URL): lupa à esquerda e o inputClass do app. Quem usa guarda o valor.
export function CampoBusca({
  valor,
  onMudar,
  placeholder,
  rotulo,
  id,
  autoFocus,
  className = "",
}: {
  valor: string;
  onMudar: (v: string) => void;
  placeholder: string;
  rotulo?: string;
  id?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" width={16} height={16} />
      <input
        id={id}
        type="search"
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        placeholder={placeholder}
        aria-label={rotulo ?? placeholder}
        autoFocus={autoFocus}
        className={`${inputClass} pl-9`}
      />
    </div>
  );
}

// Busca que vive na URL (?q=), com um pequeno atraso pra não navegar a cada tecla.
export function SearchInput({ placeholder = "Buscar...", className = "flex-1 sm:w-80 sm:max-w-xs sm:flex-none" }: { placeholder?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [valor, setValor] = useState(searchParams.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function atualizar(novo: string) {
    setValor(novo);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (novo.trim()) params.set("q", novo.trim());
      else params.delete("q");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 250);
  }

  return (
    <CampoBusca
      valor={valor}
      onMudar={atualizar}
      placeholder={placeholder}
      autoFocus={searchParams.get("buscar") === "1"}
      className={className}
    />
  );
}
