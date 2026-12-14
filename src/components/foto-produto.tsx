"use client";

import { useState } from "react";
import { IconBox } from "./icons";

const TAMANHOS = {
  compacta: { classe: "h-9 w-9 rounded-lg", icone: 18 },
  media: { classe: "h-11 w-11 rounded-xl", icone: 22 },
  grande: { classe: "h-16 w-16 rounded-2xl sm:h-[72px] sm:w-[72px]", icone: 28 },
  // ocupa o quadro de quem chama (capa do produto, galeria, tira de fotos)
  cheia: { classe: "h-full w-full", icone: 44 },
} as const;

const semToken = (url: string | null) => url?.split("?")[0] ?? null;

// Foto do produto (capa). Sem foto, ou se o link assinado venceu com a tela aberta há muito
// tempo, fica o ícone de caixa. `compacta` (36 px) é para listas e busca.
// Cada ida ao servidor assina a mesma foto com um link novo: enquanto o arquivo é o mesmo, a tela
// segue com o link que já carregou, senão a imagem piscaria a cada salvamento.
export function FotoProduto({
  url,
  compacta = false,
  tamanho = compacta ? "compacta" : "media",
  alt = "",
}: {
  url: string | null;
  compacta?: boolean;
  tamanho?: keyof typeof TAMANHOS;
  alt?: string;
}) {
  const [atual, setAtual] = useState(url);
  const [falhou, setFalhou] = useState(false);
  if (semToken(url) !== semToken(atual)) {
    setAtual(url);
    setFalhou(false);
  }
  const { classe, icone } = TAMANHOS[tamanho];

  // o link antigo venceu e já existe um novo: tenta com ele antes de desistir da foto
  function falha() {
    if (url && url !== atual) setAtual(url);
    else setFalhou(true);
  }

  if (!atual || falhou) {
    return (
      <span className={`flex ${classe} shrink-0 items-center justify-center bg-brand-tint text-brand-text`}>
        <IconBox width={icone} height={icone} strokeWidth={1.9} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={atual}
      src={atual}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      // a foto pode falhar antes de o React assumir a página: aí o onError não chega, então confere ao montar
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFalhou(true);
      }}
      onError={falha}
      className={`${classe} shrink-0 bg-fill object-cover`}
    />
  );
}
