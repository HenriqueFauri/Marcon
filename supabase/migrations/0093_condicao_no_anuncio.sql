-- A condição passa a ser do anúncio, como o título e o preço. Sem ela o anúncio está incompleto e não vai
-- para o Muse.
--
-- 1. produto_anuncios.condicao. Quem já está com o Muse leva a que foi escolhida ao marcar.
-- 2. salvar_anuncio_versao grava a condição junto do texto. Sem o parâmetro (ou nulo) ela não muda.
-- 3. muse_marcar lê a condição do anúncio. O parâmetro continua aceito e passa a valer para o anúncio também.
-- 4. A tela e o conector leem a condição do anúncio: trocar lá já vale para quem está na fila.
-- Só soma: o app de antes desta migration segue funcionando com ela aplicada.
-- Idempotente.

alter table produto_anuncios add column if not exists condicao text;
alter table produto_anuncios drop constraint if exists produto_anuncios_condicao_check;
alter table produto_anuncios
  add constraint produto_anuncios_condicao_check
  check (condicao is null or condicao in ('novo_caixa', 'novo', 'seminovo', 'usado_bom', 'usado_marcas'));

update produto_anuncios an set condicao = f.condicao
from muse_fila f
where f.anuncio_id = an.id and f.owner_id = an.owner_id and an.condicao is null;

-- ---------------------------------------------------------------------------------------------
-- cria (p_id nulo) ou atualiza uma versão de anúncio; devolve o id
drop function if exists salvar_anuncio_versao(uuid, uuid, uuid, uuid, text, text);
create or replace function salvar_anuncio_versao(
  p_id uuid,
  p_produto_id uuid,
  p_canal_id uuid,
  p_variacao_id uuid,
  p_titulo text,
  p_descricao text,
  p_condicao text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into produto_anuncios (owner_id, produto_id, canal_id, variacao_id, titulo, descricao, condicao)
    values (auth.uid(), p_produto_id, p_canal_id, p_variacao_id, p_titulo, p_descricao, p_condicao)
    returning id into v_id;
  else
    update produto_anuncios
      set variacao_id = p_variacao_id, titulo = p_titulo, descricao = p_descricao,
          condicao = coalesce(p_condicao, condicao), updated_at = now()
      where id = p_id and owner_id = auth.uid()
      returning id into v_id;
    if v_id is null then
      raise exception 'anúncio não encontrado';
    end if;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Marca a versão para ir. Devolve 'na_fila' ou, sem mudar nada, 'publicado'.
create or replace function muse_marcar(p_anuncio_id uuid, p_condicao text default null) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_dados jsonb;
  v_condicao text;
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  if p_condicao not in ('novo_caixa', 'novo', 'seminovo', 'usado_bom', 'usado_marcas') then
    raise exception 'Escolha a condição do produto.';
  end if;
  v_dados := muse_dados(p_anuncio_id, v_owner);
  if v_dados is null then raise exception 'Anúncio não encontrado.'; end if;
  if jsonb_array_length(v_dados -> 'problemas') > 0 then
    raise exception '%', v_dados -> 'problemas' ->> 0;
  end if;
  select coalesce(p_condicao, condicao) into v_condicao
    from produto_anuncios where id = p_anuncio_id and owner_id = v_owner;
  if v_condicao is null then raise exception 'Escolha a condição do produto.'; end if;
  insert into muse_fila (owner_id, produto_id, anuncio_id, condicao)
  values (v_owner, (v_dados ->> 'produto_id')::uuid, p_anuncio_id, v_condicao)
  on conflict (anuncio_id) do update set condicao = excluded.condicao
  where muse_fila.owner_id = v_owner and muse_fila.status = 'pendente';
  if exists (select 1 from muse_fila where anuncio_id = p_anuncio_id and owner_id = v_owner and status = 'publicado') then
    return 'publicado';
  end if;
  update produto_anuncios set condicao = v_condicao
    where id = p_anuncio_id and owner_id = v_owner and condicao is distinct from v_condicao;
  return 'na_fila';
end;
$$;

-- Igual à 0092, menos a condição: agora é a do anúncio (a da fila só cobre quem ficou sem).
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
        'condicao', coalesce(an.condicao, f.condicao),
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

-- Igual à 0092, menos a condição: agora é a do anúncio.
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
    select f.id, coalesce(an.condicao, f.condicao) as condicao, f.entregue_em, muse_dados(f.anuncio_id, p_owner) as dados
    from muse_fila f
    join produto_anuncios an on an.id = f.anuncio_id and an.owner_id = p_owner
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

revoke execute on function salvar_anuncio_versao(uuid, uuid, uuid, uuid, text, text, text) from public, anon;
grant execute on function salvar_anuncio_versao(uuid, uuid, uuid, uuid, text, text, text) to authenticated;
revoke execute on function muse_marcar(uuid, text) from public, anon;
revoke execute on function muse_situacao(uuid) from public, anon;
revoke execute on function muse_fila_do_dono(uuid, integer) from public, anon, authenticated;
grant execute on function muse_marcar(uuid, text) to authenticated;
grant execute on function muse_situacao(uuid) to authenticated;
grant execute on function muse_fila_do_dono(uuid, integer) to service_role;
