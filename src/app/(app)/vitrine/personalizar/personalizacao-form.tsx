"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useAction } from "@/components/use-action";
import {
  ANUNCIO_MAX,
  APRESENTACAO_TEXTO_MAX,
  APRESENTACAO_TITULO_MAX,
  BANNER_BOTAO_MAX,
  BANNER_SUBTITULO_MAX,
  BANNER_TITULO_MAX,
  BOAS_VINDAS_MAX,
  HORARIO_ATENDIMENTO_MAX,
  type ColunasCelular,
  type CoresDaLoja,
  type DadosDaPrevia,
  type EstiloCartao,
  type FonteVitrine,
} from "@/lib/vitrine";
import type { ModeloPagina, Pagina } from "@/lib/vitrine-pagina";
import { Field, btnPrimary, inputClass } from "@/components/ui";
import { Grupo, Interruptor, LinhaLink, Segmentado } from "../campos";
import { EscolhaDeCores } from "./escolha-de-cores";
import { PreviaAoVivo } from "./previa-ao-vivo";
import { SecoesDaPagina } from "./secoes-da-pagina";
import { salvarPersonalizacao } from "../actions";

export interface PersonalizacaoVitrine {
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
}

export function PersonalizacaoForm({
  config,
  temEndereco,
  bannerImagens,
  bannerUrls,
}: {
  config: PersonalizacaoVitrine;
  temEndereco: boolean;
  bannerImagens: ReactNode;
  bannerUrls: string[];
}) {
  const { isPending, run } = useAction();
  const [cores, setCores] = useState(config.cores);
  const [boasVindas, setBoasVindas] = useState(config.boasVindas);
  const [anuncio, setAnuncio] = useState(config.anuncio);
  const [instagram, setInstagram] = useState(config.instagram);
  const [bannerTitulo, setBannerTitulo] = useState(config.bannerTitulo);
  const [bannerSubtitulo, setBannerSubtitulo] = useState(config.bannerSubtitulo);
  const [bannerBotao, setBannerBotao] = useState(config.bannerBotao);
  const [fonte, setFonte] = useState<FonteVitrine>(config.fonte);
  const [estiloCartao, setEstiloCartao] = useState<EstiloCartao>(config.estiloCartao);
  const [colunasCelular, setColunasCelular] = useState<ColunasCelular>(config.colunasCelular);
  const [apresentacaoTitulo, setApresentacaoTitulo] = useState(config.apresentacaoTitulo);
  const [apresentacaoTexto, setApresentacaoTexto] = useState(config.apresentacaoTexto);
  const [horarioAtendimento, setHorarioAtendimento] = useState(config.horarioAtendimento);
  const [pagina, setPagina] = useState(config.pagina);
  // no celular, formulário e prévia dividem a tela em abas
  const [aba, setAba] = useState<"editar" | "previa">("editar");
  const completa = pagina.modelo === "completa";
  const dadosDaPrevia = useMemo<DadosDaPrevia>(
    () => ({
      cores,
      boasVindas,
      anuncio,
      instagram,
      fonte,
      estiloCartao,
      colunasCelular,
      apresentacaoTitulo,
      apresentacaoTexto,
      horarioAtendimento,
      pagina,
      banner: {
        urls: bannerUrls,
        titulo: bannerTitulo.trim() || null,
        subtitulo: bannerSubtitulo.trim() || null,
        botao: bannerBotao.trim() || null,
      },
    }),
    [
      cores,
      boasVindas,
      anuncio,
      instagram,
      fonte,
      estiloCartao,
      colunasCelular,
      apresentacaoTitulo,
      apresentacaoTexto,
      horarioAtendimento,
      pagina,
      bannerUrls,
      bannerTitulo,
      bannerSubtitulo,
      bannerBotao,
    ],
  );

  const campoDoBotao = (
    <Field label="Texto do botão" hint={completa ? "Leva o cliente aos produtos. Vazio, aparece Ver produtos." : "Leva o cliente aos produtos. Vazio = sem botão."}>
      <input
        name="banner_botao"
        value={bannerBotao}
        onChange={(e) => setBannerBotao(e.target.value)}
        maxLength={BANNER_BOTAO_MAX}
        placeholder="Ver produtos"
        className={inputClass}
      />
    </Field>
  );
  const campoDoTitulo = (
    <Field label="Título de apresentação" hint={`${apresentacaoTitulo.length}/${APRESENTACAO_TITULO_MAX}`}>
      <input
        name="apresentacao_titulo"
        value={apresentacaoTitulo}
        onChange={(e) => setApresentacaoTitulo(e.target.value)}
        maxLength={APRESENTACAO_TITULO_MAX}
        placeholder="Produtos selecionados com entrega rápida"
        className={inputClass}
      />
    </Field>
  );
  const campoDaFrase = (
    <Field label="Texto de apresentação" hint={`${completa ? "Na capa, o ideal é uma frase curta, de uma linha. " : ""}${apresentacaoTexto.length}/${APRESENTACAO_TEXTO_MAX}`}>
      <textarea
        name="apresentacao_texto"
        value={apresentacaoTexto}
        onChange={(e) => setApresentacaoTexto(e.target.value)}
        maxLength={APRESENTACAO_TEXTO_MAX}
        rows={3}
        placeholder="Atendimento direto no WhatsApp, garantia em todos os itens e pagamento facilitado."
        className={inputClass}
      />
    </Field>
  );

  return (
    <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-10">
      {/* no celular, as abas vêm antes do formulário; no computador, a moldura fica à direita */}
      <div className="flex flex-col gap-4 lg:col-start-2 lg:row-start-1 lg:h-full">
        <div className="lg:hidden">
          <Segmentado
            rotulo="Editar ou ver a prévia"
            valor={aba}
            onMudar={setAba}
            opcoes={[
              { valor: "editar", label: "Editar" },
              { valor: "previa", label: "Prévia" },
            ]}
          />
        </div>
        <PreviaAoVivo dados={dadosDaPrevia} aberta={aba === "previa"} />
      </div>
      <form
        // onSubmit em vez de action: o React limparia o formulário mesmo quando o salvar dá erro
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          run(() => salvarPersonalizacao(formData));
        }}
        className={`min-w-0 flex-col gap-7 lg:col-start-1 lg:row-start-1 lg:flex ${aba === "previa" ? "hidden" : "flex"}`}
      >
        <Grupo titulo="Loja" semPadding rodape="O nome e o logo são os mesmos do app, em Configurações, Dados da empresa.">
          <LinhaLink href="/configuracoes" rotulo="Nome e logo" detalhe="Configurações" />
        </Grupo>

        <input type="hidden" name="pagina" value={JSON.stringify(pagina)} />
        <Grupo titulo="Modelo da loja">
          <Segmentado<ModeloPagina>
            rotulo="Modelo da loja"
            valor={pagina.modelo}
            onMudar={(modelo) => setPagina({ ...pagina, modelo })}
            opcoes={[
              { valor: "catalogo", label: "Só catálogo" },
              { valor: "completa", label: "Página completa" },
            ]}
          />
        </Grupo>

        {completa && (
          <SecoesDaPagina
            pagina={pagina}
            onMudar={setPagina}
            camposDaCapa={
              <>
                <p className="text-[13px] leading-snug text-ink-muted">Até 3 imagens. Sem imagem, a capa usa a cor de destaque.</p>
                {bannerImagens}
                {campoDoTitulo}
                {campoDaFrase}
                {campoDoBotao}
                {/* o título e o subtítulo do banner continuam salvos para quem voltar ao catálogo */}
                <input type="hidden" name="banner_titulo" value={bannerTitulo} />
                <input type="hidden" name="banner_subtitulo" value={bannerSubtitulo} />
              </>
            }
          />
        )}

        <EscolhaDeCores cores={cores} onMudar={setCores} />

        <Grupo titulo="Identidade visual">
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-muted">Fonte da loja</p>
            <Segmentado
              name="fonte"
              rotulo="Fonte da loja"
              valor={fonte}
              onMudar={setFonte}
              opcoes={[
                { valor: "padrao", label: "Moderna" },
                { valor: "serif", label: "Editorial" },
                { valor: "mono", label: "Técnica" },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-muted">Cantos dos cartões</p>
            <Segmentado
              name="estilo_cartao"
              rotulo="Cantos dos cartões"
              valor={estiloCartao}
              onMudar={setEstiloCartao}
              opcoes={[
                { valor: "arredondado", label: "Suave" },
                { valor: "quadrado", label: "Reto" },
                { valor: "suave", label: "Redondo" },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-muted">Grade no celular</p>
            <Segmentado
              name="colunas_celular"
              rotulo="Colunas no celular"
              valor={String(colunasCelular) as "1" | "2"}
              onMudar={(v) => setColunasCelular(v === "1" ? 1 : 2)}
              opcoes={[
                { valor: "2", label: "2 colunas" },
                { valor: "1", label: "1 coluna" },
              ]}
            />
          </div>
        </Grupo>

        <Grupo titulo="Topo da loja">
          <Field label="Frase de boas vindas" hint={`${completa ? "Na capa, se o texto de apresentação estiver vazio." : "Embaixo do nome da loja."} ${boasVindas.length}/${BOAS_VINDAS_MAX}`}>
            <input
              name="boas_vindas"
              value={boasVindas}
              onChange={(e) => setBoasVindas(e.target.value)}
              maxLength={BOAS_VINDAS_MAX}
              placeholder="Entregamos em toda a cidade"
              className={inputClass}
            />
          </Field>
          <Field label="Barra de anúncio" hint={`Faixa colorida no alto. ${anuncio.length}/${ANUNCIO_MAX}`}>
            <input
              name="anuncio"
              value={anuncio}
              onChange={(e) => setAnuncio(e.target.value)}
              maxLength={ANUNCIO_MAX}
              placeholder="Frete grátis acima de R$ 150"
              className={inputClass}
            />
          </Field>
        </Grupo>

        {!completa && (
          <div className="flex flex-col gap-7">
            <Grupo titulo="Banner" rodape="Até 3 imagens em carrossel. Sem imagem, o banner usa a cor de destaque.">
              {bannerImagens}
              <Field label="Título">
                <input
                  name="banner_titulo"
                  value={bannerTitulo}
                  onChange={(e) => setBannerTitulo(e.target.value)}
                  maxLength={BANNER_TITULO_MAX}
                  placeholder="Novidades da semana"
                  className={inputClass}
                />
              </Field>
              <Field label="Subtítulo">
                <input
                  name="banner_subtitulo"
                  value={bannerSubtitulo}
                  onChange={(e) => setBannerSubtitulo(e.target.value)}
                  maxLength={BANNER_SUBTITULO_MAX}
                  placeholder="Até 30% off em fones"
                  className={inputClass}
                />
              </Field>
              {campoDoBotao}
            </Grupo>
            <Grupo
              titulo="Apresentação inicial"
              rodape="Aparece antes da lista de produtos para apresentar a sua loja, diferenciais e formas de contato."
            >
              {campoDoTitulo}
              {campoDaFrase}
            </Grupo>
          </div>
        )}

        <Grupo titulo="Produtos">
          <Interruptor
            name="ultimas_unidades"
            padrao={config.ultimasUnidades}
            titulo="Últimas unidades"
            ajuda="Avisa quando restam de 1 a 5. Acima disso, o estoque não aparece."
          />
        </Grupo>

        <Grupo titulo="Contato e rodapé">
          <Interruptor
            name="mostrar_endereco"
            padrao={config.mostrarEndereco}
            titulo="Mostrar endereço"
            ajuda={temEndereco ? "O de Configurações, Dados da empresa." : "Preencha em Configurações, Dados da empresa."}
          />
          <div className="border-t border-line" />
          <Field label="Horário de atendimento" hint={`${horarioAtendimento.length}/${HORARIO_ATENDIMENTO_MAX}`}>
            <input
              name="horario_atendimento"
              value={horarioAtendimento}
              onChange={(e) => setHorarioAtendimento(e.target.value)}
              maxLength={HORARIO_ATENDIMENTO_MAX}
              placeholder="Segunda a sexta, 9h às 18h"
              className={inputClass}
            />
          </Field>
          <Field label="Instagram">
            <div className="flex items-center rounded-xl bg-fill pl-3.5 focus-within:ring-4 focus-within:ring-brand/15">
              <span className="shrink-0 text-[15px] text-ink-muted">@</span>
              <input
                name="instagram"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="sualoja"
                className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-[15px] text-ink outline-none placeholder:text-ink-muted"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
          </Field>
          <Field label="Facebook">
            <input
              value={pagina.facebook}
              onChange={(e) => setPagina({ ...pagina, facebook: e.target.value })}
              placeholder="Nome de usuário da página"
              className={inputClass}
              autoCapitalize="none"
              autoCorrect="off"
            />
          </Field>
          <Field label="TikTok">
            <input
              value={pagina.tiktok}
              onChange={(e) => setPagina({ ...pagina, tiktok: e.target.value })}
              placeholder="sualoja"
              className={inputClass}
              autoCapitalize="none"
              autoCorrect="off"
            />
          </Field>
        </Grupo>

        <button type="submit" disabled={isPending} className={`${btnPrimary} w-full py-3 sm:w-auto sm:self-start`}>
          {isPending ? "Salvando..." : "Salvar"}
        </button>
      </form>
    </div>
  );
}
