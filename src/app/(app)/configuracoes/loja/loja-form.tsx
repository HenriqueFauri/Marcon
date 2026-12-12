"use client";

import { useRef, useState } from "react";
import { Grupo, Segmentado } from "@/components/ajustes";
import { RotuloAcao } from "@/components/rotulo-acao";
import { useToast } from "@/components/toaster";
import { useAction } from "@/components/use-action";
import { Card, Field, btnGhost, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { mensagemDeErro } from "@/lib/action";
import { formatarDocumento } from "@/lib/documento";
import { formatarTelefone } from "@/lib/format";
import { comprimirLogo } from "@/lib/imagem";
import { createClient } from "@/lib/supabase/client";
import { atualizarEmpresa, atualizarLogoEmpresa } from "../actions";
import { Logo } from "../cartoes";

const TAMANHO_MAX = 2 * 1024 * 1024;

type Campos = Record<
  "nome_negocio" | "empresa_telefone" | "empresa_email" | "empresa_endereco" | "empresa_documento" | "empresa_pix",
  string
>;
type Previa = "recibo" | "cobranca" | "vitrine";

const formatados = (c: Campos): Campos => ({
  ...c,
  empresa_telefone: formatarTelefone(c.empresa_telefone),
  empresa_documento: formatarDocumento(c.empresa_documento),
});
const assinatura = (c: Campos) => JSON.stringify(Object.values(c).map((v) => v.trim()));

export function LojaForm({ inicial, logoUrl, enderecoDaVitrine }: { inicial: Campos; logoUrl: string | null; enderecoDaVitrine: string | null }) {
  const salvo = formatados(inicial);
  const [campos, setCampos] = useState(salvo);
  const [previa, setPrevia] = useState<Previa>("recibo");
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const { isPending, run } = useAction();
  const toast = useToast();
  const alterado = assinatura(campos) !== assinatura(salvo);
  const nome = campos.nome_negocio.trim() || "Sua loja";

  const campo = (chave: keyof Campos, formatar?: (v: string) => string) => ({
    name: chave,
    value: campos[chave],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setCampos((c) => ({ ...c, [chave]: formatar ? formatar(e.target.value) : e.target.value })),
    className: inputClass,
  });

  async function enviarLogo(files: FileList | null) {
    const original = files?.[0];
    if (!original) return;
    if (original.size > TAMANHO_MAX) {
      toast.error("O logo precisa ter no máximo 2 MB.");
      return;
    }
    setEnviando(true);
    try {
      const file = await comprimirLogo(original);
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("não autenticado");

      const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      // nome novo a cada envio: evita o navegador mostrar o logo antigo do cache
      const path = `${user.id}/logo-${Date.now()}.${ext || "png"}`;
      const { error } = await supabase.storage.from("logo-empresa").upload(path, file, { upsert: true, contentType: file.type || undefined });
      if (error) throw error;

      const r = await atualizarLogoEmpresa(path);
      if (!r.ok) throw new Error(r.error);
      toast.success("Logo atualizado.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "Erro ao enviar o logo."));
    } finally {
      setEnviando(false);
      if (arquivo.current) arquivo.current.value = "";
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
      <form action={(fd) => run(() => atualizarEmpresa(fd))} className="flex flex-col gap-7 lg:col-span-7">
        <Grupo titulo="Identidade">
          <div className="flex items-center gap-4">
            <Logo nome={nome} url={logoUrl} className="h-[72px] w-[72px] rounded-2xl text-[22px]" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando} className={btnSecondary}>
                {enviando ? "Enviando..." : logoUrl ? "Trocar logo" : "Enviar logo"}
              </button>
              {logoUrl && (
                <button type="button" onClick={() => run(() => atualizarLogoEmpresa(null))} disabled={isPending} className={btnGhost}>
                  Remover
                </button>
              )}
            </div>
            <input ref={arquivo} type="file" accept="image/*" onChange={(e) => enviarLogo(e.target.files)} className="sr-only" tabIndex={-1} aria-hidden="true" />
          </div>
          <Field label="Nome do negócio">
            <input {...campo("nome_negocio")} required autoComplete="organization" placeholder="Ex: Casa da Utilidade" />
          </Field>
        </Grupo>

        <Grupo titulo="Contato">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Telefone">
              <input {...campo("empresa_telefone", formatarTelefone)} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 99999 9999" />
            </Field>
            <Field label="Email de contato">
              <input {...campo("empresa_email")} type="email" placeholder="contato@empresa.com" />
            </Field>
          </div>
          <Field label="Endereço">
            <textarea {...campo("empresa_endereco")} rows={2} placeholder="Rua, número, bairro, cidade" />
          </Field>
          <Field label="CPF ou CNPJ">
            <input {...campo("empresa_documento", formatarDocumento)} inputMode="numeric" placeholder="Opcional" />
          </Field>
        </Grupo>

        <Grupo titulo="Cobrança" rodape="Vai na mensagem de cobrança pelo WhatsApp.">
          <Field label="Chave PIX">
            <input {...campo("empresa_pix")} maxLength={140} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="CPF, CNPJ, celular, email ou chave aleatória" />
          </Field>
        </Grupo>

        {alterado && (
          <div className="hairline sticky bottom-24 z-10 flex items-center justify-end gap-2 rounded-2xl bg-surface p-2.5 shadow-lg lg:bottom-4">
            <button type="button" onClick={() => setCampos(salvo)} disabled={isPending} className={btnGhost}>
              Descartar
            </button>
            <button type="submit" disabled={isPending} className={btnPrimary}>
              <RotuloAcao pendente={isPending} ocupado="Salvando...">{"Salvar"}</RotuloAcao>
            </button>
          </div>
        )}
      </form>

      <div className="lg:sticky lg:top-6 lg:col-span-5">
        <Card title="Como o cliente vê">
          <div className="flex flex-col gap-4">
            <Segmentado
              rotulo="Onde aparece"
              valor={previa}
              onMudar={setPrevia}
              opcoes={[
                { valor: "recibo", label: "Recibo" },
                { valor: "cobranca", label: "Cobrança" },
                { valor: "vitrine", label: "Vitrine" },
              ]}
            />
            {previa === "cobranca" ? (
              <p className="rounded-2xl rounded-bl bg-positive/15 p-3.5 text-[15px] leading-relaxed text-ink">
                Oi, Carla! Passando pra lembrar da parcela de R$ 59,95 que vence hoje.
                {campos.empresa_pix.trim() && (
                  <>
                    <br />
                    PIX: <b className="break-all">{campos.empresa_pix.trim()}</b>
                  </>
                )}
                <br />
                {nome}
              </p>
            ) : previa === "vitrine" ? (
              <div className="flex flex-col items-center gap-2 py-2 text-center">
                <Logo nome={nome} url={logoUrl} className="h-16 w-16 rounded-full text-[20px]" />
                <b className="text-[17px] text-ink">{nome}</b>
                <span className="text-[13px] text-ink-muted">{enderecoDaVitrine ? `/loja/${enderecoDaVitrine}` : "Vitrine desligada"}</span>
              </div>
            ) : (
              <div className="hairline rounded-2xl p-4 text-[13px]">
                <div className="flex items-center gap-2.5 border-b border-dashed border-line-strong pb-3">
                  <Logo nome={nome} url={logoUrl} className="h-10 w-10 rounded-[10px] text-[13px]" />
                  <div className="min-w-0">
                    <b className="block truncate text-[15px] text-ink">{nome}</b>
                    {[campos.empresa_telefone, campos.empresa_endereco, campos.empresa_documento]
                      .filter((v) => v.trim())
                      .map((v) => (
                        <span key={v} className="block text-ink-muted">
                          {v}
                        </span>
                      ))}
                  </div>
                </div>
                <p className="flex justify-between py-2 text-ink">
                  <span>1 × Fone sem fio</span>
                  <span className="tabular-nums">R$ 89,90</span>
                </p>
                <p className="flex justify-between border-t border-dashed border-line-strong pt-2 text-[17px] font-bold text-ink">
                  <span>Total</span>
                  <span className="tabular-nums">R$ 89,90</span>
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
