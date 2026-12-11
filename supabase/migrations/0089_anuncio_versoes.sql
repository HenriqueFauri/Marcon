-- Versões de anúncio por produto (decisão do dono de 2026-12-11).
--
-- 1. produto_anuncios.rotulo: nome da versão, editável. Sem nome, a tela mostra "Anúncio #n" pela ordem
--    de criação, então nada precisa ser preenchido nas linhas que já existem.
-- 2. anuncio_fotos: quais fotos do PRODUTO a versão usa e em que ordem. A foto continua uma vez só em
--    produto_fotos (o limite de fotos por produto não muda). Versão sem linhas aqui usa todas as fotos
--    do produto, como era antes.
-- 3. Limite de versões por produto, no banco como os outros: 1 no grátis e 3 no pago e no teste
--    (limites_do_plano ganha 'anuncios_por_produto'; src/lib/planos.ts repete os números, mude nos
--    dois lugares). O admin não tem teto. Só barra CRIAR versão: nada é apagado, e quem já tem mais
--    do que o limite (herança de quando havia um anúncio por canal) continua editando e apagando.
-- 4. uso_do_plano devolve o novo limite (o admin recebe null).
-- Sem preço por versão (decisão do dono). Não mexe em ia_geracoes: a cota da IA segue 1 por chamada.
-- Idempotente.

-- ---------------------------------------------------------------------------------------------
-- 1. Nome da versão
alter table produto_anuncios
  add column if not exists rotulo text;
alter table produto_anuncios drop constraint if exists produto_anuncios_rotulo_check;
alter table produto_anuncios
  add constraint produto_anuncios_rotulo_check check (rotulo is null or (char_length(btrim(rotulo)) between 1 and 40));

-- ---------------------------------------------------------------------------------------------
-- 2. Fotos de cada versão
create table if not exists anuncio_fotos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  anuncio_id uuid not null references produto_anuncios (id) on delete cascade,
  foto_id uuid not null references produto_fotos (id) on delete cascade,
  ordem integer not null default 0 check (ordem between 0 and 99),
  unique (anuncio_id, foto_id)
);

create index if not exists anuncio_fotos_anuncio_idx on anuncio_fotos (anuncio_id, ordem);
create index if not exists anuncio_fotos_foto_idx on anuncio_fotos (foto_id);
create index if not exists anuncio_fotos_owner_idx on anuncio_fotos (owner_id);

alter table anuncio_fotos enable row level security;

drop policy if exists "anuncio_fotos_select_own" on anuncio_fotos;
create policy "anuncio_fotos_select_own" on anuncio_fotos
  for select using (owner_id = auth.uid());
drop policy if exists "anuncio_fotos_insert_own" on anuncio_fotos;
create policy "anuncio_fotos_insert_own" on anuncio_fotos
  for insert with check (owner_id = auth.uid());
drop policy if exists "anuncio_fotos_update_own" on anuncio_fotos;
create policy "anuncio_fotos_update_own" on anuncio_fotos
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "anuncio_fotos_delete_own" on anuncio_fotos;
create policy "anuncio_fotos_delete_own" on anuncio_fotos
  for delete using (owner_id = auth.uid());

-- O anúncio e a foto têm de ser do mesmo dono E do mesmo produto (a FK ignora RLS e não sabe disso).
create or replace function checar_anuncio_foto() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prod_anuncio uuid;
  v_prod_foto uuid;
begin
  select produto_id into v_prod_anuncio from produto_anuncios where id = new.anuncio_id and owner_id = new.owner_id;
  select produto_id into v_prod_foto from produto_fotos where id = new.foto_id and owner_id = new.owner_id;
  if v_prod_anuncio is null then
    raise exception 'registro relacionado não encontrado (anuncio_id)';
  end if;
  if v_prod_foto is null then
    raise exception 'registro relacionado não encontrado (foto_id)';
  end if;
  if v_prod_anuncio <> v_prod_foto then
    raise exception 'A foto é de outro produto.';
  end if;
  return new;
end;
$$;
revoke execute on function checar_anuncio_foto() from public, anon, authenticated;

drop trigger if exists anuncio_fotos_posse on anuncio_fotos;
create trigger anuncio_fotos_posse
  before insert or update on anuncio_fotos
  for each row execute function checar_anuncio_foto();

