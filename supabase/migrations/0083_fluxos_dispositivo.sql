-- Fluxos: segundo julgamento do chat mestre (30/11/2026). Falha fechada sempre.
--
-- 1. Interruptor geral por navegador: cada extensão guarda um id próprio (dispositivo) e grava o
--    estado dela. O app mostra "Sim" se algum navegador recente diz Sim, "Não" só se todos os recentes
--    dizem Não e "Não sei" no resto (src/lib/fluxos.ts, estadoDoInterruptor).
-- 2. A limpeza da execução esquecida (parada há mais de 25 h) olha a chave OU a conversa, igual à
--    checagem de reinício e aos dois índices únicos.

-- ---------------------------------------------------------------------------------------------
-- 1. Interruptor por navegador

alter table fluxo_interruptor add column if not exists dispositivo text;
update fluxo_interruptor set dispositivo = 'antigo' where dispositivo is null;
alter table fluxo_interruptor alter column dispositivo set not null;
alter table fluxo_interruptor add constraint fluxo_interruptor_dispositivo_formato
  check (dispositivo = 'antigo' or dispositivo ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table fluxo_interruptor drop constraint if exists fluxo_interruptor_pkey;
alter table fluxo_interruptor add constraint fluxo_interruptor_pkey primary key (owner_id, dispositivo);

-- no máximo 20 navegadores por conta (o mais velho sai quando entra um novo)
create or replace function limitar_interruptores() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from fluxo_interruptor
    where owner_id = new.owner_id
      and dispositivo not in (
        select dispositivo from fluxo_interruptor where owner_id = new.owner_id order by atualizado_em desc limit 20
      );
  return null;
end;
$$;

revoke execute on function limitar_interruptores() from public, anon, authenticated;

create trigger fluxo_interruptor_limite after insert on fluxo_interruptor
  for each row execute function limitar_interruptores();

-- ---------------------------------------------------------------------------------------------
-- 2. Execução: mesmo corpo da 0081, com a limpeza por chave ou conversa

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
      where owner_id = new.owner_id and (conversa_chave = new.conversa_chave or conversa = new.conversa)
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
