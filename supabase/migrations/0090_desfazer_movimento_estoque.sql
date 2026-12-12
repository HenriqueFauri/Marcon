-- Desfazer um movimento de estoque recém lançado (o botão "Desfazer" do aviso).
--
-- desfazer_movimento_estoque apaga o movimento, devolve a quantidade ao estoque e, se era compra, tira a
-- saída do caixa e volta o custo médio de antes. Tudo numa transação só.
-- Só vale para o dono, por 10 minutos, e só para os tipos que a janela de estoque cria (compra e ajuste).
-- O custo médio não guarda o valor anterior, então quem chama manda o custo lido antes da entrada. Por isso
-- a compra só se desfaz se nenhuma outra compra do mesmo item entrou depois (o custo dela partiu deste).
-- O estoque volta pela diferença, não pelo valor antigo: venda feita no meio continua descontada.
-- Idempotente.

create or replace function desfazer_movimento_estoque(p_movimento_id uuid, p_custo_anterior numeric default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_mov movimentos_estoque%rowtype;
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  if p_custo_anterior is not null and (p_custo_anterior < 0 or p_custo_anterior = 'NaN'::numeric) then
    raise exception 'custo inválido';
  end if;

  select * into v_mov from movimentos_estoque
    where id = p_movimento_id and owner_id = auth.uid();
  if not found then
    raise exception 'esse movimento já foi desfeito';
  end if;

  -- mesma ordem de trava das outras funções de estoque: produto, depois variação
  perform 1 from produtos where id = v_mov.produto_id and owner_id = auth.uid() for update;
  if not found then
    raise exception 'produto não encontrado';
  end if;

  -- relê já com a trava: dois toques em Desfazer não devolvem duas vezes
  select * into v_mov from movimentos_estoque
    where id = p_movimento_id and owner_id = auth.uid()
    for update;
  if not found then
    raise exception 'esse movimento já foi desfeito';
  end if;
  if v_mov.tipo not in ('compra', 'ajuste') or v_mov.created_at < now() - interval '10 minutes' then
    raise exception 'não dá mais para desfazer, acerte pela contagem';
  end if;
  if v_mov.tipo = 'compra' and exists (
    select 1 from movimentos_estoque m
      where m.owner_id = auth.uid()
        and m.produto_id = v_mov.produto_id
        and m.variacao_id is not distinct from v_mov.variacao_id
        and m.tipo = 'compra'
        and m.id <> v_mov.id
        and m.created_at >= v_mov.created_at
  ) then
    raise exception 'já entrou outra compra depois desta, acerte pela contagem';
  end if;

  if v_mov.variacao_id is not null then
    -- custo nulo na variação quer dizer "usa o do produto"
    update produto_variacoes
      set estoque = estoque - v_mov.quantidade,
          custo = case when v_mov.tipo = 'compra' then p_custo_anterior else custo end
      where id = v_mov.variacao_id and produto_id = v_mov.produto_id and owner_id = auth.uid();
    if not found then
      raise exception 'variação não encontrada';
    end if;
  else
    -- produto que ganhou variações depois: o estoque dele não vale mais
    if exists (select 1 from produtos where id = v_mov.produto_id and tem_variacoes) then
      raise exception 'não dá mais para desfazer, acerte pela contagem';
    end if;
    update produtos
      set estoque_atual = estoque_atual - v_mov.quantidade,
          custo = case when v_mov.tipo = 'compra' then coalesce(p_custo_anterior, custo) else custo end,
          updated_at = now()
      where id = v_mov.produto_id and owner_id = auth.uid();
  end if;

  delete from lancamentos_caixa where movimento_estoque_id = v_mov.id and owner_id = auth.uid();
  delete from movimentos_estoque where id = v_mov.id and owner_id = auth.uid();
end;
$$;

revoke execute on function desfazer_movimento_estoque(uuid, numeric) from public, anon;
grant execute on function desfazer_movimento_estoque(uuid, numeric) to authenticated;
