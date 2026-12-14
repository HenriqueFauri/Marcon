"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { VARIAVEIS_DE_FONTE } from "@/app/loja/fontes";
import { formatBRL, formatarTelefone } from "@/lib/format";
import {
  ANUNCIO_MAX,
  APRESENTACAO_TEXTO_MAX,
  APRESENTACAO_TITULO_MAX,
  BANNER_BOTAO_MAX,
  BANNER_SUBTITULO_MAX,
  BANNER_TITULO_MAX,
  BOAS_VINDAS_MAX,
  HORARIO_ATENDIMENTO_MAX,
  calcularParcela,
  type ColunasCelular,
  type CoresDaLoja,
  type DadosDaPrevia,
  type Entrega,
  type EstiloCartao,
  type FonteVitrine,
  type TaxaParcela,
} from "@/lib/vitrine";
import { FONTES_DA_LOJA } from "@/lib/vitrine-fontes";
import type { Pagina } from "@/lib/vitrine-pagina";
import { useAction } from "@/components/use-action";
import { Modal } from "@/components/modal";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Opcao } from "@/components/ajustes";
import { IconTrash } from "@/components/icons";
import { lerNumero } from "@/lib/numero";
import { Field, PageHeader, btnIconDanger, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { Grupo, Interruptor, LinhaLink } from "../campos";
import { EscolhaDeCores } from "../personalizar/escolha-de-cores";
import { PreviaAoVivo } from "../personalizar/previa-ao-vivo";
import { SecoesDaPagina } from "../personalizar/secoes-da-pagina";
import { salvarConfiguracao, salvarParcelamento, salvarPersonalizacao } from "../actions";

export type AbaDaLoja = "aparencia" | "vendas" | "loja";

export interface Rascunho {
  cores: CoresDaLoja;
  boasVindas: string;
  anuncio: string;
  instagram: string;
  mostrarEndereco: boolean;
  ultimasUnidades: boolean;
  bannerTitulo: string;
  bannerSubtitulo: string;
  bannerBotao: string;
  fonte: FonteVitrine;
  estiloCartao: EstiloCartao;
  colunasCelular: ColunasCelular;
  apresentacaoTitulo: string;
  apresentacaoTexto: string;
  horarioAtendimento: string;
  pagina: Pagina;
  slug: string;
  whatsapp: string;
  ativa: boolean;
  entrega: Entrega;
  freteFixo: string;
  parcelamento: TaxaParcela[];
  mostrarParcelamento: boolean;
}

// cada parte é gravada por uma ação diferente
const CHAVES_AJUSTES: (keyof Rascunho)[] = ["slug", "whatsapp", "ativa", "entrega", "freteFixo"];
const CHAVES_PARCELAS: (keyof Rascunho)[] = ["parcelamento", "mostrarParcelamento"];

function formulario(campos: Record<string, string | boolean>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) {
    // caixa desmarcada não vai no formulário, como no HTML
    if (v !== false) f.set(k, v === true ? "on" : v);
  }
  return f;
}

function Texto({
  rotulo,
  valor,
  onMudar,
  max,
  exemplo,
  linhas,
}: {
  rotulo: string;
  valor: string;
  onMudar: (v: string) => void;
  max?: number;
  exemplo?: string;
  linhas?: number;
}) {
  const props = { value: valor, maxLength: max, placeholder: exemplo, className: inputClass };
  return (
    <Field label={rotulo} hint={max && valor ? `${valor.length}/${max}` : undefined}>
      {linhas ? (
        <textarea {...props} rows={linhas} onChange={(e) => onMudar(e.target.value)} />
      ) : (
        <input {...props} onChange={(e) => onMudar(e.target.value)} />
      )}
    </Field>
  );
}

