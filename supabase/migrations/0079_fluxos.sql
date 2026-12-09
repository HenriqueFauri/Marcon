-- Fluxos automáticos (decisão do dono em 29/11/2026): o fluxo começa sozinho quando a mensagem do
-- cliente bate numa palavra-chave, espera entre os passos e pode aguardar a resposta. Quem roda é a
-- extensão do WhatsApp Web, com o navegador aberto e o interruptor "Fluxos ligados" do painel.
-- Disparo em massa e agendamento continuam fora.
--
-- 1. fluxos: nome, ligado ou desligado, favorito e o grafo (nós e ligações) em JSON. O formato
--    completo é validado no app e de novo na extensão antes de rodar (src/lib/fluxos.ts); aqui o banco
--    trava tamanho e forma e só deixa ligar fluxo que tem um Iniciar.
-- 2. fluxo_execucoes: uma linha por fluxo que começou numa conversa (qual fluxo, em que passo,
--    quando começou, como terminou). Uma execução ativa por conversa e o mesmo fluxo não recomeça
--    para o mesmo contato antes de reiniciar_horas (padrão 24 h). Sem apagar: o histórico é a trava.
-- 3. fluxo_envios: cada mensagem automática, gravada ANTES do envio (a extensão só envia se o banco
--    aceitou). Trava o limite diário da conta, o limite por execução e o intervalo mínimo.
-- 4. fluxo_uso_diario: contador por dia (fuso do Brasil), só o banco escreve. Não diminui.
--
-- Limites (os mesmos de src/lib/fluxos.ts): 30 fluxos, 60 nós, 200 mensagens automáticas e 300
-- execuções por dia, 30 mensagens por execução, 2 s entre mensagens da conta.

-- ---------------------------------------------------------------------------------------------
-- 1. Fluxos

create table fluxos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 60),
  ativo boolean not null default false,
  favorito boolean not null default false,
  ordem integer not null default 0 check (ordem between 0 and 10000),
  grafo jsonb not null default '{"versao": 1, "nos": [], "ligacoes": []}'::jsonb,
  reiniciar_horas integer not null default 24 check (reiniciar_horas between 1 and 720),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fluxos_grafo_forma check (
    jsonb_typeof(grafo) = 'object'
    and jsonb_typeof(grafo -> 'nos') = 'array'
    and jsonb_typeof(grafo -> 'ligacoes') = 'array'
    and jsonb_array_length(grafo -> 'nos') <= 60
    and jsonb_array_length(grafo -> 'ligacoes') <= 200
    and pg_column_size(grafo) <= 131072
  ),
  -- ligado só com exatamente um Iniciar (o resto da validação é do app e da extensão)
  constraint fluxos_ligado_com_iniciar check (
    not ativo or jsonb_array_length(jsonb_path_query_array(grafo, '$.nos[*] ? (@.tipo == "iniciar")')) = 1
  )
);

create index fluxos_owner_idx on fluxos (owner_id, ordem, created_at);
create index fluxos_ativos_idx on fluxos (owner_id) where ativo;

alter table fluxos enable row level security;

create policy "fluxos_select_own" on fluxos
  for select to authenticated using (owner_id = auth.uid());
create policy "fluxos_insert_own" on fluxos
  for insert to authenticated with check (owner_id = auth.uid());
create policy "fluxos_update_own" on fluxos
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "fluxos_delete_own" on fluxos
  for delete to authenticated using (owner_id = auth.uid());

revoke all on table fluxos from anon;

create or replace function preparar_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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

create trigger fluxos_preparar before insert or update on fluxos
  for each row execute function preparar_fluxo();

-- ---------------------------------------------------------------------------------------------
-- 4 (antes, porque os gatilhos abaixo usam). Uso diário da conta: só o banco escreve.

create table fluxo_uso_diario (
  owner_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  envios integer not null default 0,
  execucoes integer not null default 0,
  primary key (owner_id, dia)
);

alter table fluxo_uso_diario enable row level security;

create policy "fluxo_uso_diario_select_own" on fluxo_uso_diario
  for select to authenticated using (owner_id = auth.uid());

