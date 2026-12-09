-- Fluxos automáticos, travas da revisão do chat mestre (29/11/2026). Regra: toda trava falha fechada
-- (na dúvida, não envia). Não mexe no que a 0079 e a 0080 criaram fora do que vem aqui.
--
-- 1. Envio só de execução cujo fluxo existe e está ligado. Desligar ou apagar um fluxo interrompe as
--    execuções ativas dele na hora.
-- 2. Chave única da pessoa (conversa_chave): a mesma pessoa aparece como número@c.us ou como @lid. A
--    extensão manda o número quando dá para saber. "Uma execução por conversa" e o reinício de 24 h
--    passam a valer pela chave.
-- 3. O fluxo_id da execução só vira nulo quando o fluxo não existe mais (apagar), nunca à mão: a
--    trava de reinício não some por um UPDATE.
-- 4. fluxo_interruptor: o estado do "Fluxos ligados" da extensão, guardado na conta para o app mostrar.

-- ---------------------------------------------------------------------------------------------
-- 2. Chave única

alter table fluxo_execucoes add column if not exists conversa_chave text;
update fluxo_execucoes set conversa_chave = conversa where conversa_chave is null;
alter table fluxo_execucoes alter column conversa_chave set not null;
alter table fluxo_execucoes add constraint fluxo_execucoes_chave_formato check (
  conversa_chave ~ '^[0-9]{5,20}@(c\.us|lid)$' or conversa_chave ~ '^[0-9]{5,20}(-[0-9]{5,20})?@g\.us$'
);

drop index if exists fluxo_execucoes_uma_por_conversa;
create unique index fluxo_execucoes_uma_por_pessoa on fluxo_execucoes (owner_id, conversa_chave)
  where estado in ('rodando', 'esperando', 'aguardando', 'pausada');
create index if not exists fluxo_execucoes_reinicio_chave_idx on fluxo_execucoes (fluxo_id, conversa_chave, iniciada_em desc);

-- ---------------------------------------------------------------------------------------------
-- Execução: mesmo corpo da 0080, com a chave e a regra do fluxo_id nulo

create or replace function preparar_execucao_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fluxo fluxos%rowtype;
  v_dia date := dia_no_brasil();
  v_qtd integer;
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('fluxo_execucoes:' || new.owner_id::text, 0));
    -- sem chave mandada, vale a própria conversa; chave de grupo só para a mesma conversa
    new.conversa_chave := coalesce(nullif(btrim(new.conversa_chave), ''), new.conversa);
    if new.conversa ~ '@g\.us$' and new.conversa_chave is distinct from new.conversa then
      raise exception 'Chave da conversa inválida.';
    end if;
    select * into v_fluxo from fluxos where id = new.fluxo_id and owner_id = new.owner_id;
    if v_fluxo.id is null then
      raise exception 'registro relacionado não encontrado (fluxo_id)';
    end if;
    if not v_fluxo.ativo then
      raise exception 'O fluxo está desligado.';
    end if;
    if new.estado <> 'rodando' then
      raise exception 'A execução começa rodando.';
    end if;
    if exists (
      select 1 from fluxo_execucoes
      where owner_id = new.owner_id and fluxo_id = new.fluxo_id
        and (conversa_chave = new.conversa_chave or conversa = new.conversa)
        and iniciada_em > now() - make_interval(hours => v_fluxo.reiniciar_horas)
    ) then
      raise exception 'Este fluxo já rodou nesta conversa há pouco.';
    end if;
    select execucoes into v_qtd from fluxo_uso_diario where owner_id = new.owner_id and dia = v_dia;
    if coalesce(v_qtd, 0) >= 300 then
      raise exception 'Limite de 300 fluxos por dia.';
    end if;
    -- execução ativa esquecida da mesma pessoa (parada há mais de 25 h): encerra antes de começar
    update fluxo_execucoes
      set estado = 'interrompida', motivo = 'Encerrado sozinho: ficou parado mais de um dia.'
      where owner_id = new.owner_id and conversa_chave = new.conversa_chave
        and estado in ('rodando', 'esperando', 'aguardando', 'pausada')
        and atualizada_em < now() - interval '25 hours';
    insert into fluxo_uso_diario (owner_id, dia, execucoes) values (new.owner_id, v_dia, 1)
      on conflict (owner_id, dia) do update set execucoes = fluxo_uso_diario.execucoes + 1;
    new.fluxo_titulo := v_fluxo.titulo;
    new.iniciada_em := now();
    new.atualizada_em := now();
    new.terminada_em := null;
    new.motivo := null;
    new.dia := v_dia;
  else
    if new.owner_id is distinct from old.owner_id or new.conversa is distinct from old.conversa
       or new.conversa_chave is distinct from old.conversa_chave then
      raise exception 'Não dá para mudar o dono nem a conversa da execução.';
    end if;
    if new.fluxo_id is distinct from old.fluxo_id then
      -- o fluxo só sai quando foi apagado (on delete set null), sozinho e nunca à mão
      if new.fluxo_id is not null then
        raise exception 'Não dá para mudar o fluxo da execução.';
      end if;
      if exists (select 1 from fluxos where id = old.fluxo_id) then
        raise exception 'O fluxo da execução só sai quando o fluxo é apagado.';
      end if;
      if new.estado is distinct from old.estado or new.no_atual is distinct from old.no_atual
         or new.passo_atual is distinct from old.passo_atual or new.motivo is distinct from old.motivo then
        raise exception 'Não dá para mudar a execução junto com o fluxo.';
      end if;
    elsif old.estado in ('concluida', 'interrompida', 'erro') then
      raise exception 'A execução já terminou.';
    end if;
    new.fluxo_titulo := old.fluxo_titulo;
    new.iniciada_em := old.iniciada_em;
    new.dia := old.dia;
    new.atualizada_em := now();
    if new.estado in ('concluida', 'interrompida', 'erro') then
      new.terminada_em := coalesce(old.terminada_em, now());
    else
      new.terminada_em := null;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function preparar_execucao_fluxo() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 1. Envio: mesmo corpo da 0080, mais "o fluxo existe e está ligado"

