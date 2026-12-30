"use client";

import { useState } from "react";
import type { ActionResult } from "@/lib/action";
import { CONDICOES_MUSE, type CondicaoMuse, type VersaoNoMuse } from "@/lib/muse";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { btnGhost, btnPrimary } from "@/components/ui";
import { Grupo, Interruptor, ItemEscolha, LinhaCampo, LinhaLink, ListaEscolha } from "@/components/ajustes";
import { LogoMuse } from "@/components/logo-muse";
import { SelecaoLinha } from "@/components/selecao-linha";
import { RotuloAcao } from "@/components/rotulo-acao";
import { desmarcarDoMuse, marcarParaMuse, publicarDeNovoNoMuse } from "../../muse-actions";

const OPCOES = CONDICOES_MUSE.map((c) => ({ valor: c.id, label: c.rotulo }));

// Se esta versão vai para o Muse publicar no Marketplace. Desligado por padrão. Ligar é um toque quando a
// condição já é conhecida; sem ela, a janela pergunta e escolher já liga.
export function NoMuse({
  versao,
  conectado,
  condicaoSugerida,
  antesDeMarcar,
  aoEscolherCondicao,
}: {
  versao: VersaoNoMuse;
  conectado: boolean;
  condicaoSugerida: CondicaoMuse | null; // o que a pessoa já contou do produto
  antesDeMarcar: () => Promise<boolean>; // guarda o texto da tela: o Muse lê o que está no banco
  aoEscolherCondicao: (c: CondicaoMuse) => void;
}) {
  const { isPending, run } = useAction();
  // o interruptor não é controlado: mudar a chave volta ele ao que está no banco
  const [volta, setVolta] = useState(0);
  const [perguntando, setPerguntando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [trocando, setTrocando] = useState<CondicaoMuse | null>(null);
  const { anuncioId, produtoId, status, problemas } = versao;
  const naFila = status === "pendente";
  const voltar = () => setVolta((v) => v + 1);

  async function marcar(condicao: CondicaoMuse): Promise<ActionResult> {
    if (!(await antesDeMarcar())) return { ok: false, error: "O texto não salvou. Tente de novo." };
    return marcarParaMuse({ anuncioId, produtoId, condicao });
  }

  function ligar(condicao: CondicaoMuse) {
    run(() => marcar(condicao), {
      onSuccess: () => {
        setPerguntando(false);
        aoEscolherCondicao(condicao);
      },
      onError: () => {
        setPerguntando(false);
        voltar();
      },
    });
  }

  function mudar(ligado: boolean) {
    if (!ligado) return run(() => desmarcarDoMuse({ anuncioId, produtoId }), { onError: voltar });
    if (condicaoSugerida) ligar(condicaoSugerida);
    else setPerguntando(true);
  }

  function trocarCondicao(condicao: CondicaoMuse) {
    setTrocando(condicao);
    run(
      async () => {
        const r = await marcar(condicao);
        return r.ok ? { ok: true, message: "Condição trocada." } : r;
      },
      {
        onSuccess: () => {
          setTrocando(null);
          aoEscolherCondicao(condicao);
        },
        onError: () => setTrocando(null),
      },
    );
  }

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
    <>
      {/* a lista de condições abre por cima da borda do grupo */}
      <Grupo titulo="Muse" semPadding className="[&>div]:overflow-visible">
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
                  {naFila && "Na fila, mas ainda não sai:"}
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
          <>
            <div className="border-t border-line px-4">
              <LinhaCampo rotulo="Condição">
                <SelecaoLinha rotulo="Condição do produto" valor={trocando ?? versao.condicao ?? ""} opcoes={OPCOES} onMudar={(v) => trocarCondicao(v as CondicaoMuse)} />
              </LinhaCampo>
            </div>
            <div className="border-t border-line">
              {conectado ? <LinhaLink href="/produtos/muse" rotulo="Ver a fila" /> : <LinhaLink href="/configuracoes/muse" rotulo="Conectar o Muse" />}
            </div>
          </>
        )}
      </Grupo>

      <Modal
        open={perguntando}
        onClose={() => {
          // fechada por ter escolhido: o interruptor já está certo
          if (!perguntando) return;
          setPerguntando(false);
          if (!isPending) voltar();
        }}
        title="Qual a condição do produto?"
        size="sm"
        folha
      >
        <ListaEscolha rotulo="Condição do produto">
          {OPCOES.map((o) => (
            <ItemEscolha key={o.valor} disabled={isPending} onEscolher={() => ligar(o.valor)}>
              {o.label}
            </ItemEscolha>
          ))}
        </ListaEscolha>
      </Modal>
    </>
  );
}