revoke all on table fluxo_uso_diario from anon;
revoke insert, update, delete, truncate on table fluxo_uso_diario from authenticated;

create or replace function dia_no_brasil() returns date
language sql
stable
set search_path = public
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- ---------------------------------------------------------------------------------------------
-- 2. Execuções

create table fluxo_execucoes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- apagar o fluxo não apaga o histórico (nem libera o reinício para o mesmo contato)
  fluxo_id uuid references fluxos (id) on delete set null,
  fluxo_titulo text not null default '' check (char_length(fluxo_titulo) <= 60),
  -- id da conversa no WhatsApp: contato (@c.us, @lid) ou grupo (@g.us). Status, listas e canais, nunca.
  conversa text not null check (conversa ~ '^[0-9]{5,20}@(c\.us|lid)$' or conversa ~ '^[0-9]{5,20}(-[0-9]{5,20})?@g\.us$'),
  contato_nome text check (contato_nome is null or char_length(contato_nome) <= 80),
  estado text not null default 'rodando'
    check (estado in ('rodando', 'esperando', 'aguardando', 'pausada', 'concluida', 'interrompida', 'erro')),
  no_atual text check (no_atual is null or char_length(no_atual) <= 40),
  passo_atual text check (passo_atual is null or char_length(passo_atual) <= 120),
  motivo text check (motivo is null or char_length(motivo) <= 200),
  iniciada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  terminada_em timestamptz,
  dia date not null default dia_no_brasil()
);

-- uma execução ativa por conversa (vale para dois navegadores ao mesmo tempo)
create unique index fluxo_execucoes_uma_por_conversa on fluxo_execucoes (owner_id, conversa)
  where estado in ('rodando', 'esperando', 'aguardando', 'pausada');
create index fluxo_execucoes_owner_idx on fluxo_execucoes (owner_id, iniciada_em desc);
create index fluxo_execucoes_reinicio_idx on fluxo_execucoes (fluxo_id, conversa, iniciada_em desc);

alter table fluxo_execucoes enable row level security;

create policy "fluxo_execucoes_select_own" on fluxo_execucoes
  for select to authenticated using (owner_id = auth.uid());
create policy "fluxo_execucoes_insert_own" on fluxo_execucoes
  for insert to authenticated with check (owner_id = auth.uid());
create policy "fluxo_execucoes_update_own" on fluxo_execucoes
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- sem política de apagar: o histórico é o que trava o reinício e o limite do dia

revoke all on table fluxo_execucoes from anon;
revoke delete, truncate on table fluxo_execucoes from authenticated;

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
    -- o fluxo só sai (on delete set null), nunca troca
    if new.fluxo_id is not null and new.fluxo_id is distinct from old.fluxo_id then
      raise exception 'Não dá para mudar o fluxo da execução.';
    end if;
    if old.estado in ('concluida', 'interrompida', 'erro') and new.fluxo_id is not distinct from old.fluxo_id then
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

create trigger fluxo_execucoes_preparar before insert or update on fluxo_execucoes
  for each row execute function preparar_execucao_fluxo();

-- ---------------------------------------------------------------------------------------------
-- 3. Envios automáticos

create table fluxo_envios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  execucao_id uuid not null references fluxo_execucoes (id) on delete cascade,
  no_id text not null check (char_length(no_id) between 1 and 40),
  tipo text not null check (tipo in ('texto', 'resposta', 'audio', 'midia', 'documento', 'produto')),
  resumo text check (resumo is null or char_length(resumo) <= 200),
  criado_em timestamptz not null default now(),
  dia date not null default dia_no_brasil()
);

create index fluxo_envios_execucao_idx on fluxo_envios (execucao_id, criado_em);
create index fluxo_envios_owner_idx on fluxo_envios (owner_id, criado_em desc);

alter table fluxo_envios enable row level security;

create policy "fluxo_envios_select_own" on fluxo_envios
  for select to authenticated using (owner_id = auth.uid());
create policy "fluxo_envios_insert_own" on fluxo_envios
  for insert to authenticated with check (owner_id = auth.uid());

