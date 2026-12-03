import type { ReactNode } from "react";
import { IconAleatorio, IconAmpulheta, IconBox, IconDocumento, IconFoto, IconMensagem, IconOnda, IconPlay, IconRelogio } from "@/components/icons";
import type { TipoNo } from "@/lib/fluxos";

// Ícone e cor de cada tipo de passo do fluxo (os mesmos tons dos quadrados da área WhatsApp)
export const VISUAL_NO: Record<TipoNo, { tom: string; icone: (tamanho: number) => ReactNode }> = {
  iniciar: { tom: "bg-brand text-on-brand", icone: (t) => <IconPlay width={t} height={t} /> },
  esperar: { tom: "bg-fill-strong text-ink", icone: (t) => <IconRelogio width={t} height={t} /> },
  aguardar: { tom: "bg-info-tint text-info", icone: (t) => <IconAmpulheta width={t} height={t} /> },
  aleatorio: { tom: "bg-fill-strong text-ink", icone: (t) => <IconAleatorio width={t} height={t} /> },
  texto: { tom: "bg-tile-warning text-on-tile-warning", icone: (t) => <IconMensagem width={t} height={t} /> },
  resposta: { tom: "bg-tile-warning text-on-tile-warning", icone: (t) => <IconMensagem width={t} height={t} /> },
  audio: { tom: "bg-tile-positive text-on-tile-positive", icone: (t) => <IconOnda width={t} height={t} /> },
  midia: { tom: "bg-tile-danger text-on-tile-danger", icone: (t) => <IconFoto width={t} height={t} /> },
  documento: { tom: "bg-fill-strong text-ink", icone: (t) => <IconDocumento width={t} height={t} /> },
  produto: { tom: "bg-fill-strong text-ink", icone: (t) => <IconBox width={t} height={t} /> },
};

// Ordem e textos do "Adicionar passo"
export const GRUPOS_DE_PASSOS: { titulo: string; tipos: { tipo: TipoNo; ajuda: string }[] }[] = [
  {
    titulo: "Enviar",
    tipos: [
      { tipo: "texto", ajuda: "Escreva aqui, com as variáveis da conta" },
      { tipo: "resposta", ajuda: "Uma das suas mensagens prontas" },
      { tipo: "audio", ajuda: "Sai como mensagem de voz" },
      { tipo: "midia", ajuda: "Da sua biblioteca, com legenda" },
      { tipo: "documento", ajuda: "PDF, Word, Excel e outros" },
      { tipo: "produto", ajuda: "Nome, preço e se está disponível" },
    ],
  },
  {
    titulo: "Controlar",
    tipos: [
      { tipo: "esperar", ajuda: "Um tempo fixo ou aleatório" },
      { tipo: "aguardar", ajuda: "Segue quando o cliente responde" },
      { tipo: "aleatorio", ajuda: "Divide entre caminhos" },
    ],
  },
];
