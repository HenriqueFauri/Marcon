import { LarguraZap } from "./abas";

// Área WhatsApp: o que o dono usa nas conversas pela extensão do WhatsApp Web (mensagens, áudios,
// fotos e vídeos e documentos). Cada envio é um clique dele, na extensão.
export default function ZapLayout({ children }: LayoutProps<"/zap">) {
  return <LarguraZap>{children}</LarguraZap>;
}
