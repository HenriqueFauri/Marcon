import { EsqueletoDetalhe } from "@/components/esqueleto";
import { PageHeader } from "@/components/ui";

export default function Carregando() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader back={{ href: "/zap/fluxos", label: "Fluxos" }} title="Fluxo" />
      <EsqueletoDetalhe />
    </div>
  );
}
