-- Área WhatsApp no app (Mensagens, Áudios, Fotos e vídeos, Documentos e Sequências) e barra de
-- favoritos na extensão do WhatsApp Web. Quem envia é sempre o dono, com um clique por envio.
--
-- 1. favorito em respostas_prontas, midias e sequencias (coração no app e chips na extensão)
-- 2. midias aceita vídeo MP4 (até 16 MB) e documentos além do PDF (Word, Excel, PowerPoint, CSV e
--    texto). Foto, áudio e documento continuam até 10 MB. A conta continua com 50 MB e 200 arquivos.
--    O bucket passa a 16 MB por arquivo (o maior caso); o limite de cada tipo é conferido no gatilho
--    da tabela com o tamanho real lido do Storage. Os mesmos números vivem em src/lib/midias.ts.
-- 3. uso_whatsapp(): quantos itens de cada tipo e o espaço usado, só da própria conta.

-- ---------------------------------------------------------------------------------------------
-- 1. Favorito

alter table respostas_prontas add column if not exists favorito boolean not null default false;
alter table midias add column if not exists favorito boolean not null default false;
alter table sequencias add column if not exists favorito boolean not null default false;

create index if not exists respostas_prontas_favorito_idx on respostas_prontas (owner_id) where favorito;
create index if not exists midias_favorito_idx on midias (owner_id) where favorito;
create index if not exists sequencias_favorito_idx on sequencias (owner_id) where favorito;

-- ---------------------------------------------------------------------------------------------
-- 2. Vídeo e documentos

update storage.buckets
  set public = false,
      file_size_limit = 16777216,
      allowed_mime_types = array[
        'image/jpeg', 'image/png', 'image/webp',
        'video/mp4',
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/csv', 'text/plain',
        'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/amr'
      ]
  where id = 'midias';

alter table midias drop constraint if exists midias_tipo_check;
alter table midias drop constraint if exists midias_mime_check;
alter table midias drop constraint if exists midias_tamanho_check;
alter table midias drop constraint if exists midias_path_do_dono;
alter table midias drop constraint if exists midias_tipo_confere;
alter table midias drop constraint if exists midias_duracao_so_audio;

alter table midias add constraint midias_tipo_check check (tipo in ('imagem', 'video', 'documento', 'audio'));
alter table midias add constraint midias_mime_check check (
  mime in (
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv', 'text/plain',
    'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/amr'
  )
);
alter table midias add constraint midias_tamanho_check check (
  tamanho >= 1 and tamanho <= case when tipo = 'video' then 16777216 else 10485760 end
);
alter table midias add constraint midias_path_do_dono check (
  caminho_do_dono(path, owner_id)
  and path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|pdf|docx|xlsx|pptx|csv|txt|m4a|mp3|ogg|aac|amr)$'
);
alter table midias add constraint midias_tipo_confere check (
  case tipo
    when 'imagem' then mime like 'image/%'
    when 'video' then mime = 'video/mp4'
    when 'documento' then mime like 'application/%' or mime like 'text/%'
    else mime like 'audio/%'
  end
);
alter table midias add constraint midias_duracao_so_audio check (duracao is null or tipo in ('audio', 'video'));

-- Mesmo corpo da 0074, com o limite por tipo: vídeo até 16 MB, o resto até 10 MB (o bucket só
-- trava 16 MB para todos). O tamanho continua vindo do Storage, nunca do navegador.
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

revoke execute on function preparar_midia() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Uso da conta na área WhatsApp. Roda com a RLS de quem chama: só conta o que é dele. O espaço
--    vem de midias_uso_storage(), que lê storage.objects: chamada uma vez só, e só nas páginas da área
--    (o menu do app confere só se existe algum item, pelo índice do dono).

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
    'bytes', u.bytes,
    'arquivos_storage', u.arquivos
  )
  from midias_uso_storage() u
  where auth.uid() is not null
$$;

revoke execute on function uso_whatsapp() from public, anon;
grant execute on function uso_whatsapp() to authenticated;
