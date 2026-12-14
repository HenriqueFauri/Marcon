import type { ComponentType, ReactNode, SVGProps } from "react";

// Ícones do menu (computador e celular) em dois tons: o traço em cor cheia e um preenchimento suave
// (classe "duo", opacidade em globals.css) que dá volume sem pesar. Um por rota do menu.
function Duo({ suave, children, ...props }: SVGProps<SVGSVGElement> & { suave: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      width={20}
      height={20}
      {...props}
    >
      <g className="duo" fill="currentColor" stroke="none">
        {suave}
      </g>
      {children}
    </svg>
  );
}

type P = SVGProps<SVGSVGElement>;

const Inicio = (p: P) => (
  <Duo {...p} suave={<path d="M4 10.4 12 4l8 6.4V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />}>
    <path d="M3 11 12 3.8 21 11" />
    <path d="M5.5 9.5V19A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
    <path d="M9.5 20.5V15a2.5 2.5 0 0 1 5 0v5.5" />
  </Duo>
);
const Vendas = (p: P) => (
  <Duo {...p} suave={<path d="M6 8h12l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5z" />}>
    <path d="M6 8h12l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5z" />
    <path d="M8.8 10V7a3.2 3.2 0 0 1 6.4 0v3" />
  </Duo>
);
const Clientes = (p: P) => (
  <Duo
    {...p}
    suave={
      <>
        <circle cx="9" cy="8" r="4" />
        <path d="M2.5 20a6.5 6 0 0 1 13 0z" />
      </>
    }
  >
    <circle cx="9" cy="8" r="3.6" />
    <path d="M2.8 20a6.2 5.8 0 0 1 12.4 0" />
    <path d="M16.2 4.6a3.5 3.5 0 0 1 0 6.8" />
    <path d="M18 14.6c2.1.8 3.4 2.8 3.4 5.4" />
  </Duo>
);
const Anuncios = (p: P) => (
  <Duo {...p} suave={<path d="M4 9.5h4l10-5v15l-10-5H4z" />}>
    <path d="M4 9.5h4l10-5v15l-10-5H4z" />
    <path d="M7.5 14.8 8.7 20h2.8l-1-4.5" />
    <path d="M21 10v4" />
  </Duo>
);
const Vitrine = (p: P) => (
  <Duo {...p} suave={<path d="M4.5 4h15L21 9a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />}>
    <path d="M4.5 4h15L21 9a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
    <path d="M5 12v8h14v-8" />
    <path d="M10 20v-4.5h4V20" />
  </Duo>
);
const Whatsapp = (p: P) => (
  <Duo {...p} suave={<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1z" />}>
    <path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1L3.5 20.5Z" />
    <path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1.2-1.1 1.8.9-.4 1.6c-3 .5-7.6-4-7.1-7.1l1.6-.4.9 1.8L9 9.5Z" />
  </Duo>
);
const Produtos = (p: P) => (
  <Duo {...p} suave={<path d="M12 12 3.5 7.5v9L12 21z" />}>
    <path d="M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z" />
    <path d="M3.5 7.5 12 12l8.5-4.5" />
    <path d="M12 12v9" />
    <path d="m7.7 5.3 8.6 4.5" />
  </Duo>
);
const Fornecedores = (p: P) => (
  <Duo {...p} suave={<path d="M2 6h12v10H2z" />}>
    <path d="M2 6h12v10H2z" />
    <path d="M14 10h4l4 3v3h-8" />
    <circle cx="6" cy="18" r="2" />
    <circle cx="18" cy="18" r="2" />
  </Duo>
);
const Caixa = (p: P) => (
  <Duo {...p} suave={<rect x="3" y="7" width="18" height="13" rx="3" />}>
    <path d="M6 7h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h10" />
    <path d="M17 13.5h.1" />
  </Duo>
);
const Relatorios = (p: P) => (
  <Duo {...p} suave={<path d="M4 13h4v7H4zM10 5h4v15h-4zM16 9h4v11h-4z" />}>
    <path d="M4 13h4v7H4zM10 5h4v15h-4zM16 9h4v11h-4z" />
    <path d="M3 20h18" />
  </Duo>
);
const Indique = (p: P) => (
  <Duo {...p} suave={<path d="M5 12.5h14V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19z" />}>
    <rect x="3.5" y="8.5" width="17" height="4" rx="1" />
    <path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" />
    <path d="M12 8.5v12" />
    <path d="M12 8.5c-1.2-3.6-5-3.6-5-1.2 0 1.2 1.3 1.2 2.4 1.2H12Zm0 0c1.2-3.6 5-3.6 5-1.2 0 1.2-1.3 1.2-2.4 1.2H12Z" />
  </Duo>
);
const Configuracoes = (p: P) => (
  <Duo {...p} suave={<circle cx="12" cy="12" r="7" />}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </Duo>
);
const Admin = (p: P) => (
  <Duo {...p} suave={<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" />}>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
    <path d="m9 12 2 2 4-4" />
  </Duo>
);

// o botão Menu da barra do celular
export const IconeMenuCelular = (p: P) => (
  <Duo
    {...p}
    suave={
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
      </>
    }
  >
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
  </Duo>
);

export const ICONES_MENU: Record<string, ComponentType<P>> = {
  "/": Inicio,
  "/vendas": Vendas,
  "/clientes": Clientes,
  "/anuncios": Anuncios,
  "/vitrine": Vitrine,
  "/zap": Whatsapp,
  "/produtos": Produtos,
  "/fornecedores": Fornecedores,
  "/caixa": Caixa,
  "/relatorios": Relatorios,
  "/indique": Indique,
  "/configuracoes": Configuracoes,
  "/admin": Admin,
};
