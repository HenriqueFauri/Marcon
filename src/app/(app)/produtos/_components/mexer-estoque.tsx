"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { Fornecedor, ProdutoVariacao } from "@/types/domain";
import { formatBRL } from "@/lib/format";
import { lerNumero } from "@/lib/numero";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Contador } from "@/components/contador";
import { FotoProduto } from "@/components/foto-produto";
import { LinhaCampo, Segmentado } from "@/components/ajustes";
import { Modal } from "@/components/modal";
import { RotuloAcao } from "@/components/rotulo-acao";
import { SelecaoLinha } from "@/components/selecao-linha";
import { ErrorMessage, btnPrimary, valorLinha } from "@/components/ui";
import { useAction } from "@/components/use-action";
import { ajustarEstoque, desfazerMovimentoEstoque, registrarEntradaEstoque, registrarSaidaEstoque } from "../actions";

export type ModoEstoque = "entrada" | "saida" | "contagem";

export interface ProdutoNoEstoque {
  id: string;
  nome: string;
  foto: string | null;
  estoque: number;
  custo: number;
  unidade: string;
  fornecedorId: string | null;
}

interface Pedido {
  produto: ProdutoNoEstoque;
  modo: ModoEstoque;
  variacoes: ProdutoVariacao[];
}

const Abrir = createContext<(p: Pedido) => void>(() => {});

// Uma janela só para mexer no estoque (entrada, saída e contagem), na lista e na tela do produto.
// `inicial` abre a tela já com a janela (link ?mexer=entrada).
export function MexerEstoqueProvider({
  fornecedores,
  hoje,
  inicial = null,
  children,
}: {
  fornecedores: Pick<Fornecedor, "id" | "nome">[];
  hoje: string;
  inicial?: Pedido | null;
  children: ReactNode;
}) {
  const [pedido, setPedido] = useState<Pedido | null>(inicial);
  const [vez, setVez] = useState(0);

  function abrir(p: Pedido) {
    setVez((v) => v + 1);
    setPedido(p);
  }
  function fechar() {
    setPedido(null);
    // recarregar a tela não pode abrir a janela de novo
    if (window.location.search.includes("mexer=")) window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <Abrir.Provider value={abrir}>
      {children}
      <Modal
        open={!!pedido}
        onClose={fechar}
        folha
        title={
          pedido && (
            <span className="flex items-center gap-3">
              <FotoProduto url={pedido.produto.foto} />
              <span className="line-clamp-2">{pedido.produto.nome}</span>
            </span>
          )
        }
      >
        {pedido && <Formulario key={vez} {...pedido} fornecedores={fornecedores} hoje={hoje} aoConcluir={fechar} />}
      </Modal>
    </Abrir.Provider>
  );
}

// Botão que abre a janela no modo certo. O visual vem de quem usa.
export function BotaoEstoque({
  produto,
  modo,
  variacoes = [],
  className,
  children,
}: Omit<Pedido, "variacoes"> & { variacoes?: ProdutoVariacao[]; className?: string; children: ReactNode }) {
  const abrir = useContext(Abrir);
  return (
    <button type="button" onClick={() => abrir({ produto, modo, variacoes })} className={className}>
      {children}
    </button>
  );
}

const MODOS: { valor: ModoEstoque; label: string }[] = [
  { valor: "entrada", label: "Entrada" },
  { valor: "saida", label: "Saída" },
  { valor: "contagem", label: "Contagem" },
];

const MOTIVOS = [
  { valor: "perda" as const, label: "Perda ou quebra" },
  { valor: "uso" as const, label: "Uso ou brinde" },
];

const NOVO_FORNECEDOR = "novo";

// quantidade que a janela já traz: o que falta, quando vendeu além do estoque; na contagem, o que o app mostra
const quantidadeInicial = (modo: ModoEstoque, atual: number) => (modo === "contagem" ? Math.max(atual, 0) : modo === "entrada" && atual < 0 ? -atual : 1);

