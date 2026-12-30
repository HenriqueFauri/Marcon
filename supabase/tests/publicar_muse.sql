-- Roteiro da 0092 e da 0093 (publicar pelo Muse). Roda no Staging depois das migrations.
-- Sempre desfaz tudo: o último comando é um RAISE EXCEPTION com o resultado ("falhas={}" é sucesso, com oks=31).
-- Precisa de um dono com uma foto de produto e de outra conta.
do $t$
declare
  a uuid; b uuid; p uuid; an uuid; item uuid; oks int := 0; falhas text[] := '{}';
  j jsonb; x jsonb; r text; n int; quem uuid;
  h1 text := repeat('a', 64); h2 text := repeat('b', 64);
  lk text := 'https://www.facebook.com/marketplace/item/123456/';
begin
  select pf.owner_id, pf.produto_id into a, p from produto_fotos pf
    where pf.path like pf.owner_id::text || '/%' order by pf.created_at limit 1;
  select id into b from auth.users where id <> a limit 1;
  update produtos set status = 'ativo', preco_varejo = 99.9 where id = p;
  select id into an from produto_anuncios where produto_id = p and owner_id = a order by created_at limit 1;
  if an is null then insert into produto_anuncios (owner_id, produto_id) values (a, p) returning id into an; end if;
  update produto_anuncios set variacao_id = null, titulo = 'Título de teste', descricao = 'Descrição de teste', condicao = null where id = an;
  delete from muse_fila where owner_id = a;

  -- 1: sem marcar, nada sai
  j := muse_fila_do_dono(a);
  if jsonb_array_length(j -> 'itens') = 0 then oks := oks + 1; else falhas := falhas || 'saiu sem marcar'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  -- 2: condição obrigatória
  begin
    perform muse_marcar(an, 'qualquer');
    falhas := falhas || 'aceitou condição inválida';
  exception when others then
    if sqlerrm like '%condição%' then oks := oks + 1; else falhas := falhas || 'condição: ' || sqlerrm; end if;
  end;
  reset role;
  -- 3: sem título não marca
  update produto_anuncios set titulo = '  ' where id = an;
  set local role authenticated;
  begin
    perform muse_marcar(an, 'novo');
    falhas := falhas || 'marcou sem título';
  exception when others then
    if sqlerrm like '%título%' then oks := oks + 1; else falhas := falhas || 'sem título: ' || sqlerrm; end if;
  end;
  reset role;
  update produto_anuncios set titulo = 'Título de teste' where id = an;
  set local role authenticated;
  -- sem condição no anúncio não marca, e a tela sabe que falta
  begin
    perform muse_marcar(an);
    falhas := falhas || 'marcou sem condição';
  exception when others then
    if sqlerrm like '%condição%' then oks := oks + 1; else falhas := falhas || 'sem condição: ' || sqlerrm; end if;
  end;
  select e into x from jsonb_array_elements(muse_situacao(p)) e where e ->> 'anuncio_id' = an::text;
  if x ->> 'condicao' is null and x ->> 'status' = 'nao_marcado' then oks := oks + 1; else falhas := falhas || 'situação sem condição'; end if;
  -- o texto salvo sem a condição não apaga a que já estava, e a inválida é recusada
  perform salvar_anuncio_versao(an, p, null, null, 'Título de teste', 'Descrição de teste', 'usado_bom');
  perform salvar_anuncio_versao(p_id => an, p_produto_id => p, p_canal_id => null, p_variacao_id => null, p_titulo => 'Título de teste', p_descricao => 'Descrição de teste');
  if (select condicao from produto_anuncios where id = an) = 'usado_bom' then oks := oks + 1; else falhas := falhas || 'salvar perdeu a condição'; end if;
  begin
    perform salvar_anuncio_versao(an, p, null, null, 'Título de teste', 'Descrição de teste', 'qualquer');
    falhas := falhas || 'salvou condição inválida';
  exception when check_violation then oks := oks + 1;
  end;
  -- com a condição no anúncio, marcar não pede mais nada
  r := muse_marcar(an);
  if r = 'na_fila' and exists (select 1 from muse_fila where anuncio_id = an and condicao = 'usado_bom')
  then oks := oks + 1; else falhas := falhas || 'marcar com a condição do anúncio'; end if;
  -- 4: marca (o app antigo manda a condição: vale para o anúncio também)
  perform muse_marcar(an, 'novo');
  if (select condicao from produto_anuncios where id = an) is distinct from 'novo' then falhas := falhas || 'condição não foi para o anúncio'; end if;
  x := muse_situacao(p);
  if exists (select 1 from jsonb_array_elements(x) e where e ->> 'anuncio_id' = an::text and e ->> 'status' = 'pendente')
  then oks := oks + 1; else falhas := falhas || 'situação após marcar'; end if;
  -- 5: a tela não chama as funções do conector nem escreve na tabela
  n := 0;
  begin perform muse_fila_do_dono(a); exception when insufficient_privilege then n := n + 1; end;
  begin perform muse_registrar(a, gen_random_uuid(), lk); exception when insufficient_privilege then n := n + 1; end;
  begin perform muse_autenticar(h1); exception when insufficient_privilege then n := n + 1; end;
  begin perform muse_dados(an, a); exception when insufficient_privilege then n := n + 1; end;
  begin perform muse_entregues(a, array[gen_random_uuid()]); exception when insufficient_privilege then n := n + 1; end;
  if n = 5 then oks := oks + 1; else falhas := falhas || 'logado chamou função do conector ' || n; end if;
  -- 6: nem insere, altera, apaga ou esvazia a fila direto
  n := 0;
  begin update muse_fila set status = 'publicado' where owner_id = a; exception when insufficient_privilege then n := n + 1; end;
  begin
    insert into muse_fila (owner_id, produto_id, anuncio_id, condicao) values (a, p, gen_random_uuid(), 'novo');
  exception when insufficient_privilege then n := n + 1;
  end;
  begin delete from muse_fila where owner_id = a; exception when insufficient_privilege then n := n + 1; end;
  begin truncate muse_fila; exception when insufficient_privilege then n := n + 1; end;
  if n = 4 then oks := oks + 1; else falhas := falhas || 'escreveu direto na fila ' || n; end if;
  -- 7: outra conta não marca, não vê, não desmarca
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin
    perform muse_marcar(an, 'novo');
    falhas := falhas || 'outra conta marcou';
  exception when others then
    if sqlerrm like '%não encontrado%' then oks := oks + 1; else falhas := falhas || 'outra conta: ' || sqlerrm; end if;
  end;
  perform muse_desmarcar(an);
  select count(*) into n from muse_fila where anuncio_id = an;
  if n = 0 and jsonb_array_length(muse_situacao(p)) = 0 then oks := oks + 1; else falhas := falhas || 'outra conta viu'; end if;
  reset role;
  -- 8: visitante não chama
  set local role anon;
  begin
    perform muse_marcar(an, 'novo');
    falhas := falhas || 'visitante marcou';
  exception when insufficient_privilege then oks := oks + 1;
  end;
  reset role;

  -- trocar a condição no anúncio já vale para quem está na fila
  update produto_anuncios set condicao = 'seminovo' where id = an;
  if muse_fila_do_dono(a) -> 'itens' -> 0 ->> 'condicao' = 'seminovo' then oks := oks + 1; else falhas := falhas || 'fila com a condição antiga'; end if;
  update produto_anuncios set condicao = 'novo' where id = an;

  -- 9: o conector recebe só os campos do anúncio
  set local role service_role;
  j := muse_fila_do_dono(a);
  x := j -> 'itens' -> 0;
  item := (x ->> 'item_id')::uuid;
  if jsonb_array_length(j -> 'itens') = 1
     and (select array_agg(k order by k) from jsonb_object_keys(x) k)
         = array['categoria', 'condicao', 'descricao', 'fotos', 'item_id', 'ja_entregue_em', 'preco', 'titulo']
     and x ->> 'ja_entregue_em' is null and jsonb_array_length(x -> 'fotos') between 1 and 10
  then oks := oks + 1; else falhas := falhas || ('fila: ' || j::text); end if;
  -- 10: só a entrega confirmada marca o item, e outra conta não consegue confirmar
  perform muse_entregues(b, array[item]);
  j := muse_fila_do_dono(a);
  if j -> 'itens' -> 0 ->> 'ja_entregue_em' is null then oks := oks + 1; else falhas := falhas || 'marcou sem confirmar'; end if;
  perform muse_entregues(a, array[item]);
  j := muse_fila_do_dono(a);
  if j -> 'itens' -> 0 ->> 'ja_entregue_em' is not null then oks := oks + 1; else falhas := falhas || 'sem ja_entregue_em'; end if;
  if jsonb_array_length(muse_fila_do_dono(b) -> 'itens') = 0 and muse_registrar(b, item, lk) = 'nao_encontrado'
  then oks := oks + 1; else falhas := falhas || 'vazou para outra conta'; end if;
  -- 12: link só do Facebook
  if muse_registrar(a, item, 'http://facebook.com/x') = 'link_invalido'
     and muse_registrar(a, item, 'https://facebook.com.golpe.com/x') = 'link_invalido'
     and muse_registrar(a, item, 'https://facebook.com@golpe.com/x') = 'link_invalido'
     and muse_registrar(a, item, 'javascript:alert(1)') = 'link_invalido'
  then oks := oks + 1; else falhas := falhas || 'aceitou link inválido'; end if;
  -- 13: registra uma vez só
  if muse_registrar(a, item, lk) = 'registrado' and muse_registrar(a, item, lk) = 'ja_registrado'
     and muse_registrar(a, item, lk || 'outro') = 'outro_link'
  then oks := oks + 1; else falhas := falhas || 'registro repetido'; end if;
  -- 14: saiu da fila e gravou a publicação do produto
  if jsonb_array_length(muse_fila_do_dono(a) -> 'itens') = 0
     and exists (select 1 from anuncio_publicacoes ap where ap.produto_id = p and ap.owner_id = a and ap.link = 'https://www.facebook.com/marketplace/item/123456/')
  then oks := oks + 1; else falhas := falhas || 'não saiu da fila'; end if;
  reset role;

  -- 15: publicada não desmarca, e marcar de novo não republica
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := muse_desmarcar(an);
  if r = 'publicado' and muse_marcar(an, 'seminovo') = 'publicado'
     and exists (select 1 from muse_fila where anuncio_id = an and status = 'publicado' and condicao = 'novo')
     and exists (select 1 from produto_anuncios where id = an and condicao = 'novo')
  then oks := oks + 1; else falhas := falhas || 'republicou'; end if;
  -- publicar de novo não põe na fila o que não pode sair
  reset role;
  update produtos set status = 'inativo' where id = p;
  set local role authenticated;
  begin
    perform muse_publicar_de_novo(an);
    falhas := falhas || 'republicou inativo';
  exception when others then
    if sqlerrm like '%inativo%' then oks := oks + 1; else falhas := falhas || 'inativo: ' || sqlerrm; end if;
  end;
  reset role;
  update produtos set status = 'ativo' where id = p;
  set local role authenticated;
  -- 16: publicar de novo é pedido explícito
  perform muse_publicar_de_novo(an);
  if exists (select 1 from muse_fila where anuncio_id = an and status = 'pendente' and link is null and entregue_em is null)
  then oks := oks + 1; else falhas := falhas || 'publicar de novo'; end if;
  reset role;
  -- 17: produto inativado depois de marcado não sai
  update produtos set status = 'inativo' where id = p;
  if jsonb_array_length(muse_fila_do_dono(a) -> 'itens') = 0 then oks := oks + 1; else falhas := falhas || 'inativo saiu'; end if;
  update produtos set status = 'ativo' where id = p;
  -- 18: desmarcar tira da fila
  set local role authenticated;
  r := muse_desmarcar(an);
  reset role;
  if r = 'desmarcado' and jsonb_array_length(muse_fila_do_dono(a) -> 'itens') = 0
  then oks := oks + 1; else falhas := falhas || 'desmarcar'; end if;

  -- chave
  delete from muse_chaves where owner_id = a;
  set local role authenticated;
  perform muse_gerar_chave(h1, 'mmk_aaaa');
  x := muse_conexao();
  if x ->> 'prefixo' = 'mmk_aaaa' and not (x ? 'hash') then oks := oks + 1; else falhas := falhas || 'conexão'; end if;
  begin
    select count(*) into n from muse_chaves;
    falhas := falhas || 'dono leu a tabela de chaves';
  exception when insufficient_privilege then oks := oks + 1;
  end;
  reset role;
  set local role service_role;
  quem := muse_autenticar(h1);
  reset role;
  set local role authenticated;
  perform muse_gerar_chave(h2, 'mmk_bbbb');
  reset role;
  if quem = a and muse_autenticar(h1) is null and muse_autenticar(h2) = a
  then oks := oks + 1; else falhas := falhas || 'troca de chave'; end if;
  set local role authenticated;
  perform muse_revogar_chave();
  x := muse_conexao();
  reset role;
  if x is null and muse_autenticar(h2) is null then oks := oks + 1; else falhas := falhas || 'revogação'; end if;

  raise exception 'RESULTADO oks=% falhas=%', oks, falhas;
end $t$;
