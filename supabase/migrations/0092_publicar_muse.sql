-- Publicar pelo Muse (protótipo). O revendedor marca QUAIS versões de anúncio vão; o Muse lê essa fila pelo
-- conector (/api/muse), publica no Marketplace e grava o link. Sem linha em muse_fila nada sai.
--
-- 1. muse_chaves: chave de acesso por conta. Só o hash (sha256) fica no banco. Uma chave ativa por vez.
-- 2. muse_fila: versão marcada, condição do item e o que aconteceu (pendente ou publicado).
-- 3. Toda escrita passa por função: as tabelas não têm política de insert, update nem delete.
--    As funções que o conector usa só aceitam a chave de serviço e recebem o dono, que saiu do hash da chave.
-- 4. O que sai é montado em um lugar só (muse_dados). Custo, margem e clientes não são lidos.
-- Idempotente.

-- ---------------------------------------------------------------------------------------------
create table if not exists muse_chaves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  prefixo text not null check (char_length(prefixo) between 4 and 12),
  criada_em timestamptz not null default now(),
  ultimo_uso_em timestamptz,
  revogada_em timestamptz
);
create unique index if not exists muse_chaves_ativa_idx on muse_chaves (owner_id) where revogada_em is null;
-- sem política nem permissão nenhuma: nem o dono lê o hash
alter table muse_chaves enable row level security;
revoke all on table muse_chaves from anon, authenticated;

create table if not exists muse_fila (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  produto_id uuid not null references produtos (id) on delete cascade,
  anuncio_id uuid not null unique references produto_anuncios (id) on delete cascade,
  condicao text not null check (condicao in ('novo_caixa', 'novo', 'seminovo', 'usado_bom', 'usado_marcas')),
  status text not null default 'pendente' check (status in ('pendente', 'publicado')),
  link text check (link is null or char_length(link) <= 500),
  marcado_em timestamptz not null default now(),
  entregue_em timestamptz,
  publicado_em timestamptz
);
create index if not exists muse_fila_owner_idx on muse_fila (owner_id, status, marcado_em);
create index if not exists muse_fila_produto_idx on muse_fila (produto_id);
alter table muse_fila enable row level security;
revoke all on table muse_fila from anon, authenticated;
grant select on table muse_fila to authenticated;
drop policy if exists "muse_fila_select_own" on muse_fila;
create policy "muse_fila_select_own" on muse_fila
  for select to authenticated using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------------------------
-- O que vai no anúncio de uma versão, e o que falta para ela poder ir. Nulo se a versão não é desse dono.
create or replace function muse_dados(p_anuncio uuid, p_owner uuid) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with a as (
    select an.id, an.produto_id, an.variacao_id, an.rotulo,
      nullif(btrim(an.titulo), '') as titulo,
      nullif(btrim(an.descricao), '') as descricao,
      p.nome as produto_nome, p.status::text as produto_status,
      coalesce(v.preco_venda, p.preco_varejo) as preco,
      c.nome as categoria
    from produto_anuncios an
    join produtos p on p.id = an.produto_id and p.owner_id = p_owner
    left join produto_variacoes v on v.id = an.variacao_id and v.produto_id = p.id and v.owner_id = p_owner
    left join categorias c on c.id = p.categoria_id and c.owner_id = p_owner
    where an.id = p_anuncio and an.owner_id = p_owner
  ),
  -- as fotos que a versão escolheu; sem escolha, as do produto (a da variação da versão vem primeiro)
  escolhidas as (
    select f.path, row_number() over (order by af.ordem, f.ordem, f.created_at, f.id) as n
    from a
    join anuncio_fotos af on af.anuncio_id = a.id and af.owner_id = p_owner
    join produto_fotos f on f.id = af.foto_id and f.produto_id = a.produto_id and f.owner_id = p_owner
    where caminho_do_dono(f.path, p_owner)
  ),
  padrao as (
    select f.path, row_number() over (order by (f.variacao_id is distinct from a.variacao_id), f.ordem, f.created_at, f.id) as n
    from a
    join produto_fotos f on f.produto_id = a.produto_id and f.owner_id = p_owner
    where caminho_do_dono(f.path, p_owner)
      and (a.variacao_id is null or f.variacao_id is null or f.variacao_id = a.variacao_id)
  ),
  fotos as (
    select coalesce(jsonb_agg(x.path order by x.n), '[]'::jsonb) as lista
    from (
      select path, n from escolhidas
      union all
      select path, n from padrao where not exists (select 1 from escolhidas)
    ) x
    where x.n <= 10
  )
  select jsonb_build_object(
    'produto_id', a.produto_id,
    'produto_nome', a.produto_nome,
    'rotulo', a.rotulo,
    'titulo', a.titulo,
    'descricao', a.descricao,
    'preco', a.preco,
    'categoria', a.categoria,
    'fotos', fotos.lista,
    'problemas', to_jsonb(array_remove(array[
      case when a.produto_status <> 'ativo' then 'O produto está inativo.' end,
      case when a.titulo is null then 'Escreva o título do anúncio.' end,
      case when a.descricao is null then 'Escreva a descrição do anúncio.' end,
      case when coalesce(a.preco, 0) <= 0 then 'Coloque o preço de venda no produto.' end,
      case when jsonb_array_length(fotos.lista) = 0 then 'Adicione pelo menos uma foto.' end
    ], null))
  )
  from a, fotos;
