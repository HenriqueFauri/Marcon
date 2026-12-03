import { EsqueletoLista } from "@/components/esqueleto";
import { PageHeader } from "@/components/ui";
import { AbasZap } from "./abas";

export default function ZapLoading() {
  return (
    <>
      <PageHeader title="WhatsApp" />
      <AbasZap />
      <EsqueletoLista />
    </>
  );
}
