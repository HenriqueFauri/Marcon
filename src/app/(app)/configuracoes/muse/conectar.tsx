"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { BotaoCopiar } from "@/components/botao-copiar";
import { RotuloAcao } from "@/components/rotulo-acao";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { btnDanger, btnGhost, btnPrimary, btnSmall, btnSmallNeutro } from "@/components/ui";
import { gerarChaveMuse, revogarChaveMuse } from "../../produtos/muse-actions";

// Conectar o Muse à loja: um texto para mandar no chat dele e uma chave para colar quando ele pedir.
export function ConectarMuse({
  chave,
  mensagemParaConectar,
  mensagemParaPublicar,
}: {
  chave: { prefixo: string; ultimoUso: string | null } | null;
  mensagemParaConectar: string;
  mensagemParaPublicar: string;
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  // só existe aqui: o servidor não devolve a chave de novo
  const [nova, setNova] = useState<string | null>(null);
  const [janela, setJanela] = useState<"trocar" | "desligar" | null>(null);

  function gerar() {
    run(
      async (): Promise<ActionResult> => {
        const r = await gerarChaveMuse();
        if (!r.ok) return r;
        setNova(r.chave);
        return { ok: true };
      },
      {
        onSuccess: () => {
          setJanela(null);
          router.refresh();
        },
      },
    );
  }

  function desligar() {
    run(revogarChaveMuse, {
      onSuccess: () => {
        setNova(null);
        setJanela(null);
        router.refresh();
      },
    });
  }

  return (
    <div className="flex flex-col gap-7">
      <Grupo titulo="Conectar" semPadding>
        <Passo n={1} titulo="Mande este texto pro Muse" detalhe={<Previa texto={mensagemParaConectar} />}>
          <BotaoCopiar texto={mensagemParaConectar} aviso="Texto copiado. Agora cole no Muse." />
        </Passo>
        <Passo
          n={2}
          titulo="Cole a chave quando ele pedir"
          detalhe={
            nova ? (
              <span className="block break-all font-mono text-ink">{nova}</span>
            ) : chave ? (
              `Chave ${chave.prefixo}... ${chave.ultimoUso ? `usada em ${chave.ultimoUso}` : "ainda não usada"}`
            ) : (
              "Use a tela segura do Muse, nunca o chat"
            )
          }
          extra={
            nova && (
              <>
                <p className="text-[13px] text-warning">Copie agora. Ela não aparece de novo.</p>
                <BotaoCopiar texto={nova} aviso="Chave copiada." className={`${btnPrimary} max-sm:w-full`}>
                  Copiar chave
                </BotaoCopiar>
              </>
            )
          }
        >
          {nova ? null : chave ? (
            <button type="button" onClick={() => setJanela("trocar")} className={btnSmallNeutro}>
              Trocar
            </button>
          ) : (
            <button type="button" onClick={gerar} disabled={isPending} className={`${btnSmall} bg-botao`}>
              <RotuloAcao pendente={isPending} ocupado="Gerando">
                Gerar chave
              </RotuloAcao>
            </button>
          )}
        </Passo>
      </Grupo>

      <Grupo titulo="Publicar" semPadding>
        <Passo titulo="Peça pro Muse publicar a fila" detalhe={<Previa texto={mensagemParaPublicar} />}>
          <BotaoCopiar texto={mensagemParaPublicar} aviso="Pedido copiado. Agora cole no Muse." />
        </Passo>
        <LinhaLink href="/produtos/muse" rotulo="Ver a fila" />
      </Grupo>

      {chave && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setJanela("desligar")} className="rounded-full px-4 py-2 text-[15px] font-medium text-danger transition hover:bg-danger-tint">
            Desligar acesso do Muse
          </button>
        </div>
      )}

      <Modal open={janela !== null} onClose={() => setJanela(null)} title={janela === "trocar" ? "Trocar a chave?" : "Desligar o acesso?"} size="sm">
        <p className="mb-4 text-[15px] text-ink-2">
          {janela === "trocar" ? "A chave atual para de funcionar na hora. Você vai precisar colar a nova no Muse." : "O Muse para de ver sua fila na hora. O que já foi publicado continua no Marketplace."}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setJanela(null)} className={btnGhost}>
            Cancelar
          </button>
          <button type="button" disabled={isPending} onClick={janela === "trocar" ? gerar : desligar} className={janela === "trocar" ? btnPrimary : btnDanger}>
            <RotuloAcao pendente={isPending} ocupado={janela === "trocar" ? "Trocando..." : "Desligando..."}>
              {janela === "trocar" ? "Trocar" : "Desligar"}
            </RotuloAcao>
          </button>
        </div>
      </Modal>
    </div>
  );
}

// O começo do texto, para saber o que vai colado; o botão copia inteiro
function Previa({ texto }: { texto: string }) {
  return <span className="line-clamp-2">{texto}</span>;
}

function Passo({ n, titulo, detalhe, extra, children }: { n?: number; titulo: string; detalhe: ReactNode; extra?: ReactNode; children?: ReactNode }) {
  return (
    <div className="border-t border-line px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] text-ink">
            {n && <span className="tabular-nums text-ink-muted">{n}. </span>}
            {titulo}
          </p>
          <div className="mt-0.5 text-[13px] leading-snug text-ink-muted">{detalhe}</div>
        </div>
        {children}
      </div>
      {extra && <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">{extra}</div>}
    </div>
  );
}
