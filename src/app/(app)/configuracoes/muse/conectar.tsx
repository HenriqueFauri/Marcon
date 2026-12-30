"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { BotaoCopiar } from "@/components/botao-copiar";
import { RotuloAcao } from "@/components/rotulo-acao";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconCheck } from "@/components/icons";
import { LogoMuse } from "@/components/logo-muse";
import { btnDanger, btnGhost, btnPrimary, btnSmall, btnSmallNeutro } from "@/components/ui";
import { gerarChaveMuse, revogarChaveMuse } from "../../produtos/muse-actions";

const SITE_DO_MUSE = "https://muse.ai";

// Conectar o Muse à loja e, depois de conectado, pedir para ele publicar. "Ligado" só quando o Muse já usou a
// chave: gerar a chave não conecta nada.
export function ConectarMuse({
  chave,
  fila,
  mensagemParaConectar,
  mensagemParaPublicar,
}: {
  chave: { prefixo: string; ultimoUso: string | null } | null;
  fila: { total: number; prontos: number } | null; // null: não deu para ler
  mensagemParaConectar: string;
  mensagemParaPublicar: string;
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  // só existe aqui: o servidor não devolve a chave de novo
  const [nova, setNova] = useState<string | null>(null);
  const [copiouTexto, setCopiouTexto] = useState(false);
  const [janela, setJanela] = useState<"trocar" | "desligar" | null>(null);

  // logo depois de trocar, `chave` ainda é a antiga até a tela reler: a nova precisa continuar à vista
  const ligado = !!chave?.ultimoUso && (!nova || nova.startsWith(chave.prefixo));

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
        setCopiouTexto(false);
        setJanela(null);
        router.refresh();
      },
    });
  }

  return (
    <div className="flex flex-col gap-7">
      <Grupo semPadding>
        <div className="flex items-center gap-3 p-4">
          <LogoMuse tamanho="cartao" />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[17px] font-semibold text-ink">Muse da Meta</b>
            {ligado ? (
              <span className="block text-[13px] text-ink-muted">
                <span className="font-medium text-positive">Ligado</span> · Último uso em {chave?.ultimoUso}
              </span>
            ) : (
              <span className="block text-[13px] text-ink-muted">Publica seus anúncios no Marketplace</span>
            )}
          </span>
        </div>
        <div className="border-t border-line">
          <LinhaLink href={SITE_DO_MUSE} externo rotulo="Abrir o Muse" />
        </div>
      </Grupo>

      {ligado ? (
        <Publicar fila={fila} mensagem={mensagemParaPublicar} />
      ) : (
        <Conectar
          nova={nova}
          chave={chave}
          copiouTexto={copiouTexto}
          aoCopiarTexto={() => setCopiouTexto(true)}
          mensagem={mensagemParaConectar}
          gerando={isPending}
          aoGerar={gerar}
          aoGerarOutra={() => setJanela("trocar")}
        />
      )}

      {ligado && (
        <Grupo titulo="Chave de acesso" semPadding>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-[17px] text-ink">{chave?.prefixo}...</span>
            <button type="button" onClick={() => setJanela("trocar")} className={btnSmallNeutro}>
              Trocar
            </button>
          </div>
        </Grupo>
      )}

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

function Conectar({
  nova,
  chave,
  copiouTexto,
  aoCopiarTexto,
  mensagem,
  gerando,
  aoGerar,
  aoGerarOutra,
}: {
  nova: string | null;
  chave: { prefixo: string } | null;
  copiouTexto: boolean;
  aoCopiarTexto: () => void;
  mensagem: string;
  gerando: boolean;
  aoGerar: () => void;
  aoGerarOutra: () => void;
}) {
  // quem já tem chave passou do primeiro passo
  const mandou = copiouTexto || !!chave || !!nova;
  return (
    <Grupo titulo={`Conectar · ${mandou ? 1 : 0} de 2`} rodape="Fica ligado quando o Muse usar a chave." semPadding>
      <Passo
        feito={mandou}
        titulo="Mande o convite"
        detalhe="Cole na conversa com o Muse"
        acao={
          <BotaoCopiar texto={mensagem} aviso="Convite copiado. Agora cole no Muse." aoCopiar={aoCopiarTexto} className={mandou ? btnSmallNeutro : `${btnSmall} bg-botao`}>
            Copiar
          </BotaoCopiar>
        }
      />
      <Passo
        feito={false}
        titulo="Cole a chave"
        detalhe={nova ? "Copie agora. Ela não aparece de novo." : chave ? "Ainda não foi usada. Perdeu? Gere outra." : "Só na tela segura do Muse"}
        acao={
          nova ? null : chave ? (
            <button type="button" onClick={aoGerarOutra} className={btnSmallNeutro}>
              Gerar outra
            </button>
          ) : (
            <button type="button" onClick={aoGerar} disabled={gerando} className={mandou ? `${btnSmall} bg-botao` : btnSmallNeutro}>
              <RotuloAcao pendente={gerando} ocupado="Gerando">
                Gerar chave
              </RotuloAcao>
            </button>
          )
        }
      >
        {nova && (
          <div className="mt-3 flex flex-col gap-3">
            <p className="break-all font-mono text-[15px] text-ink">{nova}</p>
            <BotaoCopiar texto={nova} aviso="Chave copiada. Agora cole no Muse." className={`${btnPrimary} max-sm:w-full sm:self-start`}>
              Copiar chave
            </BotaoCopiar>
          </div>
        )}
      </Passo>
      {/* com a chave nova à vista, sair daqui perderia ela */}
      {chave && !nova && <LinhaLink href="/produtos/muse" rotulo="Ver a fila" />}
    </Grupo>
  );
}

function Publicar({ fila, mensagem }: { fila: { total: number; prontos: number } | null; mensagem: string }) {
  if (fila?.total === 0) {
    return (
      <Grupo titulo="Publicar" rodape="Abra o anúncio de um produto e ligue Publicar pelo Muse." semPadding>
        <LinhaLink href="/produtos" rotulo="Escolher um produto" />
        <LinhaLink href="/produtos/muse" rotulo="Fila" detalhe="Vazia" />
      </Grupo>
    );
  }
  const parado = fila?.prontos === 0;
  return (
    <Grupo titulo="Publicar" rodape={parado ? "Falta completar os anúncios da fila antes de publicar." : "O Muse confirma com você antes de publicar."} semPadding>
      <LinhaLink href="/produtos/muse" rotulo="Fila" detalhe={fila ? (fila.total === 1 ? "1 anúncio" : `${fila.total} anúncios`) : undefined} />
      {!parado && (
        <div className="border-t border-line p-4">
          <BotaoCopiar texto={mensagem} aviso="Pedido copiado. Agora cole no Muse." className={`${btnPrimary} w-full`}>
            Copiar pedido pro Muse
          </BotaoCopiar>
        </div>
      )}
    </Grupo>
  );
}

// Mesmo desenho dos Primeiros passos do Início: círculo vazio até fazer, verde com check depois.
function Passo({ feito, titulo, detalhe, acao, children }: { feito: boolean; titulo: string; detalhe: ReactNode; acao?: ReactNode; children?: ReactNode }) {
  return (
    <div className="border-t border-line px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${feito ? "bg-tile-positive text-on-tile-positive" : "border border-line-strong"}`}
        >
          {feito && <IconCheck width={14} height={14} strokeWidth={2.6} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-[17px] leading-snug ${feito ? "text-ink-muted" : "text-ink"}`}>
            {titulo}
            {feito && <span className="sr-only"> (feito)</span>}
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{detalhe}</p>
        </div>
        {acao}
      </div>
      {children}
    </div>
  );
}
