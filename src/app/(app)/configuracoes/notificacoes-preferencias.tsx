"use client";

import { RotuloAcao } from "@/components/rotulo-acao";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Chip, Grupo, Interruptor } from "@/components/ajustes";
import { Card, btnPrimary, btnSecondary } from "@/components/ui";
import { AvisoExemplo } from "./cartoes";
import {
  CAMPOS_COBRANCA,
  CAMPOS_VENDA,
  GRUPOS,
  montarExemplo,
  type CampoCobranca,
  type CampoVenda,
  type Grupo as GrupoAviso,
  type Preferencias,
} from "@/lib/notificacoes";
import { enviarNotificacaoTeste, salvarPreferenciasNotificacao } from "./actions";

// ordem fixa das chaves: a comparação com o que está salvo é por texto
function assinatura(desativados: GrupoAviso[], venda: Record<CampoVenda, boolean>, cobranca: Record<CampoCobranca, boolean>) {
  return JSON.stringify([
    [...desativados].sort(),
    CAMPOS_VENDA.map((c) => venda[c.id]),
    CAMPOS_COBRANCA.map((c) => cobranca[c.id]),
  ]);
}

// uma linha de interruptor dentro de um Grupo sem padding
function Linha({ id, titulo, ajuda, ligado, onMudar }: { id: string; titulo: string; ajuda?: string; ligado: boolean; onMudar: () => void }) {
  return (
    <div className="border-t border-line px-4 py-3 first:border-t-0">
      <Interruptor name={id} padrao={ligado} titulo={titulo} ajuda={ajuda} onMudar={onMudar} />
    </div>
  );
}

export function NotificacoesPreferencias({ atual }: { atual: Preferencias }) {
  const { isPending, run } = useAction();
  const [desativados, setDesativados] = useState<GrupoAviso[]>(atual.desativados);
  const [venda, setVenda] = useState(atual.dados.venda);
  const [cobranca, setCobranca] = useState(atual.dados.cobranca);

  const alterado =
    assinatura(desativados, venda, cobranca) !== assinatura(atual.desativados, atual.dados.venda, atual.dados.cobranca);

  const exemplo = montarExemplo({ desativados, dados: { venda, cobranca } }, "venda", 0);

  function alternarGrupo(grupo: GrupoAviso) {
    setDesativados((d) => (d.includes(grupo) ? d.filter((g) => g !== grupo) : [...d, grupo]));
  }

  return (
    <form action={(formData) => run(() => salvarPreferenciasNotificacao(formData))} className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
      <input type="hidden" name="desativados" value={JSON.stringify(desativados)} />
      <input type="hidden" name="dados" value={JSON.stringify({ venda, cobranca })} />

      <div className="lg:col-span-7">
      <Grupo titulo="O que receber" semPadding rodape="As notificações mudam de frase a cada vez, é surpresa.">
        {GRUPOS.map((g) => (
          <Linha
            key={g.id}
            id={`receber_${g.id}`}
            titulo={g.rotulo}
            ajuda={g.descricao}
            ligado={!desativados.includes(g.id)}
            onMudar={() => alternarGrupo(g.id)}
          />
        ))}
      </Grupo>

      </div>

      <div className="flex flex-col gap-7 lg:col-span-5">
      <Card title="Aviso de venda">
        <div className="flex flex-col gap-3">
          <AvisoExemplo titulo={exemplo.titulo} corpo={exemplo.corpo} />
          <div className="flex flex-wrap gap-2">
            {CAMPOS_VENDA.map((c) => (
              <Chip key={c.id} ativo={venda[c.id]} onClick={() => setVenda((v) => ({ ...v, [c.id]: !v[c.id] }))}>
                {c.rotulo}
              </Chip>
            ))}
          </div>
        </div>
      </Card>

      <Grupo titulo="Dados no lembrete de cobrança" semPadding>
        {CAMPOS_COBRANCA.map((c) => (
          <Linha
            key={c.id}
            id={`cobranca_${c.id}`}
            titulo={c.rotulo}
            ligado={cobranca[c.id]}
            onMudar={() => setCobranca((v) => ({ ...v, [c.id]: !v[c.id] }))}
          />
        ))}
      </Grupo>

      <div className="flex flex-col gap-2 sm:flex-row">
        {/* o destaque só aparece quando há o que salvar; senão o teste é a ação da vez */}
        <button type="submit" disabled={isPending || !alterado} className={`${alterado ? btnPrimary : btnSecondary} w-full sm:w-auto`}>
          <RotuloAcao pendente={isPending} ocupado="Salvando...">{"Salvar"}</RotuloAcao>
        </button>
        <button
          type="button"
          disabled={isPending || alterado}
          onClick={() => run(() => enviarNotificacaoTeste())}
          className={`${btnSecondary} w-full sm:w-auto`}
          title={alterado ? "Salve antes de testar" : "Manda uma notificação de exemplo para este aparelho"}
        >
          Enviar um teste
        </button>
      </div>
      </div>
    </form>
  );
}
