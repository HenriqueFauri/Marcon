import { EsqueletoLista } from "@/components/esqueleto";
import { PageHeader } from "@/components/ui";
import { AbasZap } from "../abas";

export default function Carregando() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader title="WhatsApp" />
      <AbasZap />
      <EsqueletoLista />
    </div>
  );
}
