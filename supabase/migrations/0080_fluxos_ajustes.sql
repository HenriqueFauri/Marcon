-- Fluxos automáticos, ajustes da revisão (29/11/2026). A 0079 já estava no Staging; nada dela muda
-- fora o que vem aqui.
--
-- 1. Conversa travada: se a extensão perdeu uma execução (rede caiu, outro computador, dados da
--    extensão apagados), a linha ficava ativa para sempre e o índice "uma ativa por conversa" recusava
--    todo início naquela conversa. Agora o início encerra sozinho a execução ativa da mesma conversa
--    parada há mais de 25 h (o maior prazo possível: aguardar 24 h, mais a folga da extensão).
-- 2. Execução terminada não reabre nem quando o fluxo some (o "set null" do apagar não pode vir junto
--    de outra mudança).
-- 3. Os gatilhos security definer recusam linha de outra conta logo no começo (antes só a RLS
--    recusava, depois deles, e a mensagem de erro dizia algo do fluxo da outra conta).
-- 4. tem_itens_whatsapp (menu do app) conta os fluxos.

create or replace function preparar_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('fluxos:' || new.owner_id::text, 0));
    if (select count(*) from fluxos where owner_id = new.owner_id) >= 30 then
      raise exception 'Limite de 30 fluxos por conta.';
    end if;
    new.created_at := now();
  else
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Não dá para mudar o dono do fluxo.';
    end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function preparar_fluxo() from public, anon, authenticated;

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
      where owner_id = new.owner_id and fluxo_id = new.fluxo_id and conversa = new.conversa
        and iniciada_em > now() - make_interval(hours => v_fluxo.reiniciar_horas)
    ) then
      raise exception 'Este fluxo já rodou nesta conversa há pouco.';
    end if;
    select execucoes into v_qtd from fluxo_uso_diario where owner_id = new.owner_id and dia = v_dia;
    if coalesce(v_qtd, 0) >= 300 then
      raise exception 'Limite de 300 fluxos por dia.';
    end if;
    -- execução ativa esquecida na mesma conversa (parada há mais de 25 h): encerra antes de começar
    update fluxo_execucoes
      set estado = 'interrompida', motivo = 'Encerrado sozinho: ficou parado mais de um dia.'
      where owner_id = new.owner_id and conversa = new.conversa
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
    if new.owner_id is distinct from old.owner_id or new.conversa is distinct from old.conversa then
      raise exception 'Não dá para mudar o dono nem a conversa da execução.';
    end if;
    if new.fluxo_id is distinct from old.fluxo_id then
      -- o fluxo só sai (on delete set null), nunca troca, e sozinho: nada mais muda junto
      if new.fluxo_id is not null then
        raise exception 'Não dá para mudar o fluxo da execução.';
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

create or replace function preparar_envio_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_dia date := dia_no_brasil();
  v_qtd integer;
  v_ultimo timestamptz;
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fluxo_envios:' || new.owner_id::text, 0));
  select estado into v_estado from fluxo_execucoes where id = new.execucao_id and owner_id = new.owner_id;
  if v_estado is null then
    raise exception 'registro relacionado não encontrado (execucao_id)';
  end if;
  if v_estado not in ('rodando', 'esperando', 'aguardando') then
    raise exception 'A execução não está rodando.';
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

-- Mesmo corpo da 0078, com os fluxos
create or replace function tem_itens_whatsapp() returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (select 1 from respostas_prontas where owner_id = auth.uid())
    or exists (select 1 from midias where owner_id = auth.uid())
    or exists (select 1 from sequencias where owner_id = auth.uid())
    or exists (select 1 from fluxos where owner_id = auth.uid())
  )
$$;

revoke execute on function tem_itens_whatsapp() from public, anon;
grant execute on function tem_itens_whatsapp() to authenticated;