-- Troca de uma vez as fotos da versão (ordem = posição na lista). Lista vazia volta ao padrão
-- (todas as fotos do produto). Roda com os direitos de quem chama: a RLS e o gatilho valem.
create or replace function definir_fotos_anuncio(p_anuncio_id uuid, p_fotos uuid[]) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_produto uuid;
  v_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'Sua sessão expirou. Entre novamente.';
  end if;
  select produto_id into v_produto from produto_anuncios where id = p_anuncio_id and owner_id = auth.uid();
  if v_produto is null then
    raise exception 'anúncio não encontrado';
  end if;
  -- repetida vira uma só, na posição da primeira vez
  select coalesce(array_agg(d.foto_id order by d.pos), '{}'::uuid[]) into v_ids
    from (select distinct on (x.foto_id) x.foto_id, x.pos
          from unnest(coalesce(p_fotos, '{}'::uuid[])) with ordinality as x(foto_id, pos)
          order by x.foto_id, x.pos) d;
  if coalesce(array_length(v_ids, 1), 0) > 20 then
    raise exception 'Escolha no máximo 20 fotos.';
  end if;
  -- foto apagada em outra aba: mensagem de tela, não erro técnico
  if (select count(*) from produto_fotos where id = any (v_ids) and owner_id = auth.uid() and produto_id = v_produto)
     <> coalesce(array_length(v_ids, 1), 0) then
    raise exception 'Essa foto não existe mais. Atualize a página.';
  end if;
  -- duas escolhas ao mesmo tempo na mesma versão não se pisam
  perform pg_advisory_xact_lock(hashtextextended('anuncio_fotos:' || p_anuncio_id::text, 0));
  delete from anuncio_fotos where anuncio_id = p_anuncio_id and owner_id = auth.uid();
  insert into anuncio_fotos (owner_id, anuncio_id, foto_id, ordem)
    select auth.uid(), p_anuncio_id, x.foto_id, (x.pos - 1)::integer
    from unnest(v_ids) with ordinality as x(foto_id, pos);
end;
$$;
revoke execute on function definir_fotos_anuncio(uuid, uuid[]) from public, anon;
grant execute on function definir_fotos_anuncio(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Limite de versões por produto. Corpo da 0088 com a chave nova (create or replace troca tudo).
create or replace function limites_do_plano(p_plano text) returns jsonb
language sql
immutable
set search_path = public
as $$
  select case
    when p_plano = 'gratis' then
      jsonb_build_object('vendas_mes', 20, 'produtos', 30, 'fotos_por_item', 3, 'importa_historico', false, 'ia_mes', 10,
        'zap_mensagens', 5, 'zap_audios', 2, 'zap_arquivos', 3, 'zap_fluxos', 1, 'anuncios_por_produto', 1)
    else
      jsonb_build_object('vendas_mes', null, 'produtos', null, 'fotos_por_item', 10, 'importa_historico', true, 'ia_mes', 30,
        'zap_mensagens', 200, 'zap_audios', 200, 'zap_arquivos', 200, 'zap_fluxos', 30, 'anuncios_por_produto', 3)
  end;
$$;

create or replace function aplicar_limite_versoes() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plano text;
  v_max integer;
  v_qtd integer;
begin
  -- duas criações ao mesmo tempo no mesmo produto não passam juntas do limite
  perform pg_advisory_xact_lock(hashtextextended('produto_anuncios:' || new.produto_id::text, 0));
  if eh_admin(new.owner_id) then
    return new;
  end if;
  v_plano := plano_do_usuario(new.owner_id);
  v_max := (limites_do_plano(v_plano) ->> 'anuncios_por_produto')::integer;
  select count(*) into v_qtd from produto_anuncios where produto_id = new.produto_id and owner_id = new.owner_id;
  if v_max is not null and v_qtd >= v_max then
    if v_plano = 'gratis' then
      raise exception 'Seu plano grátis tem % versão de anúncio por produto. Assine o Marcon para ter até 3.', v_max;
    end if;
    raise exception 'Limite de % versões de anúncio por produto.', v_max;
  end if;
  return new;
end;
$$;
revoke execute on function aplicar_limite_versoes() from public, anon, authenticated;

drop trigger if exists produto_anuncios_limite_versoes on produto_anuncios;
create trigger produto_anuncios_limite_versoes
  before insert on produto_anuncios
  for each row execute function aplicar_limite_versoes();

-- ---------------------------------------------------------------------------------------------
-- 4. Uso do plano: corpo da 0088 com o limite novo (admin sem teto)
create or replace function uso_do_plano() returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_owner uuid := auth.uid();
  v_plano text;
  v_limites jsonb;
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  v_plano := plano_do_usuario(v_owner);
  v_limites := limites_do_plano(v_plano);
  if eh_admin(v_owner) then
    v_limites := v_limites || jsonb_build_object('ia_mes', null, 'zap_mensagens', null, 'zap_audios', null, 'zap_arquivos', null, 'zap_fluxos', null, 'anuncios_por_produto', null);
  end if;
  return jsonb_build_object(
    'plano', v_plano,
    'vendas_mes', vendas_do_mes(v_owner),
    'produtos', (select count(*) from produtos where owner_id = v_owner),
    'ia_mes', ia_do_mes(v_owner),
    'zap_mensagens', (select count(*) from respostas_prontas where owner_id = v_owner),
    'zap_audios', (select count(*) from midias where owner_id = v_owner and tipo = 'audio'),
    'zap_arquivos', (select count(*) from midias where owner_id = v_owner and tipo <> 'audio'),
    'zap_fluxos', (select count(*) from fluxos where owner_id = v_owner),
    'limites', v_limites
  );
end;
$$;
