-- Roteiro da 0089 (versões de anúncio, fotos por versão e limite). Roda no Staging depois da migration.
-- Sempre desfaz tudo: o último comando é um RAISE EXCEPTION com o resultado ("oks=7 falhas={}" é sucesso).
-- Precisa de um dono com uma foto de produto e de outra conta. Não testa o limite do grátis (depende do plano da conta).
do $t$
declare
  a uuid; b uuid; p uuid; f uuid; p2 uuid; an uuid; plano text; mx int; n int := 0;
  oks int := 0; falhas text[] := '{}'; r text;
begin
  select pf.owner_id, pf.produto_id, pf.id into a, p, f from produto_fotos pf order by created_at limit 1;
  select id into p2 from produtos where owner_id = a and id <> p limit 1;
  select id into b from auth.users where id <> a limit 1;
  plano := plano_do_usuario(a);
  mx := (limites_do_plano(plano) ->> 'anuncios_por_produto')::int;
  if eh_admin(a) then mx := null; end if;
  -- limite de versões por produto
  begin
    for i in 1..5 loop
      insert into produto_anuncios (owner_id, produto_id) values (a, p2);
      n := n + 1;
    end loop;
  exception when others then r := sqlerrm;
  end;
  if mx is null then
    if n = 5 then oks := oks + 1; else falhas := falhas || 'limite admin sem teto'; end if;
  elsif n = mx and (r like '%versão%' or r like '%Limite%') then oks := oks + 1;
  else falhas := falhas || format('limite plano=%s max=%s criou=%s msg=%s', plano, mx, n, r); end if;
  select id into an from produto_anuncios where produto_id = p2 limit 1;
  if an is null then insert into produto_anuncios (owner_id, produto_id) values (a, p2) returning id into an; end if;
  -- foto de outro produto do mesmo dono
  begin
    insert into anuncio_fotos (owner_id, anuncio_id, foto_id) values (a, an, f);
    falhas := falhas || 'aceitou foto de outro produto';
  exception when others then
    if sqlerrm like '%outro produto%' then oks := oks + 1; else falhas := falhas || 'outro produto: ' || sqlerrm; end if;
  end;
  -- dono errado
  begin
    insert into anuncio_fotos (owner_id, anuncio_id, foto_id) values (b, an, f);
    falhas := falhas || 'aceitou dono errado';
  exception when others then
    if sqlerrm like '%não encontrado%' then oks := oks + 1; else falhas := falhas || 'dono errado: ' || sqlerrm; end if;
  end;
  -- o dono escolhe a foto certa, com repetida (vira uma só)
  insert into produto_anuncios (owner_id, produto_id) select a, p where not exists (select 1 from produto_anuncios where produto_id = p);
  select id into an from produto_anuncios where produto_id = p limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform definir_fotos_anuncio(an, array[f, f]);
    select count(*) into n from anuncio_fotos where anuncio_id = an;
    if n = 1 then oks := oks + 1; else falhas := falhas || 'dedupe n=' || n; end if;
  exception when others then falhas := falhas || 'rpc: ' || sqlerrm;
  end;
  -- foto que não existe mais: mensagem de tela
  begin
    perform definir_fotos_anuncio(an, array[gen_random_uuid()]);
    falhas := falhas || 'aceitou foto inexistente';
  exception when others then
    if sqlerrm like '%não existe mais%' then oks := oks + 1; else falhas := falhas || 'inexistente: ' || sqlerrm; end if;
  end;
  -- outra conta não vê nem mexe
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from anuncio_fotos;
  if n = 0 then oks := oks + 1; else falhas := falhas || 'outra conta viu ' || n; end if;
  begin
    perform definir_fotos_anuncio(an, '{}');
    falhas := falhas || 'outra conta mexeu';
  exception when others then oks := oks + 1;
  end;
  reset role;
  raise exception 'RESULTADO oks=% falhas=% plano=% max=%', oks, falhas, plano, mx;
end $t$;
