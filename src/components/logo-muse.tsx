// Logo oficial do Muse (arquivo da própria Meta, em public/logos). O fundo é sempre claro, como no
// ícone do app dele: no tema escuro o azul do traço perderia contraste.
const TAMANHOS = {
  // quadro das linhas (LinhaLink)
  linha: { quadro: "h-[30px] w-[30px] rounded-lg", traco: 22 },
  // ao lado do título da página
  titulo: { quadro: "h-9 w-9 rounded-[10px]", traco: 26 },
  // cartão de quem é, como o da loja em Configurações
  cartao: { quadro: "h-14 w-14 rounded-2xl", traco: 40 },
} as const;

export function LogoMuse({ tamanho = "linha" }: { tamanho?: keyof typeof TAMANHOS }) {
  const { quadro, traco } = TAMANHOS[tamanho];
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center bg-white ring-1 ring-inset ring-line ${quadro}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- vetor pequeno, não passa pelo otimizador */}
      <img src="/logos/muse.svg" alt="" width={traco} height={traco} draggable={false} />
    </span>
  );
}
