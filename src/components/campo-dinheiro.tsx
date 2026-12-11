"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { lerNumero } from "@/lib/numero";
import { inputClass } from "./ui";

// Campo de valor em reais que começa pelos centavos: digitar 1 mostra 0,01, 12 mostra 0,12, 1234 mostra 12,34.
// É o único jeito de digitar dinheiro no app (venda, produto, caixa, compras, vitrine).
//  * value/onChange: o texto vai e volta já formatado ("1.234,50"); quem lê o estado usa lerNumero (lib/numero.ts).
//  * defaultValue: número ou texto ("49.9", "49,90"); o campo mostra formatado.
//  * o valor inicial é lido só na montagem (e volta nele no form.reset): para trocar de registro, troque a key.
//  * name: o formulário recebe o valor limpo ("1234.50"), então o servidor não precisa saber da máscara.
const CANONICO = /^\d{1,3}(\.\d{3})*,\d{2}$/;

export function formatarValor(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// só digitar acrescenta centavos pela direita; o que já veio pronto (do banco) é só formatado
function mascara(digitado: string): string {
  const digitos = digitado.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  return digitos ? formatarValor(Number(digitos) / 100) : "";
}

function paraExibicao(texto: string | number | null | undefined): string {
  if (texto === null || texto === undefined || texto === "") return "";
  if (typeof texto === "string" && CANONICO.test(texto)) return texto;
  const n = typeof texto === "number" ? texto : lerNumero(texto);
  return n === null || !Number.isFinite(n) ? "" : formatarValor(n);
}

export function CampoDinheiro({
  name,
  value,
  defaultValue,
  onChange,
  className = inputClass,
  ...resto
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type" | "inputMode"> & {
  value?: string;
  defaultValue?: string | number | null;
  onChange?: (texto: string) => void;
}) {
  const [interno, setInterno] = useState(() => paraExibicao(defaultValue));
  const campo = useRef<HTMLInputElement>(null);
  const [inicial] = useState(() => paraExibicao(defaultValue));
  // form.reset() (formulário que limpa depois de salvar) volta ao valor inicial
  useEffect(() => {
    const form = campo.current?.form;
    if (!form) return;
    const voltar = () => setInterno(inicial);
    form.addEventListener("reset", voltar);
    return () => form.removeEventListener("reset", voltar);
  }, [inicial]);
  const exibido = value !== undefined ? paraExibicao(value) : interno;
  const numero = exibido ? lerNumero(exibido) : null;

  return (
    <>
      <input
        {...resto}
        ref={campo}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={exibido}
        // colar "49,9" ou "R$ 1.234,50" vale o número colado, não os dígitos como centavos
        onPaste={(e) => {
          const colado = lerNumero(e.clipboardData.getData("text").replace(/[R$\s]/g, ""));
          if (colado === null || colado < 0) return;
          e.preventDefault();
          const novo = formatarValor(colado);
          setInterno(novo);
          onChange?.(novo);
        }}
        onChange={(e) => {
          const novo = mascara(e.target.value);
          setInterno(novo);
          onChange?.(novo);
        }}
        className={className}
      />
      {name && <input type="hidden" name={name} value={numero === null ? "" : numero.toFixed(2)} />}
    </>
  );
}
