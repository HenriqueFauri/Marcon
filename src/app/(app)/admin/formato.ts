// número grande sem centavos, onde três ficam lado a lado no celular
export const brlSemCentavos = (v: number) =>
  (Math.round(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function iniciais(nome: string) {
  return (
    nome
      .trim()
      .split(/[\s.@]+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "M"
  );
}

// "AAAA-MM-DD" em "dd/mm"
export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
