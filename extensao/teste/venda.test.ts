import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assinaturaDaVenda,
  canalPadrao,
  CANAIS_SUGERIDOS,
  emCentavos,
  erroDaVenda,
  filtrarClientes,
  FORMAS_SUGERIDAS,
  lerPreco,
  mascaraDinheiro,
  soDigitos,
  somarMeses,
  sugestoesExtras,
  totalDaVenda,
  validarVendaRapida,
  type TipoPagamento,
} from "../src/venda.ts";

const U = "3f2b1c4d-0000-4000-8000-000000000001";
const P = "3f2b1c4d-0000-4000-8000-000000000002";
const V = "3f2b1c4d-0000-4000-8000-000000000003";
const base = () => ({
  chave: U,
  itens: [{ produto_id: P, variacao_id: null as string | null, quantidade: 2, preco_unitario: 49.9 }],
  formaPagamentoId: null as string | null,
  formaNome: null as string | null,
  canalId: null as string | null,
  canalNome: null as string | null,
  clienteId: null as string | null,
  clienteNome: null as string | null,
  desconto: 0,
  outrosGastos: 0,
  tipoPagamento: "a_vista" as TipoPagamento,
  numeroParcelas: 1,
  primeiroVencimento: null as string | null,
  entrada: 0,
  data: null as string | null,
});

test("lerPreco aceita vírgula, ponto e milhar", () => {
  assert.equal(lerPreco("49,90"), 49.9);
  assert.equal(lerPreco("49.90"), 49.9);
  assert.equal(lerPreco("1.234,56"), 1234.56);
  assert.equal(lerPreco("R$ 10"), 10);
  assert.equal(lerPreco("0"), 0);
  assert.ok(Number.isNaN(lerPreco("")));
  assert.ok(Number.isNaN(lerPreco("abc")));
  assert.ok(Number.isNaN(lerPreco("-5")));
  assert.ok(Number.isNaN(lerPreco("1,234")));
});

test("total em centavos exatos", () => {
  assert.equal(totalDaVenda([{ quantidade: 1, preco_unitario: 0.1 }, { quantidade: 1, preco_unitario: 0.2 }]), 0.3);
  assert.equal(totalDaVenda([{ quantidade: 3, preco_unitario: 19.99 }]), 59.97);
  assert.equal(emCentavos(49.9), 4990);
});

test("cliente pelo nome sem acento ou pelo telefone só com dígitos", () => {
  const lista = [
    { id: "1", nome: "João da Silva", telefone: "(11) 98765-4321" },
    { id: "2", nome: "Maria Souza", telefone: null },
    { id: "3", nome: "Joana", telefone: "11 91234 0000" },
  ];
  assert.deepEqual(filtrarClientes(lista, "joao").map((c) => c.id), ["1"]);
  assert.deepEqual(filtrarClientes(lista, "silva jo").map((c) => c.id), ["1"]);
  assert.deepEqual(filtrarClientes(lista, "98765").map((c) => c.id), ["1"]);
  assert.deepEqual(filtrarClientes(lista, "(11) 9876").map((c) => c.id), ["1"]);
  assert.deepEqual(filtrarClientes(lista, "11").map((c) => c.id), [], "2 dígitos ainda não buscam telefone nem nome");
  assert.deepEqual(filtrarClientes(lista, "").map((c) => c.id), []);
  assert.equal(soDigitos("(11) 9-8"), "1198");
});

test("canal padrão é o WhatsApp da conta, se existir", () => {
  assert.equal(canalPadrao([{ id: "a", nome: "Instagram" }, { id: "b", nome: "Whatsapp" }])?.id, "b");
  assert.equal(canalPadrao([{ id: "a", nome: "Grupo do WhatsApp" }])?.id, "a");
  assert.equal(canalPadrao([{ id: "a", nome: "Instagram" }]), null);
  assert.equal(canalPadrao([]), null);
});

test("assinatura muda quando a venda muda e não muda à toa", () => {
  const { chave: _chave, ...v } = base();
  const a = assinaturaDaVenda(v);
  assert.equal(a, assinaturaDaVenda({ ...v, clienteNome: "  " }));
  assert.equal(a, assinaturaDaVenda({ ...v, itens: [{ ...v.itens[0], preco_unitario: 49.900000001 }] }));
  assert.equal(a, assinaturaDaVenda({ ...v, numeroParcelas: 3, entrada: 10, primeiroVencimento: "2027-01-01" }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, itens: [{ ...v.itens[0], quantidade: 3 }] }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, itens: [{ ...v.itens[0], preco_unitario: 50 }] }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, canalId: U }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, formaNome: "Pix" }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, canalNome: "WhatsApp" }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, clienteNome: "Ana" }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, desconto: 5 }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, outrosGastos: 2 }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, data: "2026-12-01" }));
  assert.notEqual(a, assinaturaDaVenda({ ...v, tipoPagamento: "a_prazo", numeroParcelas: 2 }));
});

test("validação aceita a venda certa", () => {
  const r = validarVendaRapida({
    ...base(),
    itens: [{ produto_id: P, variacao_id: V, quantidade: 1, preco_unitario: 10.005 }],
    clienteNome: "  Ana   Lima ",
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.dados.itens[0].preco_unitario, 10.01);
    assert.equal(r.dados.clienteNome, "Ana Lima");
  }
});