function Formulario({
  produto,
  modo: modoInicial,
  variacoes,
  fornecedores,
  hoje,
  aoConcluir,
}: Pedido & { fornecedores: Pick<Fornecedor, "id" | "nome">[]; hoje: string; aoConcluir: () => void }) {
  const { isPending, run } = useAction();
  const [modo, setModo] = useState(modoInicial);
  // com variações, começa pela que está faltando
  const [variacaoId, setVariacaoId] = useState(() => (variacoes.find((v) => v.estoque < 0) ?? variacoes[0])?.id ?? "");
  const variacao = variacoes.find((v) => v.id === variacaoId);
  const atual = variacao ? variacao.estoque : produto.estoque;
  const [quantidade, setQuantidade] = useState(() => quantidadeInicial(modoInicial, atual));
  const custoAtual = Number(variacao?.custo ?? produto.custo);
  const [custoDigitado, setCustoDigitado] = useState<string | null>(null);
  const custo = custoDigitado ?? (custoAtual ? custoAtual.toFixed(2) : "");
  const [motivo, setMotivo] = useState<"perda" | "uso">("perda");
  const [fornecedorId, setFornecedorId] = useState(fornecedores.some((f) => f.id === produto.fornecedorId) ? produto.fornecedorId! : "");
  const [fornecedorNome, setFornecedorNome] = useState("");
  const [data, setData] = useState(hoje);
  const [observacoes, setObservacoes] = useState("");
  const [detalhes, setDetalhes] = useState(false);

  const custoValido = lerNumero(custo);
  const [faltouCusto, setFaltouCusto] = useState(false);
  const depois = modo === "entrada" ? atual + quantidade : modo === "saida" ? atual - quantidade : quantidade;
  const semSaldo = modo === "saida" && quantidade > Math.max(atual, 0);
  const pode = modo === "contagem" ? quantidade !== atual : quantidade > 0 && !semSaldo;

  function trocarModo(m: ModoEstoque) {
    setModo(m);
    setQuantidade(quantidadeInicial(m, atual));
  }
  function trocarVariacao(id: string) {
    setVariacaoId(id);
    setCustoDigitado(null);
    setQuantidade(quantidadeInicial(modo, variacoes.find((v) => v.id === id)?.estoque ?? 0));
  }

  function enviar() {
    const f = new FormData();
    f.set("produto_id", produto.id);
    if (variacao) f.set("variacao_id", variacao.id);
    f.set("observacoes", observacoes);
    if (modo === "contagem") {
      f.set("novo_estoque", String(quantidade));
    } else {
      f.set("quantidade", String(quantidade));
      f.set("data", data);
    }
    if (modo === "saida") f.set("motivo", motivo);
    if (modo === "entrada") {
      f.set("valor_unitario", String(custoValido ?? 0));
      if (fornecedorId && fornecedorId !== NOVO_FORNECEDOR) f.set("fornecedor_id", fornecedorId);
      if (fornecedorId === NOVO_FORNECEDOR) f.set("fornecedor_nome", fornecedorNome);
    }
    const acao = modo === "entrada" ? registrarEntradaEstoque : modo === "saida" ? registrarSaidaEstoque : ajustarEstoque;
    run(() => acao(f), {
      onSuccess: aoConcluir,
      desfazer: ({ id, dados }) => (id ? () => run(() => desfazerMovimentoEstoque({ movimentoId: id, produtoId: produto.id, custoAntes: dados?.custoAntes ?? null })) : undefined),
    });
  }

  const rotuloBotao =
    modo === "contagem"
      ? "Acertar contagem"
      : quantidade > 0
        ? `${modo === "entrada" ? "Dar entrada em" : "Tirar"} ${quantidade} ${produto.unidade}`
        : modo === "entrada"
          ? "Dar entrada"
          : "Tirar do estoque";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!pode || isPending) return;
        if (modo === "entrada" && custoValido === null) setFaltouCusto(true);
        else enviar();
      }}
      className="flex flex-col gap-5"
    >
      <Segmentado rotulo="O que fazer" valor={modo} opcoes={MODOS} onMudar={trocarModo} />

      <div className="flex flex-col gap-1.5 pt-1">
        <Contador valor={quantidade} onMudar={setQuantidade} rotulo={modo === "contagem" ? "Quantas unidades você contou" : "Quantidade"} />
        <p aria-live="polite" className={`text-center text-[15px] tabular-nums ${semSaldo ? "text-danger" : "text-ink-muted"}`}>
          <Resultado modo={modo} atual={atual} depois={depois} semSaldo={semSaldo} />
        </p>
      </div>

      <div className="border-y border-line empty:hidden">
        {variacoes.length > 0 && (
          <LinhaCampo rotulo="Variação">
            <SelecaoLinha
              rotulo="Variação"
              valor={variacaoId}
              opcoes={variacoes.map((v) => ({ valor: v.id, label: `${v.nome_combinacao} (${v.estoque})` }))}
              onMudar={trocarVariacao}
            />
          </LinhaCampo>
        )}
        {modo === "entrada" && (
          <>
            <LinhaCampo rotulo="Custo por unidade">
              <CampoDinheiro key={variacaoId} value={custo} onChange={setCustoDigitado} placeholder="0,00" aria-label="Custo por unidade" className={valorLinha} />
            </LinhaCampo>
            <LinhaCampo
              rotulo="Fornecedor"
              extra={
                fornecedorId === NOVO_FORNECEDOR && (
                  <input
                    value={fornecedorNome}
                    onChange={(e) => setFornecedorNome(e.target.value)}
                    aria-label="Nome do fornecedor"
                    placeholder="Nome do fornecedor"
                    className={valorLinha}
                  />
                )
              }
            >
              <SelecaoLinha
                rotulo="Fornecedor"
                valor={fornecedorId}
                opcoes={[
                  { valor: "", label: "Nenhum" },
                  ...fornecedores.map((f) => ({ valor: f.id, label: f.nome })),
                  { valor: NOVO_FORNECEDOR, label: "Digitar o nome" },
                ]}
                onMudar={setFornecedorId}
              />
            </LinhaCampo>
            <LinhaCampo rotulo="Sai do caixa">
              <span className="block text-right text-[17px] font-semibold tabular-nums text-ink">{formatBRL(quantidade * (custoValido ?? 0))}</span>
            </LinhaCampo>
          </>
        )}
        {detalhes && (
          <>
            {modo !== "contagem" && (
              <LinhaCampo rotulo="Data">
                <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} aria-label="Data" className={valorLinha} />
              </LinhaCampo>
            )}
            <LinhaCampo rotulo="Observação">
              <input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Opcional" aria-label="Observação" className={valorLinha} />
            </LinhaCampo>
          </>
        )}
      </div>

      {modo === "saida" && <Segmentado rotulo="Motivo" valor={motivo} opcoes={MOTIVOS} onMudar={setMotivo} />}

      {faltouCusto && modo === "entrada" && custoValido === null && <ErrorMessage>Informe quanto você pagou por unidade.</ErrorMessage>}

      <div className="flex flex-col items-center gap-2">
        <button type="submit" disabled={!pode || isPending} className={`${btnPrimary} w-full py-3`}>
          <RotuloAcao pendente={isPending} ocupado="Salvando...">
            {rotuloBotao}
          </RotuloAcao>
        </button>
        {!detalhes && (
          <button type="button" onClick={() => setDetalhes(true)} className="rounded-lg px-3 py-2 text-[15px] font-medium text-brand-text hover:underline">
            {modo === "contagem" ? "Pôr observação" : "Mudar data ou pôr observação"}
          </button>
        )}
      </div>
    </form>
  );
}

