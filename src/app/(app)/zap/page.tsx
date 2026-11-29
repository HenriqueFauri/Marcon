import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Grupo, LinhaInfo, LinhaLink } from "@/components/ajustes";
import { IconDocumento, IconFluxo, IconFoto, IconList, IconMensagem, IconOnda } from "@/components/icons";
import { LIMITE_ENVIOS_DIA, LIMITE_FLUXOS } from "@/lib/fluxos";
import { lerUsoWhatsapp, totalDeArquivos } from "@/lib/itens-whatsapp";
import { LIMITE_ARQUIVO, LIMITE_ARQUIVOS, LIMITE_CONTA, LIMITE_VIDEO, formatarTamanho } from "@/lib/midias";
import { LIMITE_RESPOSTAS } from "@/lib/respostas";
import { LIMITE_PASSOS, LIMITE_SEQUENCIAS } from "@/lib/sequencias";

export const metadata: Metadata = { title: "WhatsApp" };

function plural(n: number, um: string, varios: string) {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

// Visão geral: as seções (no celular é a única entrada para elas) e o uso da conta com os limites.
export default async function ZapPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("uso_whatsapp");
  const uso = lerUsoWhatsapp(data);
  const arquivos = totalDeArquivos(uso);
  const fotosVideos = uso.imagens + uso.videos;
  const porcento = Math.min(100, Math.round((uso.bytes / LIMITE_CONTA) * 100));
  const tom = porcento >= 90 ? "bg-danger" : porcento >= 70 ? "bg-warning" : "bg-positive";

  return (
    <div className="flex flex-col gap-7">
      <Grupo semPadding rodape="Na extensão do WhatsApp Web, o coração põe o item na barra de favoritos, acima da caixa de mensagem. Fora os fluxos ligados, quem envia é sempre você.">
        <LinhaLink
          href="/zap/mensagens"
          icone={<IconMensagem className="h-[17px] w-[17px]" />}
          tom="bg-tile-warning text-on-tile-warning"
          rotulo="Mensagens"
          detalhe={uso.mensagens ? String(uso.mensagens) : "Criar"}
        />
        <LinhaLink
          href="/zap/audios"
          icone={<IconOnda className="h-[17px] w-[17px]" />}
          tom="bg-tile-positive text-on-tile-positive"
          rotulo="Áudios"
          detalhe={uso.audios ? String(uso.audios) : "Adicionar"}
        />
        <LinhaLink
          href="/zap/fotos"
          icone={<IconFoto className="h-[17px] w-[17px]" />}
          tom="bg-tile-danger text-on-tile-danger"
          rotulo="Fotos e vídeos"
          detalhe={fotosVideos ? String(fotosVideos) : "Adicionar"}
        />
        <LinhaLink
          href="/zap/documentos"
          icone={<IconDocumento className="h-[17px] w-[17px]" />}
          tom="bg-fill-strong text-ink"
          rotulo="Documentos"
          detalhe={uso.documentos ? String(uso.documentos) : "Adicionar"}
        />
        <LinhaLink
          href="/zap/sequencias"
          icone={<IconList className="h-[17px] w-[17px]" />}
          tom="bg-brand text-on-brand"
          rotulo="Sequências"
          detalhe={uso.sequencias ? String(uso.sequencias) : "Criar"}
        />
        <LinhaLink
          href="/zap/fluxos"
          icone={<IconFluxo className="h-[17px] w-[17px]" />}
          tom="bg-brand text-on-brand"
          rotulo="Fluxos"
          detalhe={uso.fluxos ? String(uso.fluxos) : "Criar"}
        />
      </Grupo>

      <Grupo
        titulo="Uso da conta"
        semPadding
        rodape={`Por arquivo: até ${formatarTamanho(LIMITE_ARQUIVO)} (vídeo até ${formatarTamanho(LIMITE_VIDEO)}). Até ${LIMITE_PASSOS} passos por sequência.`}
      >
        <div className="flex flex-col gap-2 px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[17px] text-ink">Espaço</span>
            <span className="text-[15px] tabular-nums text-ink-muted">
              {uso.bytes > 0 ? formatarTamanho(uso.bytes) : "Nada"} de {formatarTamanho(LIMITE_CONTA)}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-fill"
            role="progressbar"
            aria-label="Espaço usado"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcento}
          >
            <div className={`h-full rounded-full ${tom}`} style={{ width: `${Math.max(porcento, uso.bytes > 0 ? 2 : 0)}%` }} />
          </div>
        </div>
        <LinhaInfo rotulo="Mensagens" valor={`${uso.mensagens} de ${LIMITE_RESPOSTAS}`} />
        <LinhaInfo rotulo="Arquivos" valor={`${arquivos} de ${LIMITE_ARQUIVOS}`} />
        <LinhaInfo rotulo="Sequências" valor={`${uso.sequencias} de ${LIMITE_SEQUENCIAS}`} />
        <LinhaInfo rotulo="Fluxos" valor={`${uso.fluxos} de ${LIMITE_FLUXOS}`} />
        <LinhaInfo rotulo="Mensagens automáticas hoje" valor={`${uso.envios_hoje} de ${LIMITE_ENVIOS_DIA}`} />
        <LinhaInfo
          rotulo="Nos arquivos"
          valor={arquivos === 0 ? "Nada" : [plural(uso.audios, "áudio", "áudios"), plural(uso.imagens, "foto", "fotos"), plural(uso.videos, "vídeo", "vídeos"), plural(uso.documentos, "documento", "documentos")].filter((t) => !t.startsWith("0 ")).join(", ")}
        />
      </Grupo>
    </div>
  );
}
