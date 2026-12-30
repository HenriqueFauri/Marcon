"use client";

import { useState } from "react";
import type { ActionResult } from "@/lib/action";
import type { VersaoNoMuse } from "@/lib/muse";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { btnGhost, btnPrimary } from "@/components/ui";
import { Grupo, Interruptor, LinhaLink } from "@/components/ajustes";
import { LogoMuse } from "@/components/logo-muse";
import { RotuloAcao } from "@/components/rotulo-acao";
import { desmarcarDoMuse, marcarParaMuse, publicarDeNovoNoMuse } from "../../muse-actions";

// Se esta versão vai para o Muse publicar no Marketplace. Desligado por padrão. Só liga com o anúncio
// completo; o que falta aparece aqui e se resolve no próprio anúncio.
export function NoMuse({
  versao,
  conectado,
  temCondicao,
  antesDeMarcar,
}: {
  versao: VersaoNoMuse;
  conectado: boolean;
  temCondicao: boolean;
  antesDeMarcar: () => Promise<boolean>; // guarda o que está na tela: o Muse lê o que está no banco
}) {
  const { isPending, run } = useAction();
  // o interruptor não é controlado: mudar a chave volta ele ao que está no banco
  const [volta, setVolta] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const { anuncioId, produtoId, status } = versao;
  const problemas = temCondicao ? versao.problemas : [...versao.problemas, "Escolha a condição do produto."];
  const naFila = status === "pendente";
  const voltar = () => setVolta((v) => v + 1);

  async function marcar(): Promise<ActionResult> {
    if (!(await antesDeMarcar())) return { ok: false, error: "O anúncio não salvou. Tente de novo." };
    return marcarParaMuse({ anuncioId, produtoId });
  }

  const mudar = (ligado: boolean) => run(ligado ? marcar : () => desmarcarDoMuse({ anuncioId, produtoId }), { onError: voltar });

  const lista = problemas.length > 0 && (
    <span className="block text-warning">
      {problemas.map((p) => (
        <span key={p} className="block">
          {p}
        </span>
      ))}
    </span>
  );

  if (status === "publicado") {
    return (
      <Grupo titulo="Muse" semPadding>
        {versao.link && <LinhaLink href={versao.link} externo icone={<LogoMuse />} rotulo="Publicado no Marketplace" detalhe="Ver" />}
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="w-full border-t border-line px-4 py-3 text-left text-[17px] text-brand-text transition first:border-t-0 hover:bg-fill/60"
        >
          Publicar de novo
        </button>
        <Modal open={confirmando} onClose={() => setConfirmando(false)} title="Publicar de novo?" size="sm">
          <p className="mb-4 text-[15px] text-ink-2">Só faça isso se você apagou o anúncio do Marketplace. Se ele ainda estiver lá, vai ficar repetido.</p>
          {lista && <div className="mb-4 text-[15px]">{lista}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmando(false)} className={btnGhost}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={isPending || problemas.length > 0}
              onClick={() => run(() => publicarDeNovoNoMuse({ anuncioId, produtoId }), { onSuccess: () => setConfirmando(false) })}
              className={btnPrimary}
            >
              <RotuloAcao pendente={isPending} ocupado="Enviando...">
                Publicar de novo
              </RotuloAcao>
            </button>
          </div>
        </Modal>
      </Grupo>
    );
  }

  return (
    <Grupo titulo="Muse" semPadding>
      <div className="px-4 py-3">
        <Interruptor
          key={volta}
          name={`muse-${anuncioId}`}
          padrao={naFila}
          titulo="Publicar pelo Muse"
          icone={<LogoMuse />}
          // o que falta trava só o ligar: tirar da fila sempre pode
          desabilitado={isPending || (!naFila && problemas.length > 0)}
          onMudar={mudar}
          ajuda={
            lista ? (
              <>
                {naFila ? "Na fila, mas ainda não sai:" : "Só anúncio completo vai pro Muse:"}
                {lista}
              </>
            ) : naFila ? (
              versao.entregueEm ? "O Muse já pegou. Falta confirmar por lá." : "Na fila"
            ) : (
              "Vai pro Marketplace"
            )
          }
        />
      </div>
      {naFila && (
        <div className="border-t border-line">
          {conectado ? <LinhaLink href="/produtos/muse" rotulo="Ver a fila" /> : <LinhaLink href="/configuracoes/muse" rotulo="Conectar o Muse" />}
        </div>
      )}
    </Grupo>
  );
}
