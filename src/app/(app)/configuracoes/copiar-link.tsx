"use client";

import { useToast } from "@/components/toaster";
import { btnSecondary } from "@/components/ui";
import { IconLink } from "@/components/icons";

export function CopiarLink({ link }: { link: string }) {
  const toast = useToast();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Abra o Indique e copie à mão.");
    }
  }

  return (
    <button type="button" onClick={copiar} className={`${btnSecondary} w-full`}>
      <IconLink width={16} height={16} /> Copiar seu link
    </button>
  );
}
