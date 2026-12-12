-- Desfazer um movimento de estoque recém lançado (o botão "Desfazer" do aviso).
--
-- desfazer_movimento_estoque apaga o movimento, devolve a quantidade ao estoque e, se era compra, tira a
-- saída do caixa e volta o custo médio de antes. Tudo numa transação só.
-- Só vale para o dono, por 10 minutos, e só para os tipos que a janela de estoque cria (compra e ajuste).
-- Não vale se o estoque do item teve outro movimento depois (a conta dele partiu deste), nem para compra de
-- pedido (que tem caixa e contas a pagar próprios).
-- movimentos_estoque.custo_anterior guarda o custo de antes da compra: um gatilho preenche na gravação,
-- quando produto ou variação já está travado e ainda com o custo antigo. Nulo na variação = usava o do produto.
-- O estoque volta pela diferença, não pelo valor antigo: venda feita no meio continua descontada.
-- Idempotente.

alter table movimentos_estoque add column if not exists custo_anterior numeric;

create or replace function guardar_custo_anterior()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.custo_anterior := null;
  if new.tipo = 'compra' then
    if new.variacao_id is not null then
      select custo into new.custo_anterior from produto_variacoes where id = new.variacao_id and owner_id = new.owner_id;
    else
      select custo into new.custo_anterior from produtos where id = new.produto_id and owner_id = new.owner_id;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function guardar_custo_anterior() from public, anon, authenticated;

drop trigger if exists movimentos_estoque_custo_anterior on movimentos_estoque;
create trigger movimentos_estoque_custo_anterior
  before insert on movimentos_estoque
  for each row execute function guardar_custo_anterior();

-- primeira forma desta função (só chegou ao Staging): recebia o custo de quem chamava
drop function if exists desfazer_movimento_estoque(uuid, numeric);

create or replace function desfazer_movimento_estoque(p_movimento_id uuid)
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
  if exists (
    select 1 from movimentos_estoque m
      where m.owner_id = auth.uid()
        and m.produto_id = v_mov.produto_id
        and m.variacao_id is not distinct from v_mov.variacao_id
        and m.id <> v_mov.id
        and m.created_at >= v_mov.created_at
  ) then
    raise exception 'o estoque mudou depois disso, acerte pela contagem';
  end if;
  if v_mov.tipo = 'compra' and v_mov.valor_unitario > 0 and not exists (
    select 1 from lancamentos_caixa where movimento_estoque_id = v_mov.id and owner_id = auth.uid()
  ) then
    raise exception 'essa compra veio de um pedido, desfaça pelo pedido';
  end if;

  if v_mov.variacao_id is not null then
    -- custo nulo na variação quer dizer "usa o do produto"
    update produto_variacoes
      set estoque = estoque - v_mov.quantidade,
          custo = case when v_mov.tipo = 'compra' then v_mov.custo_anterior else custo end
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
          custo = case when v_mov.tipo = 'compra' then coalesce(v_mov.custo_anterior, custo) else custo end,
          updated_at = now()
      where id = v_mov.produto_id and owner_id = auth.uid();
  end if;

  delete from lancamentos_caixa where movimento_estoque_id = v_mov.id and owner_id = auth.uid();
  delete from movimentos_estoque where id = v_mov.id and owner_id = auth.uid();
end;
$$;

revoke execute on function desfazer_movimento_estoque(uuid) from public, anon;
grant execute on function desfazer_movimento_estoque(uuid) to authenticated;
