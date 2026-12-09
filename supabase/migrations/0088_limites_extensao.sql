-- Extensão do WhatsApp nos planos (decisão de 2026-12-10): limites por plano, downgrade sem apagar nada.
--
-- Números: grátis 5 mensagens prontas, 2 áudios, 3 fotos e arquivos (imagem, vídeo, documento) e 1 fluxo.
-- Marcon e teste de 14 dias: 200, 200, 200 e 30. O admin conta como Marcon e não tem teto de plano.
-- O limite conta itens guardados, não uso por mês. Lista de produtos e venda rápida seguem liberadas.
--
-- 1. limites_do_plano ganha zap_mensagens, zap_audios, zap_arquivos e zap_fluxos (única fonte da verdade;
--    src/lib/planos.ts repete os números, mude nos dois lugares).
-- 2. Downgrade determinístico: dentro de cada grupo e de cada dono, o item está liberado se a posição dele
--    por created_at e id for menor ou igual ao limite do plano atual. Os demais ficam guardados. O
--    created_at é travado pelos gatilhos, então reordenar a lista não troca qual item fica liberado.
--    Nada é apagado nem escondido: editar e apagar seguem livres. zap_liberado() diz se o item está
--    liberado e bloqueados_whatsapp() lista os guardados para o app e a extensão.
-- 3. Gatilhos BEFORE INSERT de respostas_prontas, midias (áudio separado de imagem, vídeo e documento) e
--    fluxos ficam com o teto do plano antes do teto global. Nenhuma trava antiga some: 200 itens, 50 MB,
--    16 e 10 MB por arquivo, 300 execuções por dia, 200 envios e dispositivo.
-- 4. Fluxo guardado: ligar é recusado (desligar sempre pode) e a execução não começa
--    (preparar_execucao_fluxo). Essa é a trava que vale; o motor e a tela só refletem a decisão dela.
-- 5. uso_do_plano soma as quatro contagens (o admin recebe null nos limites, como em ia_mes).
--
-- Risco aceito (a confirmar): mensagens, áudios e arquivos guardados são bloqueados no uso só pelo app e
-- pela extensão (a leitura é do próprio dono). Travar storage.objects quebraria as miniaturas.
-- Idempotente (create or replace).

-- ---------------------------------------------------------------------------------------------
-- 1. Limites por plano. O search_path vem de novo: create or replace troca a definição inteira.
create or replace function limites_do_plano(p_plano text) returns jsonb
language sql
immutable
set search_path = public
as $$
  select case
    when p_plano = 'gratis' then
      jsonb_build_object('vendas_mes', 20, 'produtos', 30, 'fotos_por_item', 3, 'importa_historico', false, 'ia_mes', 10,
        'zap_mensagens', 5, 'zap_audios', 2, 'zap_arquivos', 3, 'zap_fluxos', 1)
    else
      jsonb_build_object('vendas_mes', null, 'produtos', null, 'fotos_por_item', 10, 'importa_historico', true, 'ia_mes', 30,
        'zap_mensagens', 200, 'zap_audios', 200, 'zap_arquivos', 200, 'zap_fluxos', 30)
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Quem está liberado e quem está guardado

-- true se o item está liberado no plano atual do dono. Grupo: mensagens, audios, arquivos ou fluxos.
-- Item que não existe não é bloqueado por aqui (as outras travas cuidam dele).
create or replace function zap_liberado(p_owner uuid, p_grupo text, p_id uuid) returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_max integer;
  v_pos integer;
begin
  if auth.uid() is not null and p_owner is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  if eh_admin(p_owner) then
    return true;
  end if;
  if p_grupo not in ('mensagens', 'audios', 'arquivos', 'fluxos') then
    raise exception 'Grupo desconhecido.';
  end if;
  v_max := (limites_do_plano(plano_do_usuario(p_owner)) ->> ('zap_' || p_grupo))::integer;
  if v_max is null then
    return true;
  end if;
  if p_grupo = 'mensagens' then
    select count(*) into v_pos from respostas_prontas r
      where r.owner_id = p_owner and (r.created_at, r.id) <= (select x.created_at, x.id from respostas_prontas x where x.id = p_id and x.owner_id = p_owner);
  elsif p_grupo = 'audios' then
    select count(*) into v_pos from midias r
      where r.owner_id = p_owner and r.tipo = 'audio' and (r.created_at, r.id) <= (select x.created_at, x.id from midias x where x.id = p_id and x.owner_id = p_owner and x.tipo = 'audio');
  elsif p_grupo = 'arquivos' then
    select count(*) into v_pos from midias r
      where r.owner_id = p_owner and r.tipo <> 'audio' and (r.created_at, r.id) <= (select x.created_at, x.id from midias x where x.id = p_id and x.owner_id = p_owner and x.tipo <> 'audio');
  else
    select count(*) into v_pos from fluxos r
      where r.owner_id = p_owner and (r.created_at, r.id) <= (select x.created_at, x.id from fluxos x where x.id = p_id and x.owner_id = p_owner);
  end if;
  if v_pos = 0 then
    return true;
  end if;
  return v_pos <= v_max;
