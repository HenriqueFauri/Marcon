import { Lora, Montserrat, Nunito, Playfair_Display, Poppins, Space_Grotesk } from "next/font/google";

// preload desligado: o navegador só baixa a família que a loja realmente usa
const geometrica = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-loja-geometrica", preload: false });
const amigavel = Nunito({ subsets: ["latin"], variable: "--font-loja-amigavel", preload: false });
const marcante = Montserrat({ subsets: ["latin"], variable: "--font-loja-marcante", preload: false });
const digital = Space_Grotesk({ subsets: ["latin"], variable: "--font-loja-digital", preload: false });
const classica = Lora({ subsets: ["latin"], variable: "--font-loja-classica", preload: false });
const elegante = Playfair_Display({ subsets: ["latin"], variable: "--font-loja-elegante", preload: false });

// põe as variáveis no elemento que contém a loja ou o seletor de fonte
export const VARIAVEIS_DE_FONTE = [geometrica, amigavel, marcante, digital, classica, elegante].map((f) => f.variable).join(" ");
