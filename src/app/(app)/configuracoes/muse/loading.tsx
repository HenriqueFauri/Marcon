import { EsqueletoLista } from "@/components/esqueleto";

export default function Loading() {
  return (
    <div className="mx-auto max-w-4xl">
      <EsqueletoLista linhas={3} comBusca={false} />
    </div>
  );
}
