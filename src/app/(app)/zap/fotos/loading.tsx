import { EsqueletoLista } from "@/components/esqueleto";
import { PageHeader } from "@/components/ui";

export default function Carregando() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader back={{ href: "/zap", label: "WhatsApp" }} title="Fotos e vídeos" />
      <EsqueletoLista />
    </div>
  );
}
