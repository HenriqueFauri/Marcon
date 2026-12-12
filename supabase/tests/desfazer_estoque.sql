-- Roteiro da 0090 (desfazer movimento de estoque). Roda no Staging depois da migration.
-- Sempre desfaz tudo: o último comando é um RAISE EXCEPTION com o resultado ("oks=12 falhas={}" é sucesso).
-- Precisa de um dono com um produto com variação e de outra conta. Cria o produto simples que usa.
do $t$
declare
  a uuid; b uuid; p uuid; pv uuid; v uuid; m uuid; e0 int; c0 numeric; e1 int; c1 numeric; n int;
  oks int := 0; falhas text[] := '{}';
begin
  select pv2.owner_id, pv2.produto_id, pv2.id into a, pv, v
    from produto_variacoes pv2 join produtos pr on pr.id = pv2.produto_id and pr.tem_variacoes limit 1;
  select id into b from auth.users where id <> a limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into produtos (owner_id, nome, custo, preco_varejo, estoque_atual) values (a, 'Teste desfazer 0090', 10, 20, 5) returning id into p;

  -- compra: estoque, custo e caixa voltam
  m := registrar_entrada_estoque(p, null, 5, 20);
  select custo into c1 from produtos where id = p;
  perform desfazer_movimento_estoque(m);
  select estoque_atual, custo into e1, c0 from produtos where id = p;
  select count(*) into n from lancamentos_caixa where produto_id = p;
  if c1 = 15 and e1 = 5 and c0 = 10 and n = 0 and not exists (select 1 from movimentos_estoque where id = m) then oks := oks + 1;
  else falhas := falhas || format('compra est=%s custo=%s caixa=%s', e1, c0, n); end if;

  -- segundo toque
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'desfez duas vezes'::text;
  exception when others then if sqlerrm like '%já foi desfeito%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- saída
  m := registrar_saida_estoque(p, null, 2, 'perda');
  perform desfazer_movimento_estoque(m);
  select estoque_atual, custo into e1, c1 from produtos where id = p;
  if e1 = 5 and c1 = 10 then oks := oks + 1; else falhas := falhas || format('saida %s %s', e1, c1); end if;

  -- contagem, com uma venda no meio: volta pela diferença
  perform ajustar_estoque(p, null, 9);
  update produtos set estoque_atual = estoque_atual - 1 where id = p;
  select id into m from movimentos_estoque where produto_id = p and tipo = 'ajuste';
  perform desfazer_movimento_estoque(m);
  select estoque_atual into e1 from produtos where id = p;
  if e1 = 4 then oks := oks + 1; else falhas := falhas || format('contagem %s', e1); end if;

  -- outra compra depois trava a primeira
  m := registrar_entrada_estoque(p, null, 1, 10);
  perform registrar_entrada_estoque(p, null, 1, 10);
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'desfez compra antiga'::text;
  exception when others then if sqlerrm like '%mudou depois%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- contagem refeita trava a primeira
  perform ajustar_estoque(p, null, 30);
  select id into m from movimentos_estoque where produto_id = p and quantidade > 20;
  perform ajustar_estoque(p, null, 7);
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'desfez contagem antiga'::text;
  exception when others then if sqlerrm like '%mudou depois%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- compra de pedido (sem caixa ligado) fica fora
  insert into produtos (owner_id, nome, custo, preco_varejo, estoque_atual) values (a, 'Teste desfazer 0090 b', 10, 20, 5) returning id into p;
  m := registrar_entrada_estoque(p, null, 1, 10, hoje_br(), null, null, null, false);
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'desfez pedido'::text;
  exception when others then if sqlerrm like '%veio de um pedido%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- custo de antes é o do banco, não o que alguém gravar no insert
  if (select custo_anterior from movimentos_estoque where id = m) = 10 then oks := oks + 1; else falhas := falhas || 'custo anterior'::text; end if;

  -- passou do prazo
  insert into produtos (owner_id, nome, custo, preco_varejo, estoque_atual) values (a, 'Teste desfazer 0090 c', 10, 20, 5) returning id into p;
  m := registrar_saida_estoque(p, null, 1, 'uso');
  update movimentos_estoque set created_at = now() - interval '11 minutes' where id = m;
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'desfez fora do prazo'::text;
  exception when others then if sqlerrm like '%não dá mais%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- variação: custo nulo volta a nulo
  update produto_variacoes set custo = null where id = v;
  select estoque into e0 from produto_variacoes where id = v;
  m := registrar_entrada_estoque(pv, v, 3, 7);
  perform desfazer_movimento_estoque(m);
  select estoque, custo into e1, c1 from produto_variacoes where id = v;
  if e1 = e0 and c1 is null then oks := oks + 1; else falhas := falhas || format('variacao %s/%s %s', e1, e0, c1); end if;

  -- outra conta
  m := registrar_saida_estoque(p, null, 1, 'uso');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform desfazer_movimento_estoque(m); falhas := falhas || 'outra conta desfez'::text;
  exception when others then if sqlerrm like '%já foi desfeito%' then oks := oks + 1; else falhas := falhas || sqlerrm; end if; end;

  -- anônimo não executa
  if not has_function_privilege('anon', 'desfazer_movimento_estoque(uuid)', 'execute') then oks := oks + 1; else falhas := falhas || 'anon executa'::text; end if;

  raise exception 'oks=% falhas=%', oks, falhas;
end
$t$;