// Tudo o que muda a loja num lugar só. Nada vai para o ar antes do Publicar: até lá a mudança
// fica no aparelho e a prévia mostra como vai ficar.
export function EditarLoja({
  abaInicial,
  inicial,
  dominio,
  temEndereco,
  precoExemplo,
  bannerImagens,
  bannerUrls,
  regioes,
  cupons,
}: {
  abaInicial: AbaDaLoja;
  inicial: Rascunho;
  dominio: string;
  temEndereco: boolean;
  precoExemplo: number;
  bannerImagens: ReactNode;
  bannerUrls: string[];
  regioes: ReactNode;
  cupons: ReactNode;
}) {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [aba, setAba] = useState(abaInicial);
  const [salvo, setSalvo] = useState(inicial);
  const [r, setR] = useState(inicial);
  const [previa, setPrevia] = useState(false);
  const [taxas, setTaxas] = useState(false);
  const [erroDeTaxa, setErroDeTaxa] = useState("");
  const lido = useRef(false);
  const chave = `marcon-loja-rascunho:${inicial.slug}`;
  const mudancas = (Object.keys(r) as (keyof Rascunho)[]).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(salvo[k]));
  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setR((atual) => ({ ...atual, [k]: v }));

  const doBanco = JSON.stringify(inicial);
  const [visto, setVisto] = useState(doBanco);
  if (visto !== doBanco) {
    setVisto(doBanco);
    setSalvo(inicial);
    setR(
      Object.fromEntries(
        (Object.keys(r) as (keyof Rascunho)[]).map((k) => [k, mudancas.includes(k) ? r[k] : inicial[k]]),
      ) as unknown as Rascunho,
    );
  }

  // o que ainda não foi publicado fica guardado no aparelho; só volta se a loja não mudou desde então
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const g = JSON.parse(localStorage.getItem(chave) ?? "null");
        if (g && g.base === JSON.stringify(inicial)) setR({ ...inicial, ...g.r });
      } catch {}
      lido.current = true;
    }, 0);
    return () => clearTimeout(t);
    // só na abertura da tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!lido.current) return;
    try {
      if (JSON.stringify(r) === JSON.stringify(salvo)) localStorage.removeItem(chave);
      else localStorage.setItem(chave, JSON.stringify({ base: JSON.stringify(salvo), r }));
    } catch {}
  }, [r, salvo, chave]);

  function publicar() {
    const envio = r;
    const marcar = (chaves: (keyof Rascunho)[]) =>
      setSalvo((s) => ({ ...s, ...Object.fromEntries(chaves.map((k) => [k, envio[k]])) }));
    const deAjustes = mudancas.filter((k) => CHAVES_AJUSTES.includes(k));
    const deParcelas = mudancas.filter((k) => CHAVES_PARCELAS.includes(k));
    const deAparencia = mudancas.filter((k) => !CHAVES_AJUSTES.includes(k) && !CHAVES_PARCELAS.includes(k));
    run(
      async () => {
        const feitas: string[] = [];
        // se uma parte falha, diz o que já foi ao ar e traz a tela em dia
        const parou = (erro: string) => {
          if (!feitas.length) return { ok: false as const, error: erro };
          router.refresh();
          return { ok: false as const, error: `${erro} Já publicado: ${feitas.join(" e ")}.` };
        };
        if (deAparencia.length) {
          const res = await salvarPersonalizacao(
            formulario({
              cor: envio.cores.destaque,
              cor_botao: envio.cores.botao,
              cor_fundo: envio.cores.fundo,
              cor_texto: envio.cores.texto,
              cor_faixa: envio.cores.faixa,
              boas_vindas: envio.boasVindas,
              anuncio: envio.anuncio,
              instagram: envio.instagram,
              banner_titulo: envio.bannerTitulo,
              banner_subtitulo: envio.bannerSubtitulo,
              banner_botao: envio.bannerBotao,
              fonte: envio.fonte,
              estilo_cartao: envio.estiloCartao,
              colunas_celular: String(envio.colunasCelular),
              apresentacao_titulo: envio.apresentacaoTitulo,
              apresentacao_texto: envio.apresentacaoTexto,
              horario_atendimento: envio.horarioAtendimento,
              mostrar_endereco: envio.mostrarEndereco,
              ultimas_unidades: envio.ultimasUnidades,
              pagina: JSON.stringify(envio.pagina),
            }),
          );
          if (!res.ok) return parou(res.error);
          marcar(deAparencia);
          feitas.push("aparência");
        }
        if (deParcelas.length) {
          const res = await salvarParcelamento(envio.parcelamento, envio.mostrarParcelamento);
          if (!res.ok) return parou(res.error);
          marcar(deParcelas);
          feitas.push("parcelamento");
        }
        // ajustes por último: é o passo que põe a loja no ar
        if (deAjustes.length) {
          const res = await salvarConfiguracao(
            formulario({
              slug: envio.slug,
              whatsapp: envio.whatsapp,
              ativa: envio.ativa,
              entrega: envio.entrega,
              frete_fixo: lerNumero(envio.freteFixo)?.toFixed(2) ?? "",
            }),
          );
          if (!res.ok) return parou(res.error);
          marcar(deAjustes);
        }
        return { ok: true as const, message: "Loja atualizada." };
      },
      { onSuccess: () => router.refresh() },
    );
  }

  const dadosDaPrevia = useMemo<DadosDaPrevia>(
    () => ({
      cores: r.cores,
      boasVindas: r.boasVindas,
      anuncio: r.anuncio,
      instagram: r.instagram,
      fonte: r.fonte,
      estiloCartao: r.estiloCartao,
      colunasCelular: r.colunasCelular,
      apresentacaoTitulo: r.apresentacaoTitulo,
      apresentacaoTexto: r.apresentacaoTexto,
      horarioAtendimento: r.horarioAtendimento,
      pagina: r.pagina,
      banner: {
        urls: bannerUrls,
        titulo: r.bannerTitulo.trim() || null,
        subtitulo: r.bannerSubtitulo.trim() || null,
        botao: r.bannerBotao.trim() || null,
      },
    }),
    [r, bannerUrls],
  );

  const completa = r.pagina.modelo === "completa";
  const entrega = r.entrega !== "retirada";
  const retirada = r.entrega !== "entrega";
  const ultima = r.parcelamento.at(-1);
  const maxParcelas = ultima?.parcelas ?? 0;
  const rotuloPublicar = `Publicar ${mudancas.length} ${mudancas.length === 1 ? "mudança" : "mudanças"}`;

  function ate(n: number) {
    if (n === maxParcelas) return;
    const guardadas = new Map([...salvo.parcelamento, ...r.parcelamento].map((i) => [i.parcelas, i.taxa]));
    const lista = r.parcelamento.filter((i) => i.parcelas <= n);
    for (let p = (lista.at(-1)?.parcelas ?? 0) + 1; p <= n; p++) lista.push({ parcelas: p, taxa: guardadas.get(p) ?? 0 });
    set("parcelamento", lista);
    if (lista.some((i) => !guardadas.has(i.parcelas))) setTaxas(true);
  }

  const publicadas = new Set(salvo.parcelamento.map((i) => i.parcelas));
  const atuais = new Set(r.parcelamento.map((i) => i.parcelas));
  const entramSemJuros = r.parcelamento.some((i) => !publicadas.has(i.parcelas) && i.taxa === 0);
  const perdemTaxa = salvo.parcelamento.some((i) => !atuais.has(i.parcelas) && i.taxa > 0);

  const campoDoBotao = (
    <Texto rotulo="Texto do botão" valor={r.bannerBotao} onMudar={(v) => set("bannerBotao", v)} max={BANNER_BOTAO_MAX} exemplo="Ver produtos" />
  );
  const campoDoTitulo = (
    <Texto
      rotulo="Título de apresentação"
      valor={r.apresentacaoTitulo}
      onMudar={(v) => set("apresentacaoTitulo", v)}
      max={APRESENTACAO_TITULO_MAX}
      exemplo="Produtos selecionados com entrega rápida"
    />
  );
  const campoDaFrase = (
    <Texto
      rotulo="Texto de apresentação"
      valor={r.apresentacaoTexto}
      onMudar={(v) => set("apresentacaoTexto", v)}
      max={APRESENTACAO_TEXTO_MAX}
      linhas={3}
      exemplo="Atendimento direto no WhatsApp, garantia em todos os itens e pagamento facilitado."
    />
  );

  return (
    <div>
      <PageHeader
        title="Editar loja"
        back={{ href: "/vitrine", label: "Vitrine" }}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {mudancas.length > 0 && (
              <button type="button" onClick={() => setR(salvo)} className="px-2 text-[15px] font-medium text-ink-muted hover:text-ink">
                Descartar
              </button>
            )}
            <button type="button" onClick={() => setPrevia(true)} className={`${btnSecondary} lg:hidden`}>
              Ver prévia
            </button>
            <button type="button" onClick={publicar} disabled={isPending || mudancas.length === 0} className={`${btnPrimary} disabled:opacity-50 max-lg:hidden`}>
              {isPending ? "Publicando..." : mudancas.length === 0 ? "Publicado" : rotuloPublicar}
            </button>
          </div>
        }
      />

      <div role="tablist" aria-label="Partes da loja" className="mb-5 flex gap-7 border-b border-line">
        {(
          [
            ["aparencia", "Aparência"],
            ["vendas", "Vendas"],
            ["loja", "Loja"],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={aba === valor}
            onClick={() => setAba(valor)}
            className={`-mb-px border-b-2 pb-2.5 text-[15px] ${aba === valor ? "border-brand font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          {aba === "aparencia" && (
            <>
              <EscolhaDeCores cores={r.cores} onMudar={(c) => set("cores", c)} />

              <Grupo titulo="Letra">
                <div role="group" aria-label="Letra da loja" className={`${VARIAVEIS_DE_FONTE} grid grid-cols-3 gap-2`}>
                  {FONTES_DA_LOJA.map((f) => (
                    <Opcao key={f.valor} ativo={r.fonte === f.valor} onClick={() => set("fonte", f.valor)}>
                      <span aria-hidden="true" className={`text-[24px] font-semibold leading-tight ${f.classe}`}>
                        Aa
                      </span>
                      <span className={`max-w-full truncate text-[13px] ${f.classe}`}>{f.nome}</span>
                    </Opcao>
                  ))}
                </div>
              </Grupo>

              <Grupo titulo="Cartões dos produtos">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["quadrado", "Reto", "rounded-none"],
                      ["arredondado", "Suave", "rounded-lg"],
                      ["suave", "Redondo", "rounded-2xl"],
                    ] as const
                  ).map(([valor, rotulo, forma]) => (
                    <Opcao key={valor} ativo={r.estiloCartao === valor} onClick={() => set("estiloCartao", valor)}>
                      <span aria-hidden="true" className={`h-8 w-11 bg-fill-strong ${forma}`} />
                      {rotulo}
                    </Opcao>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 1] as const).map((n) => (
                    <Opcao key={n} ativo={r.colunasCelular === n} onClick={() => set("colunasCelular", n)}>
                      <span aria-hidden="true" className="flex h-8 w-11 gap-1">
                        {Array.from({ length: n }, (_, i) => (
                          <i key={i} className="flex-1 rounded-md bg-fill-strong" />
                        ))}
                      </span>
                      {n === 2 ? "Duas colunas" : "Uma coluna"}
                    </Opcao>
                  ))}
                </div>
                <Interruptor
                  key={`ult-${r.ultimasUnidades}`}
                  name="ultimas_unidades"
                  padrao={r.ultimasUnidades}
                  onMudar={(v) => set("ultimasUnidades", v)}
                  titulo="Últimas unidades"
                  ajuda="Avisa quando restam de 1 a 5."
                />
              </Grupo>

              <Grupo titulo="Modelo da loja">
                <div className="grid grid-cols-2 gap-2">
                  <Opcao ativo={!completa} onClick={() => set("pagina", { ...r.pagina, modelo: "catalogo" })}>
                    Só catálogo
                  </Opcao>
                  <Opcao ativo={completa} onClick={() => set("pagina", { ...r.pagina, modelo: "completa" })}>
                    Página completa
                  </Opcao>
                </div>
              </Grupo>

              {completa ? (
                <SecoesDaPagina
                  pagina={r.pagina}
                  onMudar={(p) => set("pagina", p)}
                  imagensNaCapa={bannerUrls.length}
                  camposDaCapa={
                    <>
                      <p className="text-[13px] leading-snug text-ink-muted">Até 3 imagens. Sem imagem, a capa usa a cor de destaque.</p>
                      {bannerImagens}
                      {campoDoTitulo}
                      {campoDaFrase}
                      {campoDoBotao}
                    </>
                  }
                />
              ) : (
                <>
                  <Grupo titulo="Banner" rodape="Até 3 imagens. A imagem entra na loja assim que você envia.">
                    {bannerImagens}
                    <Texto rotulo="Título" valor={r.bannerTitulo} onMudar={(v) => set("bannerTitulo", v)} max={BANNER_TITULO_MAX} exemplo="Novidades da semana" />
                    <Texto rotulo="Subtítulo" valor={r.bannerSubtitulo} onMudar={(v) => set("bannerSubtitulo", v)} max={BANNER_SUBTITULO_MAX} exemplo="Até 30% off em fones" />
                    {campoDoBotao}
                  </Grupo>
                  <Grupo titulo="Apresentação">
                    {campoDoTitulo}
                    {campoDaFrase}
                  </Grupo>
                </>
              )}

              <Grupo titulo="Topo da loja">
                <Texto rotulo="Faixa de anúncio" valor={r.anuncio} onMudar={(v) => set("anuncio", v)} max={ANUNCIO_MAX} exemplo="Frete grátis acima de R$ 150" />
                <Texto rotulo="Frase de boas vindas" valor={r.boasVindas} onMudar={(v) => set("boasVindas", v)} max={BOAS_VINDAS_MAX} exemplo="Entregamos em toda a cidade" />
              </Grupo>
            </>
          )}

          {aba === "vendas" && (
            <>
              <Grupo titulo="Como o cliente recebe">
                <div className="grid grid-cols-2 gap-2">
                  <Opcao ativo={entrega} onClick={() => set("entrega", !entrega ? "ambos" : "retirada")}>
                    Entrega
                  </Opcao>
                  <Opcao ativo={retirada} onClick={() => set("entrega", !retirada ? "ambos" : "entrega")}>
                    Retirada
                  </Opcao>
                </div>
                {entrega && (
                  <Field label="Frete fixo (opcional)" hint="Vazio = combinar no WhatsApp.">
                    <CampoDinheiro value={r.freteFixo} onChange={(v) => set("freteFixo", v)} placeholder="A combinar" />
                  </Field>
                )}
              </Grupo>
              {entrega && regioes}

              <Grupo titulo="Parcelamento no cartão">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {[1, 2, 3, 6, 10, 12].map((n) => (
                    <Opcao key={n} ativo={maxParcelas === n} onClick={() => ate(n)}>
                      {n}x
                    </Opcao>
                  ))}
                </div>
                {ultima && (
                  <div>
                    <p className="text-[13px] text-ink-muted">Um produto de {formatBRL(precoExemplo)} aparece assim</p>
                    <p className="text-[24px] font-bold tracking-tight tabular-nums text-ink">
                      {ultima.parcelas}x de {formatBRL(calcularParcela(precoExemplo, ultima).valorParcela)}
                      <span className="ml-1.5 text-[13px] font-medium text-ink-muted">{ultima.taxa > 0 ? "com juros" : "sem juros"}</span>
                    </p>
                  </div>
                )}
                {entramSemJuros && <p className="text-[13px] text-warning">As parcelas novas entram sem juros. Confira as taxas antes de publicar.</p>}
                {perdemTaxa && <p className="text-[13px] text-warning">Publicar apaga as taxas das parcelas que saíram.</p>}
                <Interruptor
                  key={`parc-${r.mostrarParcelamento}`}
                  name="mostrar_parcelamento"
                  padrao={r.mostrarParcelamento}
                  onMudar={(v) => set("mostrarParcelamento", v)}
                  titulo="Mostrar na loja"
                />
                <button type="button" onClick={() => setTaxas(!taxas)} aria-expanded={taxas} className="self-start text-[15px] font-medium text-brand-text">
                  {taxas ? "Fechar taxas" : "Taxas do banco"}
                </button>
                {taxas && (
                  <div className="flex flex-col gap-2">
                    {r.parcelamento.map((item) => (
                      <div key={item.parcelas} className="flex items-center gap-3 text-[15px] text-ink">
                        <span className="w-10 font-semibold tabular-nums">{item.parcelas}x</span>
                        <input
                          key={item.taxa}
                          inputMode="decimal"
                          defaultValue={String(item.taxa).replace(".", ",")}
                          aria-label={`Taxa de ${item.parcelas}x em %`}
                          onBlur={(e) => {
                            const n = Number(e.target.value.replace("%", "").replace(",", ".") || 0);
                            const valida = Number.isFinite(n) && n >= 0 && n < 100;
                            const taxa = valida ? Math.round(n * 100) / 100 : item.taxa;
                            setErroDeTaxa(valida ? "" : `A taxa de ${item.parcelas}x precisa ficar entre 0% e 99,99%.`);
                            e.target.value = String(taxa).replace(".", ",");
                            set("parcelamento", r.parcelamento.map((i) => (i.parcelas === item.parcelas ? { ...i, taxa } : i)));
                          }}
                          className={`${inputClass} max-w-24 text-right`}
                        />
                        <span className="text-ink-muted">%</span>
                        <button
                          type="button"
                          onClick={() => {
                            setErroDeTaxa("");
                            set("parcelamento", r.parcelamento.filter((i) => i.parcelas !== item.parcelas));
                          }}
                          aria-label={`Remover ${item.parcelas}x`}
                          className={`${btnIconDanger} ml-auto`}
                        >
                          <IconTrash width={16} height={16} />
                        </button>
                      </div>
                    ))}
                    {erroDeTaxa && <p className="text-[13px] text-danger">{erroDeTaxa}</p>}
                    <div className="flex gap-4">
                      {maxParcelas < 18 && (
                        <button
                          type="button"
                          onClick={() => set("parcelamento", [...r.parcelamento, { parcelas: maxParcelas + 1, taxa: 0 }])}
                          className="text-[14px] font-medium text-brand-text"
                        >
                          Adicionar parcela
                        </button>
                      )}
                      {r.parcelamento.length > 0 && (
                        <button type="button" onClick={() => set("parcelamento", [])} className="text-[14px] font-medium text-danger">
                          Limpar
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </Grupo>

              <div>{cupons}</div>

              <Grupo semPadding rodape="As formas de pagamento do pedido são as mesmas das vendas.">
                <LinhaLink href="/configuracoes#formas-de-pagamento" rotulo="Formas de pagamento" detalhe="Configurações" />
              </Grupo>
            </>
          )}

          {aba === "loja" && (
            <>
              <Grupo>
                <Interruptor
                  key={`ativa-${r.ativa}`}
                  name="ativa"
                  padrao={r.ativa}
                  onMudar={(v) => set("ativa", v)}
                  titulo="Loja no ar"
                  ajuda={r.ativa ? "Qualquer pessoa com o link vê seus produtos." : "O link mostra loja não encontrada."}
                />
              </Grupo>
              <Grupo titulo="Endereço" rodape="Mudar o endereço quebra o link que você já mandou.">
                <div className="flex items-center rounded-xl bg-fill pl-3.5 focus-within:ring-4 focus-within:ring-brand/15">
                  <span className="max-w-[60%] shrink-0 truncate text-[14px] text-ink-muted">{dominio}/loja/</span>
                  <input
                    value={r.slug}
                    onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    maxLength={40}
                    aria-label="Endereço da loja"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="min-w-0 flex-1 bg-transparent py-2.5 pr-3.5 text-[15px] font-semibold text-ink outline-none"
                  />
                </div>
              </Grupo>
              <Grupo titulo="Contato">
                <Field label="WhatsApp que recebe os pedidos">
                  <input type="tel" inputMode="tel" value={r.whatsapp} onChange={(e) => set("whatsapp", formatarTelefone(e.target.value))} className={inputClass} />
                </Field>
                <Texto
                  rotulo="Horário de atendimento"
                  valor={r.horarioAtendimento}
                  onMudar={(v) => set("horarioAtendimento", v)}
                  max={HORARIO_ATENDIMENTO_MAX}
                  exemplo="Segunda a sexta, 9h às 18h"
                />
                <Texto rotulo="Instagram" valor={r.instagram} onMudar={(v) => set("instagram", v)} exemplo="@sualoja" />
                <Texto rotulo="Facebook" valor={r.pagina.facebook} onMudar={(v) => set("pagina", { ...r.pagina, facebook: v })} exemplo="Nome de usuário da página" />
                <Texto rotulo="TikTok" valor={r.pagina.tiktok} onMudar={(v) => set("pagina", { ...r.pagina, tiktok: v })} exemplo="@sualoja" />
                <Interruptor
                  key={`end-${r.mostrarEndereco}`}
                  name="mostrar_endereco"
                  padrao={r.mostrarEndereco}
                  onMudar={(v) => set("mostrarEndereco", v)}
                  titulo="Mostrar endereço"
                  ajuda={temEndereco ? "O de Configurações, Dados da empresa." : "Preencha em Configurações, Dados da empresa."}
                />
              </Grupo>
              <Grupo semPadding>
                <LinhaLink href="/configuracoes#empresa" rotulo="Nome e logo" detalhe="Configurações" />
              </Grupo>
            </>
          )}

          {/* no celular o botão do topo sai da tela: repete aqui embaixo quando há o que publicar */}
          {mudancas.length > 0 && (
            <button type="button" onClick={publicar} disabled={isPending} className={`${btnPrimary} w-full py-3 lg:hidden`}>
              {isPending ? "Publicando..." : rotuloPublicar}
            </button>
          )}
        </div>

        <div className="hidden h-full lg:block">
          <PreviaAoVivo dados={dadosDaPrevia} aberta={false} />
        </div>
      </div>

      <Modal folha open={previa} onClose={() => setPrevia(false)} title="Prévia da loja">
        {previa && <PreviaAoVivo dados={dadosDaPrevia} aberta />}
      </Modal>
    </div>
  );
}
