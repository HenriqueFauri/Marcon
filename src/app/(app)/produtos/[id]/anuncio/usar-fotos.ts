"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/toaster";
import { mensagemDeErro } from "@/lib/action";
import { comprimirImagem, MAX_FOTOS_POR_ITEM, TAMANHO_ENVIO_MAX, TAMANHO_ORIGINAL_MAX } from "@/lib/imagem";
import { registrarFoto } from "../../actions";
import { baixarBlob, buscarImagem, nomeArquivo } from "./fotos-utils";

const FORMATOS_ACEITOS = ["image/jpeg", "image/png", "image/webp"];

// nomes com espaço/acento quebram a chave no storage
function nomeSeguro(nome: string) {
  const [base, ...resto] = nome.split(".").reverse();
  const ext = resto.length ? base.toLowerCase() : "jpg";
  const semExt = resto.length ? resto.reverse().join(".") : base;
  const limpo = semExt
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .slice(0, 40);
  return `${limpo || "foto"}.${ext}`;
}

// Envia fotos para um bloco do produto (gerais ou de uma variação), reduzindo cada uma no navegador.
// `total` é quantas o bloco já tem: o limite do plano conta por bloco, igual ao banco.
export function useEnviarFotos({
  produtoId,
  variacaoId,
  total,
  maxFotos,
}: {
  produtoId: string;
  variacaoId: string | null;
  total: number;
  maxFotos: number;
}) {
  const toast = useToast();
  const limitadoPeloPlano = maxFotos < MAX_FOTOS_POR_ITEM;
  const [enviando, setEnviando] = useState<{ atual: number; total: number } | null>(null);

  async function enviar(files: FileList | File[] | null) {
    if (!files || files.length === 0) return;
    const vagas = maxFotos - total;
    if (vagas <= 0) {
      toast.error(
        limitadoPeloPlano
          ? `No plano grátis cada produto tem até ${maxFotos} fotos. Assine o plano Marcon para ter até ${MAX_FOTOS_POR_ITEM}.`
          : `Este produto já tem ${maxFotos} fotos. Remova uma para adicionar outra.`,
      );
      return;
    }
    let lista = Array.from(files);
    if (lista.length > vagas) {
      const fora = lista.length - vagas;
      toast.error(`Só ${vagas === 1 ? "cabe mais 1 foto" : `cabem mais ${vagas} fotos`}. ${fora === 1 ? "1 ficou" : `${fora} ficaram`} de fora.`);
      lista = lista.slice(0, vagas);
    }
    const grandes = lista.filter((f) => f.size > TAMANHO_ORIGINAL_MAX);
    if (grandes.length)
      toast.error(grandes.length === 1 ? "1 foto acima de 30 MB foi ignorada." : `${grandes.length} fotos acima de 30 MB foram ignoradas.`);
    const validas = lista.filter((f) => f.size <= TAMANHO_ORIGINAL_MAX);
    if (!validas.length) return;

    setEnviando({ atual: 0, total: validas.length });
    let enviadas = 0;
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("não autenticado");

      for (const [i, original] of validas.entries()) {
        setEnviando({ atual: i + 1, total: validas.length });
        // reduz no navegador antes de enviar: menos espaço e envio mais rápido no celular
        const arquivo = await comprimirImagem(original);
        if (!FORMATOS_ACEITOS.includes(arquivo.type)) {
          toast.error(`"${original.name}" está num formato que não dá para enviar. Use JPEG, PNG ou WebP.`);
          continue;
        }
        if (arquivo.size > TAMANHO_ENVIO_MAX) {
          toast.error(`"${original.name}" continua grande demais mesmo reduzida. Tente outra foto.`);
          continue;
        }
        const path = `${user.id}/${produtoId}/${Date.now()}-${nomeSeguro(arquivo.name)}`;
        const { error: uploadError } = await supabase.storage.from("produto-fotos").upload(path, arquivo, {
          contentType: arquivo.type,
        });
        if (uploadError) throw uploadError;
        const r = await registrarFoto(produtoId, path, total + enviadas, variacaoId);
        if (!r.ok) {
          // não deixa o arquivo órfão no armazenamento (ex.: o banco recusou por limite)
          await supabase.storage.from("produto-fotos").remove([path]);
          throw new Error(r.error);
        }
        enviadas += 1;
      }
      if (enviadas > 0) toast.success(enviadas > 1 ? `${enviadas} fotos adicionadas.` : "Foto adicionada.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "Erro ao enviar a foto."));
    } finally {
      setEnviando(null);
    }
  }

  return { enviando, enviar };
}

// Leva as fotos para fora do app: no celular abre o compartilhamento (Facebook, WhatsApp...), no
// computador baixa os arquivos. Devolve true quando as fotos foram entregues.
export function useLevarFotos() {
  const toast = useToast();
  const [levando, setLevando] = useState(false);

  async function levar(urls: string[], nomeProduto: string): Promise<boolean> {
    setLevando(true);
    try {
      const arquivos = await Promise.all(
        urls.map(async (url, i) => {
          const blob = await buscarImagem(url);
          return new File([blob], nomeArquivo(nomeProduto, i, blob.type), { type: blob.type });
        }),
      );
      if (navigator.canShare?.({ files: arquivos })) {
        await navigator.share({ files: arquivos });
        return true;
      }
      for (const arquivo of arquivos) {
        baixarBlob(arquivo, arquivo.name);
        await new Promise((r) => setTimeout(r, 250));
      }
      toast.success(arquivos.length === 1 ? "1 foto baixada." : `${arquivos.length} fotos baixadas.`);
      return true;
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Não foi possível preparar as fotos.");
      return false;
    } finally {
      setLevando(false);
    }
  }

  return { levando, levar };
}