// O que acontece com o estoque, antes de salvar.
function Resultado({ modo, atual, depois, semSaldo }: { modo: ModoEstoque; atual: number; depois: number; semSaldo: boolean }) {
  const forte = (n: number) => <b className="font-semibold text-ink">{n}</b>;
  if (semSaldo) return <>{atual <= 0 ? "Não tem nada em estoque" : `Só tem ${atual} em estoque`}</>;
  if (modo === "contagem") {
    if (atual < 0) return <>Conte na prateleira. Vai ficar com {forte(depois)}</>;
    const d = depois - atual;
    if (d === 0) return <>Igual ao que o app mostra</>;
    const texto = d > 0 ? (d === 1 ? "sobra 1" : `sobram ${d}`) : d === -1 ? "falta 1" : `faltam ${-d}`;
    return (
      <>
        O app mostra {atual}, <b className="font-semibold text-ink">{texto}</b>
      </>
    );
  }
  const tem = atual < 0 ? (atual === -1 ? "Falta 1" : `Faltam ${-atual}`) : `Tem ${atual}`;
  if (depois < 0) return <>{tem}, ainda {depois === -1 ? "vai faltar 1" : `vão faltar ${-depois}`}</>;
  return (
    <>
      {tem}, vai ficar com {forte(depois)}
    </>
  );
}
