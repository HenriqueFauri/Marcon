"use client";

import { RotuloAcao } from "@/components/rotulo-acao";
import { useAction } from "@/components/use-action";
import { Field, btnSecondary, inputClass } from "@/components/ui";
import { atualizarPerfil } from "./actions";

export function PerfilForm({ nome, email }: { nome: string; email: string }) {
  const { isPending, run } = useAction();

  return (
    <form action={(formData) => run(() => atualizarPerfil(formData))} className="flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <Field label="Seu nome">
          <input name="nome" defaultValue={nome} required className={inputClass} autoComplete="name" />
        </Field>
        <Field label="Email da conta">
          <input value={email} disabled readOnly className={inputClass} />
        </Field>
      </div>
      <div>
        <button type="submit" disabled={isPending} className={`${btnSecondary} w-full sm:w-auto`}>
          <RotuloAcao pendente={isPending} ocupado="Salvando...">{"Salvar"}</RotuloAcao>
        </button>
      </div>
    </form>
  );
}