$$;
revoke execute on function muse_dados(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Ações do revendedor (tela). Todas conferem auth.uid().

-- Marca a versão para ir, ou troca a condição de uma pendente. Devolve 'na_fila' ou, sem mudar nada, 'publicado'.
create or replace function muse_marcar(p_anuncio_id uuid, p_condicao text) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_dados jsonb;
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  if p_condicao is null or p_condicao not in ('novo_caixa', 'novo', 'seminovo', 'usado_bom', 'usado_marcas') then
    raise exception 'Escolha a condição do produto.';
  end if;
  v_dados := muse_dados(p_anuncio_id, v_owner);
  if v_dados is null then raise exception 'Anúncio não encontrado.'; end if;
  if jsonb_array_length(v_dados -> 'problemas') > 0 then
    raise exception '%', v_dados -> 'problemas' ->> 0;
  end if;
  insert into muse_fila (owner_id, produto_id, anuncio_id, condicao)
  values (v_owner, (v_dados ->> 'produto_id')::uuid, p_anuncio_id, p_condicao)
  on conflict (anuncio_id) do update set condicao = excluded.condicao
  where muse_fila.owner_id = v_owner and muse_fila.status = 'pendente';
  return (
    select case when status = 'publicado' then 'publicado' else 'na_fila' end
    from muse_fila where anuncio_id = p_anuncio_id and owner_id = v_owner
  );
end;
$$;

-- Tira da fila. Publicada não sai: a linha é o que impede publicar de novo.
create or replace function muse_desmarcar(p_anuncio_id uuid) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  delete from muse_fila where anuncio_id = p_anuncio_id and owner_id = v_owner and status = 'pendente';
  if exists (select 1 from muse_fila where anuncio_id = p_anuncio_id and owner_id = v_owner) then
    return 'publicado';
  end if;
  return 'desmarcado';
end;
$$;

-- Pedido explícito para anunciar de novo o que já foi publicado (anúncio apagado ou link errado).
create or replace function muse_publicar_de_novo(p_anuncio_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_problema text;
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  if not exists (select 1 from muse_fila where anuncio_id = p_anuncio_id and owner_id = v_owner and status = 'publicado') then
    raise exception 'Esse anúncio não está como publicado.';
  end if;
  -- só volta para a fila o que pode sair
  v_problema := muse_dados(p_anuncio_id, v_owner) -> 'problemas' ->> 0;
  if v_problema is not null then raise exception '%', v_problema; end if;
  update muse_fila
    set status = 'pendente', link = null, publicado_em = null, entregue_em = null, marcado_em = now()
    where anuncio_id = p_anuncio_id and owner_id = v_owner and status = 'publicado';
end;
$$;

-- Com produto: todas as versões dele, marcadas ou não. Sem produto: tudo o que está marcado na conta.
create or replace function muse_situacao(p_produto_id uuid default null) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  return coalesce((
    select jsonb_agg(
      (d.dados - 'fotos' - 'descricao') || jsonb_build_object(
        'anuncio_id', an.id,
        'status', coalesce(f.status, 'nao_marcado'),
        'condicao', f.condicao,
        'link', f.link,
        'marcado_em', f.marcado_em,
        'entregue_em', f.entregue_em,
        'publicado_em', f.publicado_em,
        'total_fotos', jsonb_array_length(d.dados -> 'fotos')
      )
      order by f.marcado_em desc nulls last, an.created_at, an.id
    )
    from produto_anuncios an
    left join muse_fila f on f.anuncio_id = an.id and f.owner_id = v_owner
    cross join lateral (select muse_dados(an.id, v_owner) as dados) d
    where an.owner_id = v_owner
      and d.dados is not null
      and case when p_produto_id is null then f.id is not null else an.produto_id = p_produto_id end
  ), '[]'::jsonb);
end;
$$;

create or replace function muse_gerar_chave(p_hash text, p_prefixo text) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('muse_chaves:' || v_owner::text, 0));
  -- não acumula chave antiga: sobram a nova e a que acabou de ser revogada
  delete from muse_chaves where owner_id = v_owner and revogada_em is not null;
  update muse_chaves set revogada_em = now() where owner_id = v_owner and revogada_em is null;
  insert into muse_chaves (owner_id, hash, prefixo) values (v_owner, p_hash, p_prefixo);
end;
$$;

create or replace function muse_revogar_chave() returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  update muse_chaves set revogada_em = now() where owner_id = auth.uid() and revogada_em is null;
end;
$$;

-- nulo = sem chave ativa. Nunca devolve o hash.
create or replace function muse_conexao() returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('prefixo', prefixo, 'criada_em', criada_em, 'ultimo_uso_em', ultimo_uso_em)
  from muse_chaves
  where owner_id = auth.uid() and revogada_em is null;
$$;

revoke execute on function muse_marcar(uuid, text) from public, anon;
revoke execute on function muse_desmarcar(uuid) from public, anon;
revoke execute on function muse_publicar_de_novo(uuid) from public, anon;
revoke execute on function muse_situacao(uuid) from public, anon;
revoke execute on function muse_gerar_chave(text, text) from public, anon;
revoke execute on function muse_revogar_chave() from public, anon;
revoke execute on function muse_conexao() from public, anon;
grant execute on function muse_marcar(uuid, text) to authenticated;
grant execute on function muse_desmarcar(uuid) to authenticated;
grant execute on function muse_publicar_de_novo(uuid) to authenticated;
grant execute on function muse_situacao(uuid) to authenticated;
grant execute on function muse_gerar_chave(text, text) to authenticated;
grant execute on function muse_revogar_chave() to authenticated;
grant execute on function muse_conexao() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Conector (/api/muse): só a chave de serviço chama.

-- dono da chave ativa com esse hash, ou nulo. O último uso é gravado no máximo uma vez por minuto.
create or replace function muse_autenticar(p_hash text) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chave muse_chaves%rowtype;
begin
  select * into v_chave from muse_chaves where hash = p_hash and revogada_em is null;
  if not found then return null; end if;
  if v_chave.ultimo_uso_em is null or v_chave.ultimo_uso_em < now() - interval '1 minute' then
    update muse_chaves set ultimo_uso_em = now() where id = v_chave.id;
  end if;
  return v_chave.owner_id;
end;
$$;

-- Os pendentes que podem ir, do mais antigo ao mais novo. ja_entregue_em avisa que o item já foi lido antes.
create or replace function muse_fila_do_dono(p_owner uuid, p_limite integer default 10) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_itens jsonb := '[]'::jsonb;
  v_prontos integer := 0;
begin
  for r in
    select f.id, f.condicao, f.entregue_em, muse_dados(f.anuncio_id, p_owner) as dados
    from muse_fila f
    where f.owner_id = p_owner and f.status = 'pendente'
    order by f.marcado_em, f.id
  loop
    continue when r.dados is null or jsonb_array_length(r.dados -> 'problemas') > 0;
    v_prontos := v_prontos + 1;
    continue when v_prontos > least(greatest(coalesce(p_limite, 10), 1), 20);
    v_itens := v_itens || jsonb_build_object(
      'item_id', r.id,
      'titulo', r.dados -> 'titulo',
      'descricao', r.dados -> 'descricao',
      'preco', r.dados -> 'preco',
      'condicao', r.condicao,
      'categoria', r.dados -> 'categoria',
      'fotos', r.dados -> 'fotos',
      'ja_entregue_em', r.entregue_em
    );
  end loop;
  return jsonb_build_object('itens', v_itens, 'restantes', v_prontos - jsonb_array_length(v_itens));
end;
$$;

-- O conector confirma o que de fato foi na resposta (com foto assinada). Vale a primeira entrega.
create or replace function muse_entregues(p_owner uuid, p_itens uuid[]) returns void
language sql
security definer
set search_path = public
as $$
  update muse_fila set entregue_em = coalesce(entregue_em, now())
  where id = any (p_itens) and owner_id = p_owner and status = 'pendente';
$$;

-- Grava o link publicado e tira o item da fila. Repetir com o mesmo link não muda nada.
create or replace function muse_registrar(p_owner uuid, p_item uuid, p_link text) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fila muse_fila%rowtype;
begin
  if p_link is null or char_length(p_link) > 500 or p_link ~ '[[:space:]]'
     or p_link !~* '^https://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)/' then
    return 'link_invalido';
  end if;
  select * into v_fila from muse_fila where id = p_item and owner_id = p_owner for update;
  if not found then return 'nao_encontrado'; end if;
  if v_fila.status = 'publicado' then
    return case when v_fila.link = p_link then 'ja_registrado' else 'outro_link' end;
  end if;
  update muse_fila set status = 'publicado', link = p_link, publicado_em = now() where id = v_fila.id;
  insert into anuncio_publicacoes (owner_id, produto_id, link, publicado_em, updated_at)
  values (p_owner, v_fila.produto_id, p_link, (now() at time zone 'America/Sao_Paulo')::date, now())
  on conflict (produto_id) do update
    set link = excluded.link, publicado_em = excluded.publicado_em, updated_at = now()
    where anuncio_publicacoes.owner_id = p_owner;
  return 'registrado';
end;
$$;

revoke execute on function muse_autenticar(text) from public, anon, authenticated;
revoke execute on function muse_fila_do_dono(uuid, integer) from public, anon, authenticated;
revoke execute on function muse_registrar(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function muse_entregues(uuid, uuid[]) from public, anon, authenticated;
grant execute on function muse_entregues(uuid, uuid[]) to service_role;
grant execute on function muse_autenticar(text) to service_role;
grant execute on function muse_fila_do_dono(uuid, integer) to service_role;
grant execute on function muse_registrar(uuid, uuid, text) to service_role;