end;
$$;
revoke execute on function zap_liberado(uuid, text, uuid) from public, anon;
grant execute on function zap_liberado(uuid, text, uuid) to authenticated, service_role;

-- Para o app e a extensão: plano, limites e os ids guardados (lista vazia no Marcon, no teste e no admin).
-- Os limites vão null para o admin.
create or replace function bloqueados_whatsapp() returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_owner uuid := auth.uid();
  v_plano text;
  v_lim jsonb;
  v_admin boolean;
  v_m integer;
  v_a integer;
  v_f integer;
  v_x integer;
begin
  if v_owner is null then raise exception 'Sua sessão expirou. Entre novamente.'; end if;
  v_plano := plano_do_usuario(v_owner);
  v_lim := limites_do_plano(v_plano);
  v_admin := eh_admin(v_owner);
  v_m := (v_lim ->> 'zap_mensagens')::integer;
  v_a := (v_lim ->> 'zap_audios')::integer;
  v_f := (v_lim ->> 'zap_arquivos')::integer;
  v_x := (v_lim ->> 'zap_fluxos')::integer;
  return jsonb_build_object(
    'plano', v_plano,
    'limites', case when v_admin
      then jsonb_build_object('mensagens', null, 'audios', null, 'arquivos', null, 'fluxos', null)
      else jsonb_build_object('mensagens', v_m, 'audios', v_a, 'arquivos', v_f, 'fluxos', v_x) end,
    'guardados', case when v_admin
      then jsonb_build_object('mensagens', '[]'::jsonb, 'audios', '[]'::jsonb, 'arquivos', '[]'::jsonb, 'fluxos', '[]'::jsonb)
      else jsonb_build_object(
        'mensagens', coalesce((select jsonb_agg(x.id) from (select id from respostas_prontas where owner_id = v_owner order by created_at, id offset v_m) x), '[]'::jsonb),
        'audios', coalesce((select jsonb_agg(x.id) from (select id from midias where owner_id = v_owner and tipo = 'audio' order by created_at, id offset v_a) x), '[]'::jsonb),
        'arquivos', coalesce((select jsonb_agg(x.id) from (select id from midias where owner_id = v_owner and tipo <> 'audio' order by created_at, id offset v_f) x), '[]'::jsonb),
        'fluxos', coalesce((select jsonb_agg(x.id) from (select id from fluxos where owner_id = v_owner order by created_at, id offset v_x) x), '[]'::jsonb)) end
  );
end;
$$;
revoke execute on function bloqueados_whatsapp() from public, anon;
grant execute on function bloqueados_whatsapp() to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Criação: o teto do plano antes do teto global (o advisory lock de cada gatilho continua)

create or replace function preparar_resposta_pronta() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plano text;
  v_max integer;
  v_qtd integer;
