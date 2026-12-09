import { LarguraZap } from "./abas";

// Área WhatsApp: aberta para toda conta. O plano limita a quantidade (limites_do_plano, 0088).
// O layout (app) já exige usuário logado.
export default function ZapLayout({ children }: LayoutProps<"/zap">) {
  return <LarguraZap>{children}</LarguraZap>;
}
