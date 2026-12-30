"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { CopiarEAbrirMuse } from "@/components/abrir-muse";
import { RotuloAcao } from "@/components/rotulo-acao";
import { Spinner } from "@/components/seta-link";
import { LogoMuse } from "@/components/logo-muse";
import { EmptyState, btnDanger, btnGhost, btnPrimary } from "@/components/ui";
import { gerarChaveMuse, revogarChaveMuse } from "../../produtos/muse-actions";

// Um cartão só, sempre no mesmo lugar: o que falta agora, uma frase e um botão. "Ligado" só quando o Muse já
// usou a chave: gerar a chave não conecta nada.
export function ConectarMuse({ chave, mensagemParaConectar }: { chave: { prefixo: string; ultimoUso: string | null } | null; mensagemParaConectar: string }) {
  const router = useRouter();
  const { isPending, run } = useAction();
  // só existe aqui: o servidor não devolve a chave de novo
  const [nova, setNova] = useState<string | null>(null);
  const [passo, setPasso] = useState<"convite" | "chave">("convite");
  // sem cópia automática, ou de volta ao convite, falta um jeito de seguir sem copiar de novo
  const [podeSeguir, setPodeSeguir] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const [desligando, setDesligando] = useState(false);

  // logo depois de trocar, `chave` ainda é a antiga até a tela reler: a nova não pode sumir
  const ligado = !!chave?.ultimoUso && (!nova || nova.startsWith(chave.prefixo));

  function gerar(depois: "convite" | "chave") {
    run(
      async (): Promise<ActionResult> => {
        const r = await gerarChaveMuse();
        if (!r.ok) return r;
        setNova(r.chave);
        setPasso(depois);
        setPodeSeguir(false);
        setEsperando(false);
        return { ok: true };
      },
      { onSuccess: () => router.refresh() },
    );
  }

  function desligar() {
    run(revogarChaveMuse, {
      onSuccess: () => {
        setNova(null);
        setDesligando(false);
        router.refresh();
      },
    });
  }

  let cartao: ReactNode;
  if (ligado) {
    cartao = (
      <EmptyState
        ilustracao={<Topo />}
        title="O Muse está ligado"
        description={`Último uso em ${chave?.ultimoUso}`}
        action={
          <Link href="/produtos/muse" className={btnPrimary}>
            Ver anúncios
          </Link>
        }
      />
    );
  } else if (nova && passo === "convite") {
    cartao = (
      <EmptyState
        key="convite"
        ilustracao={<Topo passo="1 de 2" />}
        title="Mande o convite"
        description="Cole na conversa com o Muse e envie. Depois volte aqui."
        action={
          <div className="flex flex-col items-stretch gap-2 sm:items-center">
            <CopiarEAbrirMuse texto={mensagemParaConectar} aviso="Convite copiado. Cole no Muse." aoCopiar={() => setPasso("chave")} aoFalhar={() => setPodeSeguir(true)} />
            {podeSeguir && (
              <button type="button" onClick={() => setPasso("chave")} className={btnGhost}>
                Já mandei o convite
              </button>
            )}
          </div>
        }
      />
    );
  } else if (nova) {
    cartao = (
      <EmptyState
        key="chave"
        ilustracao={<Topo passo="2 de 2" />}
        title="Cole a chave"
        description="No Muse, toque em Adicionar e cole em Chave da API."
        action={
          <div className="flex flex-col items-stretch gap-2 sm:items-center">
            <CopiarEAbrirMuse texto={nova} aviso="Chave copiada. Cole no Muse." aoCopiar={() => setEsperando(true)} />
            {esperando && <Esperando aoParar={() => setEsperando(false)} />}
            <button
              type="button"
              onClick={() => {
                setPodeSeguir(true);
                setPasso("convite");
              }}
              className={btnGhost}
            >
              Voltar ao convite
            </button>
          </div>
        }
      />
    );
  } else if (chave) {
    cartao = (
      <EmptyState
        ilustracao={<Topo />}
        title="Falta a chave no Muse"
        description="Já colou? É só esperar. Se perdeu, pegue outra: a antiga para de valer."
        action={
          <button type="button" onClick={() => gerar("chave")} disabled={isPending} className={btnPrimary}>
            <RotuloAcao pendente={isPending} ocupado="Preparando...">
              Pegar outra chave
            </RotuloAcao>
          </button>
        }
      />
    );
  } else {
    cartao = (
      <EmptyState
        ilustracao={<Topo />}
        title="Conecte o Muse"
        description="Ele publica seus anúncios no Marketplace."
        action={
          <button type="button" onClick={() => gerar("convite")} disabled={isPending} className={btnPrimary}>
            <RotuloAcao pendente={isPending} ocupado="Preparando...">
              Conectar
            </RotuloAcao>
          </button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-7">
      {cartao}

      {chave && (ligado || !nova) && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setDesligando(true)} className="rounded-full px-4 py-2 text-[15px] font-medium text-danger transition hover:bg-danger-tint">
            Desligar o Muse
          </button>
        </div>
      )}

      <Modal open={desligando} onClose={() => setDesligando(false)} title="Desligar o Muse?" size="sm">
        <p className="mb-4 text-[15px] text-ink-2">Ele para de ver sua fila na hora. O que já foi publicado continua no Marketplace.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDesligando(false)} className={btnGhost}>
            Cancelar
          </button>
          <button type="button" disabled={isPending} onClick={desligar} className={btnDanger}>
            <RotuloAcao pendente={isPending} ocupado="Desligando...">
              Desligar
            </RotuloAcao>
          </button>
        </div>
      </Modal>
    </div>
  );
}

function Topo({ passo }: { passo?: string }) {
  return (
    <>
      <LogoMuse tamanho="cartao" />
      {passo && <span className="mt-1 text-[13px] text-ink-muted">{passo}</span>}
    </>
  );
}

// Com o Muse aberto ao lado, a tela vira "ligado" sozinha. Para depois de dois minutos: voltar à aba também relê.
function Esperando({ aoParar }: { aoParar: () => void }) {
  const router = useRouter();
  const parar = useEffectEvent(aoParar);
  useEffect(() => {
    let vezes = 0;
    const relogio = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      if (++vezes >= 24) parar();
    }, 5000);
    return () => clearInterval(relogio);
  }, [router]);
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-1 text-[13px] text-ink-muted">
      <Spinner />
      Esperando o Muse
    </p>
  );
}