begin
  if tg_op = 'INSERT' then
    -- dois cadastros ao mesmo tempo não passam juntos do limite
    perform pg_advisory_xact_lock(hashtextextended('respostas_prontas:' || new.owner_id::text, 0));
    select count(*) into v_qtd from respostas_prontas where owner_id = new.owner_id;
    -- o teto do plano vem antes do teto global (o admin conta como Marcon e não tem teto de plano)
    v_plano := plano_do_usuario(new.owner_id);
    v_max := (limites_do_plano(v_plano) ->> 'zap_mensagens')::integer;
    if v_qtd >= v_max and not eh_admin(new.owner_id) then
      if v_plano = 'gratis' then
        raise exception 'Seu plano grátis tem até % mensagens prontas. Assine o Marcon para criar mais.', v_max;
      end if;
      raise exception 'Limite de % mensagens prontas por conta.', v_max;
    end if;
    if v_qtd >= 200 then
      raise exception 'Limite de 200 respostas prontas por conta.';
    end if;
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function preparar_midia() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tamanho bigint;
  v_mime text;
  v_total bigint;
  v_qtd integer;
  v_plano text;
  v_max integer;
  v_grupo integer;
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('midias:' || new.owner_id::text, 0));
    select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_tamanho, v_mime
      from storage.objects o
      where o.bucket_id = 'midias' and o.name = new.path;
    if v_tamanho is null then
      raise exception 'Arquivo não encontrado. Envie de novo.';
    end if;
    new.tamanho := v_tamanho;
    new.mime := v_mime;
    select count(*), coalesce(sum(tamanho), 0) into v_qtd, v_total from midias where owner_id = new.owner_id;
    -- teto do plano por grupo (áudios; fotos, vídeos e documentos), antes do teto global. O admin não tem teto de plano.
    v_plano := plano_do_usuario(new.owner_id);
    if new.tipo = 'audio' then
      v_max := (limites_do_plano(v_plano) ->> 'zap_audios')::integer;
      select count(*) into v_grupo from midias where owner_id = new.owner_id and tipo = 'audio';
    else
      v_max := (limites_do_plano(v_plano) ->> 'zap_arquivos')::integer;
      select count(*) into v_grupo from midias where owner_id = new.owner_id and tipo <> 'audio';
    end if;
    if v_grupo >= v_max and not eh_admin(new.owner_id) then
      if v_plano = 'gratis' then
        if new.tipo = 'audio' then
          raise exception 'Seu plano grátis tem até % áudios. Assine o Marcon para criar mais.', v_max;
        end if;
        raise exception 'Seu plano grátis tem até % fotos e arquivos. Assine o Marcon para criar mais.', v_max;
      end if;
      if new.tipo = 'audio' then
        raise exception 'Limite de % áudios por conta.', v_max;
      end if;
      raise exception 'Limite de % fotos e arquivos por conta.', v_max;
    end if;
    if v_qtd >= 200 then
      raise exception 'Limite de 200 arquivos na biblioteca de mídia.';
    end if;
    if v_total + new.tamanho > 52428800 then
      raise exception 'A biblioteca de mídia passou de 50 MB. Apague algum arquivo antes.';
    end if;
    if new.tipo = 'video' and v_tamanho > 16777216 then
      raise exception 'O vídeo passa de 16 MB. Use um menor.';
    end if;
    if new.tipo is distinct from 'video' and v_tamanho > 10485760 then
      raise exception 'O arquivo passa de 10 MB. Use um menor.';
    end if;
    new.created_at := now();
  else
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Não dá para mudar o dono do arquivo.';
    end if;
    new.tipo := old.tipo;
    new.path := old.path;
    new.mime := old.mime;
    new.tamanho := old.tamanho;
    new.duracao := old.duracao;
    new.origem := old.origem;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function preparar_fluxo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plano text;
  v_max integer;
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'registro de outra conta';
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('fluxos:' || new.owner_id::text, 0));
    -- o teto do plano vem antes do teto global (o admin conta como Marcon e não tem teto de plano)
    v_plano := plano_do_usuario(new.owner_id);
    v_max := (limites_do_plano(v_plano) ->> 'zap_fluxos')::integer;
    if (select count(*) from fluxos where owner_id = new.owner_id) >= v_max and not eh_admin(new.owner_id) then
      if v_plano = 'gratis' then
        raise exception 'Seu plano grátis tem % fluxo. Assine o Marcon para criar até 30.', v_max;
      end if;
      raise exception 'Limite de % fluxos por conta.', v_max;
    end if;
    if (select count(*) from fluxos where owner_id = new.owner_id) >= 30 then
      raise exception 'Limite de 30 fluxos por conta.';
    end if;
    new.created_at := now();
  else
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Não dá para mudar o dono do fluxo.';
    end if;
    new.created_at := old.created_at;
    -- ligar um fluxo guardado (fora do plano) é recusado; desligar é sempre permitido
    if new.ativo and not old.ativo and not zap_liberado(new.owner_id, 'fluxos', new.id) then
      raise exception 'Este fluxo está fora do plano grátis. Assine o Marcon para ligar.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Execução: mesmo corpo da 0083, com a trava de fluxo guardado depois de "fluxo desligado"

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
    -- a trava que vale para o downgrade: fluxo guardado (fora do plano) não roda, mesmo ligado no banco
    if not zap_liberado(new.owner_id, 'fluxos', new.fluxo_id) then
      raise exception 'Este fluxo está fora do plano grátis. Assine o Marcon para usar.';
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

-- ---------------------------------------------------------------------------------------------
-- 5. Uso do plano: mesmo corpo da 0048, com as quatro contagens novas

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
    v_limites := v_limites || jsonb_build_object('ia_mes', null, 'zap_mensagens', null, 'zap_audios', null, 'zap_arquivos', null, 'zap_fluxos', null);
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
