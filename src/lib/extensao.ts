// A extensão do Chrome ainda não está pública. Enquanto for false, a landing, os planos e os termos dizem
// "em breve" e não mostram botão de instalar. Vira true (um PR de uma linha) quando a extensão estiver na
// Chrome Web Store, ou com instalação simples testada no Staging. Aí URL_EXTENSAO aponta para a página dela.
export const EXTENSAO_PUBLICA = false;

// Endereço da extensão na Chrome Web Store. null até a publicação.
export const URL_EXTENSAO: string | null = null;