create or replace function preparar_envio_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_fluxo uuid;
  v_ativo boolean;
  v_dia date := dia_no_brasil();
  v_qtd integer;
  v_ultimo timestamptz;
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fluxo_envios:' || new.owner_id::text, 0));
  select x.estado, x.fluxo_id, f.ativo into v_estado, v_fluxo, v_ativo
    from fluxo_execucoes x left join fluxos f on f.id = x.fluxo_id
    where x.id = new.execucao_id and x.owner_id = new.owner_id;
  if v_estado is null then
    raise exception 'registro relacionado não encontrado (execucao_id)';
  end if;
  if v_estado not in ('rodando', 'esperando', 'aguardando') then
    raise exception 'A execução não está rodando.';
  end if;
  if v_fluxo is null or v_ativo is not true then
    raise exception 'O fluxo foi desligado.';
  end if;
  if (select count(*) from fluxo_envios where execucao_id = new.execucao_id) >= 30 then
    raise exception 'Limite de 30 mensagens por execução.';
  end if;
  select envios into v_qtd from fluxo_uso_diario where owner_id = new.owner_id and dia = v_dia;
  if coalesce(v_qtd, 0) >= 200 then
    raise exception 'Limite de 200 mensagens automáticas por dia.';
  end if;
  select max(criado_em) into v_ultimo from fluxo_envios where owner_id = new.owner_id;
  if v_ultimo is not null and v_ultimo > clock_timestamp() - interval '2 seconds' then
    raise exception 'Espere um pouco entre as mensagens automáticas.';
  end if;
  insert into fluxo_uso_diario (owner_id, dia, envios) values (new.owner_id, v_dia, 1)
    on conflict (owner_id, dia) do update set envios = fluxo_uso_diario.envios + 1;
  new.criado_em := clock_timestamp();
  new.dia := v_dia;
  return new;
end;
$$;

revoke execute on function preparar_envio_fluxo() from public, anon, authenticated;

-- Desligar ou apagar o fluxo interrompe as execuções ativas dele (antes do set null do apagar)
create or replace function parar_execucoes_do_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' or (old.ativo and not new.ativo) then
    update fluxo_execucoes
      set estado = 'interrompida',
          motivo = case when tg_op = 'DELETE' then 'O fluxo foi apagado.' else 'O fluxo foi desligado.' end
      where fluxo_id = old.id and owner_id = old.owner_id
        and estado in ('rodando', 'esperando', 'aguardando', 'pausada');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function parar_execucoes_do_fluxo() from public, anon, authenticated;

create trigger fluxos_parar_execucoes_desligar after update of ativo on fluxos
  for each row execute function parar_execucoes_do_fluxo();
create trigger fluxos_parar_execucoes_apagar before delete on fluxos
  for each row execute function parar_execucoes_do_fluxo();

-- ---------------------------------------------------------------------------------------------
-- 4. Interruptor geral da extensão, guardado na conta (o app mostra; quem manda é a extensão)

create table fluxo_interruptor (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ligado boolean not null default false,
  atualizado_em timestamptz not null default now()
);

alter table fluxo_interruptor enable row level security;

create policy "fluxo_interruptor_select_own" on fluxo_interruptor
  for select to authenticated using (owner_id = auth.uid());
create policy "fluxo_interruptor_insert_own" on fluxo_interruptor
  for insert to authenticated with check (owner_id = auth.uid());
create policy "fluxo_interruptor_update_own" on fluxo_interruptor
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

revoke all on table fluxo_interruptor from anon;
revoke delete, truncate on table fluxo_interruptor from authenticated;

create or replace function preparar_interruptor_fluxos() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  if tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id then
    raise exception 'Não dá para mudar o dono.';
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

revoke execute on function preparar_interruptor_fluxos() from public, anon, authenticated;

create trigger fluxo_interruptor_preparar before insert or update on fluxo_interruptor
  for each row execute function preparar_interruptor_fluxos();