test("validação recusa o que não é venda rápida", () => {
  const item = base().itens[0];
  const ruins: unknown[] = [
    null,
    "x",
    { ...base(), chave: "nao-e-uuid" },
    { ...base(), chave: undefined },
    { ...base(), itens: [] },
    { ...base(), itens: "x" },
    { ...base(), itens: Array.from({ length: 51 }, () => item) },
    { ...base(), itens: [{ ...item, produto_id: "1 or 1=1" }] },
    { ...base(), itens: [{ ...item, variacao_id: "x" }] },
    { ...base(), itens: [{ ...item, quantidade: 0 }] },
    { ...base(), itens: [{ ...item, quantidade: 1.5 }] },
    { ...base(), itens: [{ ...item, quantidade: "2" }] },
    { ...base(), itens: [{ ...item, preco_unitario: -1 }] },
    { ...base(), itens: [{ ...item, preco_unitario: Number.NaN }] },
    { ...base(), itens: [{ ...item, preco_unitario: 1e12 }] },
    { ...base(), canalId: "canal" },
    { ...base(), formaPagamentoId: 5 },
    { ...base(), clienteId: "x" },
    { ...base(), clienteNome: 123 },
    { ...base(), clienteNome: "a".repeat(121) },
  ];
  for (const r of ruins) assert.equal(validarVendaRapida(r).ok, false, JSON.stringify(r)?.slice(0, 80));
});

test("validação ignora campo extra (dono, encomenda) e aplica padrões da 0.7.0", () => {
  const r = validarVendaRapida({
    chave: U,
    itens: base().itens,
    formaPagamentoId: null,
    canalId: null,
    clienteId: null,
    clienteNome: null,
    owner_id: P,
    encomenda: true,
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(Object.keys(r.dados).sort(), [
      "canalId",
      "canalNome",
      "chave",
      "clienteId",
      "clienteNome",
      "data",
      "desconto",
      "entrada",
      "formaNome",
      "formaPagamentoId",
      "itens",
      "numeroParcelas",
      "outrosGastos",
      "primeiroVencimento",
      "tipoPagamento",
    ]);
    assert.equal(r.dados.tipoPagamento, "a_vista");
    assert.equal(r.dados.numeroParcelas, 1);
    assert.equal(r.dados.desconto, 0);
  }
});

test("validação de prazo, desconto, gastos, entrada e data", () => {
  const ok = validarVendaRapida(
    {
      ...base(),
      clienteNome: "Ana",
      formaNome: "Pix",
      canalNome: "WhatsApp",
      desconto: 10,
      outrosGastos: 5,
      tipoPagamento: "a_prazo",
      numeroParcelas: 2,
      entrada: 20,
      primeiroVencimento: "2027-01-02",
      data: "2026-12-02",
    },
    "2026-12-02",
  );
  assert.ok(ok.ok);

  const ruins: unknown[] = [
    { ...base(), desconto: 100 },
    { ...base(), clienteNome: "Ana", tipoPagamento: "a_prazo", entrada: 99.8 },
    { ...base(), tipoPagamento: "a_prazo", clienteNome: null, clienteId: null },
    { ...base(), clienteNome: "Ana", tipoPagamento: "a_prazo", numeroParcelas: 0 },
    { ...base(), clienteNome: "Ana", tipoPagamento: "a_prazo", numeroParcelas: 61 },
    { ...base(), clienteNome: "Ana", tipoPagamento: "a_prazo", primeiroVencimento: "2026-02-30" },
    { ...base(), data: "2026-12-03" },
    { ...base(), formaNome: "a".repeat(61) },
    { ...base(), canalNome: "a".repeat(61) },
  ];
  for (const r of ruins) assert.equal(validarVendaRapida(r, "2026-12-02").ok, false, JSON.stringify(r)?.slice(0, 80));
});

test("helpers compartilhados: mascaraDinheiro, somarMeses e sugestoesExtras", () => {
  assert.equal(mascaraDinheiro("1"), "0,01");
  assert.equal(mascaraDinheiro("1250"), "12,50");
  assert.equal(mascaraDinheiro("000"), "");
  assert.equal(somarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(somarMeses("2026-12-15", 1), "2027-01-15");
  assert.ok(!sugestoesExtras([{ nome: "Marketplace" }], CANAIS_SUGERIDOS).includes("Facebook Marketplace"));
  assert.ok(!sugestoesExtras([{ nome: "pix" }], FORMAS_SUGERIDAS).includes("Pix"));
});

test("erros claros de estoque, limite e sessão", () => {
  assert.match(erroDaVenda("estoque insuficiente para Torneira: tem 1, pediu 2"), /^Estoque insuficiente para Torneira: tem 1, pediu 2\. Ajuste/);
  assert.match(
    erroDaVenda("Você chegou ao limite de 30 vendas por mês do plano grátis. Assine o plano Marcon para vender sem limite."),
    /limite de 30 vendas/,
  );
  assert.equal(erroDaVenda("não autenticado"), "Sua sessão acabou. Entre de novo.");
  assert.match(erroDaVenda(""), /Tente de novo/);
});