revoke all on table fluxo_envios from anon;
revoke update, delete, truncate on table fluxo_envios from authenticated;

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
  -- a mesma trava das execuções: dois navegadores não passam do limite juntos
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

create trigger fluxo_envios_preparar before insert on fluxo_envios
  for each row execute function preparar_envio_fluxo();

-- ---------------------------------------------------------------------------------------------
-- Gatilho de posse (0031) passa a conhecer fluxo_id e execucao_id. Mesmo corpo da 0076, com as chaves
-- novas no mapa (copie o mapa inteiro se redefinir de novo).

create or replace function checar_posse_relacionada() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  novo jsonb := to_jsonb(new);
  antigo jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  refs constant jsonb := '{
    "produto_id": "produtos", "variacao_id": "produto_variacoes", "venda_id": "vendas",
    "parcela_id": "parcelas", "cliente_id": "clientes", "canal_id": "canais_venda",
    "forma_pagamento_id": "formas_pagamento", "categoria_id": "categorias", "fornecedor_id": "fornecedores",
    "movimento_estoque_id": "movimentos_estoque", "lancamento_caixa_id": "lancamentos_caixa",
    "resposta_id": "respostas_prontas", "midia_id": "midias", "sequencia_id": "sequencias",
    "fluxo_id": "fluxos", "execucao_id": "fluxo_execucoes"
  }';
  coluna text;
  existe boolean;
begin
  for coluna in select jsonb_object_keys(refs) loop
    -- só confere o que mudou: UPDATE comum não paga a consulta
    if novo ->> coluna is not null and (novo ->> coluna) is distinct from (antigo ->> coluna) then
      execute format('select exists (select 1 from %I where id = $1 and owner_id = $2)', refs ->> coluna)
        into existe
        using (novo ->> coluna)::uuid, new.owner_id;
      if not existe then
        raise exception 'registro relacionado não encontrado (%)', coluna;
      end if;
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function checar_posse_relacionada() from public, anon, authenticated;

create trigger fluxo_execucoes_posse before insert or update on fluxo_execucoes
  for each row execute function checar_posse_relacionada();
create trigger fluxo_envios_posse before insert on fluxo_envios
  for each row execute function checar_posse_relacionada();

-- ---------------------------------------------------------------------------------------------
-- Reordenar (como reordenar_sequencias) e o uso da área WhatsApp com os fluxos

create or replace function reordenar_fluxos(p_ids uuid[]) returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  if coalesce(cardinality(p_ids), 0) > 30 then
    raise exception 'Lista grande demais.';
  end if;
  update fluxos f
    set ordem = x.posicao - 1
    from unnest(p_ids) with ordinality as x (id, posicao)
    where f.id = x.id and f.owner_id = auth.uid();
end;
$$;

revoke execute on function reordenar_fluxos(uuid[]) from public, anon;
grant execute on function reordenar_fluxos(uuid[]) to authenticated;

-- Mesmo corpo da 0077, com fluxos e as mensagens automáticas de hoje
create or replace function uso_whatsapp() returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'mensagens', (select count(*) from respostas_prontas where owner_id = auth.uid()),
    'sequencias', (select count(*) from sequencias where owner_id = auth.uid()),
    'audios', (select count(*) from midias where owner_id = auth.uid() and tipo = 'audio'),
    'imagens', (select count(*) from midias where owner_id = auth.uid() and tipo = 'imagem'),
    'videos', (select count(*) from midias where owner_id = auth.uid() and tipo = 'video'),
    'documentos', (select count(*) from midias where owner_id = auth.uid() and tipo = 'documento'),
    'fluxos', (select count(*) from fluxos where owner_id = auth.uid()),
    'envios_hoje', coalesce((select envios from fluxo_uso_diario where owner_id = auth.uid() and dia = dia_no_brasil()), 0),
    'bytes', u.bytes,
    'arquivos_storage', u.arquivos
  )
  from midias_uso_storage() u
  where auth.uid() is not null
$$;

revoke execute on function uso_whatsapp() from public, anon;
grant execute on function uso_whatsapp() to authenticated;
revoke execute on function dia_no_brasil() from public, anon;
grant execute on function dia_no_brasil() to authenticated;
