-- Roteiro de segurança (auditoria de 07/10/2026). Roda depois das migrations 0029 a 0034.
-- Sempre desfaz tudo no fim: o último comando é um RAISE EXCEPTION com o resultado, então nada fica gravado.
-- Como rodar: colar no SQL Editor do Supabase (ou execute_sql) e ler a mensagem de erro final.
--   "SEGURANCA OK ..."  = todos os testes passaram
--   "SEGURANCA FALHOU ..." = lista o que falhou
-- Precisa de pelo menos 2 contas e de um dono com produto e venda; o que não der para testar vai em "pulados".

do $teste$
declare
  a uuid;            -- dono dos dados usados no teste
  b uuid;            -- outra conta (o "atacante")
  prod_a uuid;
  venda_a uuid;
  criada_a timestamptz;
  ia_id uuid;
  n integer;
  oks integer := 0;
  falhas text[] := '{}';
  pulados text[] := '{}';
  v_ts timestamptz;
  tem_0032 boolean;
  tem_0033 boolean;
  tem_0034 boolean;
begin
  select owner_id into a from vendas order by created_at limit 1;
  select id into prod_a from produtos where owner_id = a order by created_at limit 1;
  select id, created_at into venda_a, criada_a from vendas where owner_id = a order by created_at limit 1;
  select id into b from auth.users where id <> a order by created_at limit 1;
  -- cada bloco só roda se a migration dele já foi aplicada (0031 é obrigatória)
  tem_0032 := not exists (select 1 from pg_policies where tablename = 'ia_geracoes' and policyname = 'ia_geracoes_delete_own');
  tem_0033 := exists (select 1 from pg_constraint where conname = 'produto_fotos_path_do_dono');
  tem_0034 := to_regprocedure('consumir_limite(text,integer,integer)') is not null;
  if a is null or b is null or prod_a is null then
    raise exception 'SEGURANCA PULADA: faltam 2 contas, um produto e uma venda para testar';
  end if;

  -- sem os limites de plano atrapalhando o que está sendo testado
  alter table ia_geracoes disable trigger ia_geracoes_limites_do_plano;
  alter table produto_fotos disable trigger produto_fotos_limites_do_plano;
  alter table produto_fotos disable trigger produto_fotos_limite;

  -- A1/A2: B não grava nada apontando para o produto de A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into produto_variacoes (owner_id, produto_id, nome_combinacao) values (b, prod_a, 'INJETADA');
    falhas := array_append(falhas, 'B inseriu variação no produto de A');
  exception when others then
    if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('variação recusada pelo motivo errado: ' || sqlerrm)); end if;
  end;
  execute 'set local role authenticated';
  begin
    insert into produto_fotos (owner_id, produto_id, path) values (b, prod_a, b::text || '/x/foto.jpg');
    falhas := array_append(falhas, 'B inseriu foto no produto de A');
  exception when others then
    if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('foto recusada pelo motivo errado: ' || sqlerrm)); end if;
  end;
  execute 'set local role authenticated';
  begin
    insert into ia_geracoes (owner_id, produto_id, canal, modelo) values (b, prod_a, 'teste', 'teste');
    falhas := array_append(falhas, 'B inseriu geração de IA no produto de A');
  exception when others then
    if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('IA recusada pelo motivo errado: ' || sqlerrm)); end if;
  end;
  execute 'set local role authenticated';
  begin
    insert into produto_anuncios (owner_id, produto_id) values (b, prod_a);
    falhas := array_append(falhas, 'B inseriu anúncio no produto de A');
  exception when others then
    if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('anúncio recusado pelo motivo errado: ' || sqlerrm)); end if;
  end;

  -- o próprio dono continua conseguindo
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into produto_variacoes (owner_id, produto_id, nome_combinacao) values (a, prod_a, 'TESTE-DONO');
    oks := oks + 1;
  exception when others then
    falhas := array_append(falhas, ('dono não conseguiu criar variação: ' || sqlerrm));
  end;
  execute 'set local role authenticated';
  begin
    insert into produto_fotos (owner_id, produto_id, path) values (a, prod_a, a::text || '/' || prod_a::text || '/teste.jpg');
    oks := oks + 1;
  exception when others then
    falhas := array_append(falhas, ('dono não conseguiu criar foto: ' || sqlerrm));
  end;

  -- A4: caminho de arquivo fora da pasta do dono é recusado pelo banco
  if tem_0033 then
  execute 'set local role authenticated';
  begin
    insert into produto_fotos (owner_id, produto_id, path) values (a, prod_a, b::text || '/x/foto.jpg');
    falhas := array_append(falhas, 'foto com caminho da pasta de outra conta foi aceita');
  exception when others then
    if sqlerrm like '%path_do_dono%' then oks := oks + 1; else falhas := array_append(falhas, ('caminho recusado pelo motivo errado: ' || sqlerrm)); end if;
  end;
  select count(*) into n from vitrines where owner_id = a;
  if n > 0 then
    execute 'set local role authenticated';
    begin
      update vitrines set banner_paths = array[b::text || '/x/banner.jpg'] where owner_id = a;
      falhas := array_append(falhas, 'banner com caminho de outra conta foi aceito');
    exception when others then
      if sqlerrm like '%banner_do_dono%' then oks := oks + 1; else falhas := array_append(falhas, ('banner recusado pelo motivo errado: ' || sqlerrm)); end if;
    end;
  else
    pulados := array_append(pulados, 'banner (a conta de teste não tem vitrine)');
  end if;
  execute 'reset role';
  if caminho_do_dono('../x/y.jpg', a) or caminho_do_dono(b::text || '/x.jpg', a) or not caminho_do_dono(a::text || '/p/x.jpg', a) then
    falhas := array_append(falhas, 'caminho_do_dono respondeu errado');
  else
    oks := oks + 1;
  end if;
  else
    pulados := array_append(pulados, '0033 (caminhos)');
  end if;

  -- A3: o usuário não zera a cota de IA nem o limite de vendas
  if tem_0032 then
  execute 'reset role';
  insert into ia_geracoes (owner_id, produto_id, canal, modelo) values (a, prod_a, 'teste', 'teste') returning id into ia_id;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  delete from ia_geracoes where id = ia_id;
  get diagnostics n = row_count;
  if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'usuário apagou linha de ia_geracoes'); end if;
  update ia_geracoes set created_at = '2020-01-01' where id = ia_id;
  execute 'reset role';
  select created_at into v_ts from ia_geracoes where id = ia_id;
  if v_ts > now() - interval '1 day' then oks := oks + 1; else falhas := array_append(falhas, 'usuário mudou created_at de ia_geracoes'); end if;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update vendas set created_at = '2020-01-01' where id = venda_a;
  delete from vendas where id = venda_a;
  get diagnostics n = row_count;
  execute 'reset role';
  select created_at into v_ts from vendas where id = venda_a;
  if v_ts is null then falhas := array_append(falhas, 'usuário apagou uma venda');
  elsif v_ts <> criada_a then falhas := array_append(falhas, 'usuário mudou created_at da venda');
  else oks := oks + 1; end if;
  else
    pulados := array_append(pulados, '0032 (limites travados)');
  end if;

  -- A5/A11/A7: o que é só da chave de serviço e o que continua público
  execute 'reset role';
  if tem_0034 then
  if consumir_limite('teste-limite', 2, 600) and consumir_limite('teste-limite', 2, 600) and not consumir_limite('teste-limite', 2, 600) then
    oks := oks + 1;
  else
    falhas := array_append(falhas, 'consumir_limite não limitou');
  end if;
  execute 'set local role anon';
  begin
    perform consumir_limite('x', 1, 60);
    falhas := array_append(falhas, 'anon chamou consumir_limite');
  exception when insufficient_privilege then oks := oks + 1; end;
  begin
    perform registrar_evento_vitrine('qualquer', 'visita', null, null);
    falhas := array_append(falhas, 'anon chamou registrar_evento_vitrine');
  exception when insufficient_privilege then oks := oks + 1; end;
  begin
    perform validar_cupom_vitrine('qualquer', 'CODIGO');
    falhas := array_append(falhas, 'anon chamou validar_cupom_vitrine');
  exception when insufficient_privilege then oks := oks + 1; end;
  execute 'reset role';
  else
    pulados := array_append(pulados, '0034 (limite de taxa)');
  end if;
  execute 'set local role anon';
  begin
    perform cancelar_venda(venda_a);
    falhas := array_append(falhas, 'anon chamou cancelar_venda');
  exception when insufficient_privilege then oks := oks + 1; end;
  begin
    perform vitrine_publica('qualquer');
    perform recibo_publico('00000000-0000-0000-0000-000000000000');
    oks := oks + 1;
  exception when others then
    falhas := array_append(falhas, ('função pública quebrou para anon: ' || sqlerrm));
  end;
  execute 'reset role';

  if to_regprocedure('admin_funil_por_conta()') is not null then
    execute 'set local role anon';
    begin
      perform admin_funil_por_conta();
      falhas := array_append(falhas, 'anon chamou admin_funil_por_conta');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
    execute 'set local role authenticated';
    begin
      perform admin_funil_por_conta();
      falhas := array_append(falhas, 'authenticated chamou admin_funil_por_conta');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
  else
    pulados := array_append(pulados, '0069 (funil por conta)');
  end if;

  if to_regclass('public.cancelamento_motivos') is not null then
    execute 'set local role anon';
    begin
      perform 1 from cancelamento_motivos;
      falhas := array_append(falhas, 'anon leu cancelamento_motivos');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
    execute 'set local role authenticated';
    begin
      perform 1 from cancelamento_motivos;
      falhas := array_append(falhas, 'authenticated leu cancelamento_motivos');
    exception when insufficient_privilege then oks := oks + 1; end;
    begin
      insert into cancelamento_motivos (owner_id, assinatura_id, motivo) values (gen_random_uuid(), 'x', 'outro');
      falhas := array_append(falhas, 'authenticated inseriu em cancelamento_motivos');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
    -- o insert acima também falharia só pelo RLS: confere o RLS e as permissões separadamente
    if (select relrowsecurity from pg_class where oid = 'public.cancelamento_motivos'::regclass) then
      oks := oks + 1;
    else
      falhas := array_append(falhas, 'cancelamento_motivos sem RLS');
    end if;
    if has_table_privilege('anon', 'public.cancelamento_motivos', 'insert, update, delete')
       or has_table_privilege('authenticated', 'public.cancelamento_motivos', 'insert, update, delete') then
      falhas := array_append(falhas, 'cancelamento_motivos com permissão de escrita');
    else
      oks := oks + 1;
    end if;
  else
    pulados := array_append(pulados, '0071 (motivo do cancelamento)');
  end if;

  if to_regclass('public.cadastro_origem') is not null then
    execute 'set local role anon';
    begin
      perform 1 from cadastro_origem;
      falhas := array_append(falhas, 'anon leu cadastro_origem');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
    execute 'set local role authenticated';
    begin
      perform 1 from cadastro_origem;
      falhas := array_append(falhas, 'authenticated leu cadastro_origem');
    exception when insufficient_privilege then oks := oks + 1; end;
    execute 'reset role';
    if (select relrowsecurity from pg_class where oid = 'public.cadastro_origem'::regclass) then
      oks := oks + 1;
    else
      falhas := array_append(falhas, 'cadastro_origem sem RLS');
    end if;
    if has_table_privilege('anon', 'public.cadastro_origem', 'insert, update, delete')
       or has_table_privilege('authenticated', 'public.cadastro_origem', 'insert, update, delete') then
      falhas := array_append(falhas, 'cadastro_origem com permissão de escrita');
    else
      oks := oks + 1;
    end if;
  else
    pulados := array_append(pulados, '0072 (origem do cadastro)');
  end if;

  -- 0073: respostas prontas. A cria, B não lê, não altera, não apaga, não reordena nem grava em nome
  -- de A; anon não faz nada; o banco trava tamanho e atalho.
  if to_regclass('public.respostas_prontas') is not null then
    declare
      rp_a uuid;
      t text;
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into respostas_prontas (titulo, texto, atalho, ordem) values ('Teste A', 'Oi, aqui é da {negocio}', 'testea', 7)
        returning id into rp_a;
      oks := oks + 1;

      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from respostas_prontas where id = rp_a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B leu resposta pronta de A'); end if;
      update respostas_prontas set texto = 'INVADIDO' where id = rp_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B alterou resposta pronta de A'); end if;
      delete from respostas_prontas where id = rp_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B apagou resposta pronta de A'); end if;
      perform reordenar_respostas_prontas(array[rp_a]);
      begin
        insert into respostas_prontas (owner_id, titulo, texto) values (a, 'INJETADA', 'x');
        falhas := array_append(falhas, 'B gravou resposta pronta em nome de A');
      exception when others then oks := oks + 1; end;

      execute 'reset role';
      select texto into t from respostas_prontas where id = rp_a;
      if t = 'Oi, aqui é da {negocio}' then oks := oks + 1; else falhas := array_append(falhas, 'resposta de A mudou depois de B'); end if;
      select ordem::text into t from respostas_prontas where id = rp_a;
      if t = '7' then oks := oks + 1; else falhas := array_append(falhas, 'B reordenou resposta de A'); end if;

      execute 'set local role anon';
      begin
        perform 1 from respostas_prontas;
        falhas := array_append(falhas, 'anon leu respostas_prontas');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        insert into respostas_prontas (owner_id, titulo, texto) values (a, 'ANON', 'x');
        falhas := array_append(falhas, 'anon gravou respostas_prontas');
      exception when others then oks := oks + 1; end;
      begin
        perform reordenar_respostas_prontas(array[rp_a]);
        falhas := array_append(falhas, 'anon chamou reordenar_respostas_prontas');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into respostas_prontas (titulo, texto) values ('Longa', repeat('x', 2001));
        falhas := array_append(falhas, 'texto acima de 2000 caracteres aceito');
      exception when check_violation then oks := oks + 1; end;
      begin
        insert into respostas_prontas (titulo, texto, atalho) values ('Atalho', 'x', 'Com Espaço');
        falhas := array_append(falhas, 'atalho fora do padrão aceito');
      exception when check_violation then oks := oks + 1; end;
      begin
        insert into respostas_prontas (titulo, texto, atalho) values ('Repetido', 'x', 'testea');
        falhas := array_append(falhas, 'atalho repetido na mesma conta aceito');
      exception when unique_violation then oks := oks + 1; end;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0073 (respostas prontas)');
  end if;

  -- 0074: biblioteca de mídia. A registra só arquivo que está no Storage (tamanho e tipo vêm de lá);
  -- B não lê, não altera, não apaga, não liga à resposta de A nem grava na pasta de A; anon nada;
  -- limites de 50 MB e 200 arquivos por conta travados na tabela e na política de envio.
  if to_regclass('public.midias') is not null then
    declare
      md_a uuid;
      rp_a2 uuid;
      rp_b2 uuid;
      p_a text := a::text || '/' || gen_random_uuid()::text || '.m4a';
      t text;
    begin
      -- o arquivo "no Storage" (linha de storage.objects, desfeita no fim como todo o resto)
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', p_a, a, jsonb_build_object('size', 12345, 'mimetype', 'audio/mp4'));

      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho, origem)
        values ('audio', 'Áudio A', 'Áudio A.m4a', p_a, 'audio/mp4', 1, 'arquivo') returning id into md_a;
      select tamanho::text into t from midias where id = md_a;
      if t = '12345' then oks := oks + 1; else falhas := array_append(falhas, 'tamanho da mídia não veio do Storage'); end if;
      update midias set tamanho = 1, path = a::text || '/outro.m4a', mime = 'audio/ogg' where id = md_a;
      select tamanho::text || path || mime into t from midias where id = md_a;
      if t = '12345' || p_a || 'audio/mp4' then oks := oks + 1; else falhas := array_append(falhas, 'dono mudou tamanho, caminho ou tipo da mídia'); end if;
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho)
          values ('audio', 'Fantasma', 'f.m4a', a::text || '/' || gen_random_uuid()::text || '.m4a', 'audio/mp4', 10);
        falhas := array_append(falhas, 'mídia registrada sem arquivo no Storage');
      exception when others then
        if sqlerrm like '%não encontrado%' then oks := oks + 1; else falhas := array_append(falhas, ('mídia sem arquivo recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      insert into respostas_prontas (titulo, texto) values ('Resposta A', 'x') returning id into rp_a2;
      update midias set resposta_id = rp_a2 where id = md_a;
      oks := oks + 1;

      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from midias where id = md_a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B leu mídia de A'); end if;
      select count(*) into n from storage.objects where bucket_id = 'midias' and name = p_a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B viu o arquivo de A no Storage'); end if;
      update midias set titulo = 'INVADIDO' where id = md_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B alterou mídia de A'); end if;
      delete from midias where id = md_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'B apagou mídia de A'); end if;
      begin
        insert into storage.objects (bucket_id, name, owner, metadata)
          values ('midias', a::text || '/' || gen_random_uuid()::text || '.m4a', b, '{"size": 10}'::jsonb);
        falhas := array_append(falhas, 'B gravou arquivo na pasta de A');
      exception when others then oks := oks + 1; end;
      begin
        insert into midias (owner_id, tipo, titulo, nome_arquivo, path, mime, tamanho)
          values (a, 'audio', 'INJETADA', 'x.m4a', p_a, 'audio/mp4', 1);
        falhas := array_append(falhas, 'B registrou mídia em nome de A');
      exception when others then oks := oks + 1; end;
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho)
          values ('audio', 'Roubada', 'x.m4a', p_a, 'audio/mp4', 1);
        falhas := array_append(falhas, 'B registrou o arquivo de A como seu');
      exception when others then oks := oks + 1; end;
      execute 'reset role';
      -- B com um arquivo próprio tenta ligar à resposta de A
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', b::text || '/' || gen_random_uuid()::text || '.pdf', b, jsonb_build_object('size', 10, 'mimetype', 'application/pdf'))
        returning name into t;
      execute 'set local role authenticated';
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho, resposta_id)
          values ('documento', 'B', 'b.pdf', t, 'application/pdf', 1, rp_a2);
        falhas := array_append(falhas, 'B ligou mídia à resposta pronta de A');
      exception when others then
        if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('ligação à resposta de A recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      select titulo into t from midias where id = md_a;
      if t = 'Áudio A' then oks := oks + 1; else falhas := array_append(falhas, 'mídia de A mudou depois de B'); end if;
      -- A tenta passar a própria mídia para B ligando à resposta de B (posse conferida contra o dono novo)
      insert into respostas_prontas (owner_id, titulo, texto) values (b, 'Resposta B', 'x') returning id into rp_b2;
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        update midias set owner_id = b, resposta_id = rp_b2 where id = md_a;
        falhas := array_append(falhas, 'A trocou o dono da mídia e ligou à resposta de B');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      execute 'set local role anon';
      begin
        perform 1 from midias;
        falhas := array_append(falhas, 'anon leu midias');
      exception when insufficient_privilege then oks := oks + 1; end;
      select count(*) into n from storage.objects where bucket_id = 'midias';
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, 'anon viu arquivos do bucket midias'); end if;
      begin
        insert into storage.objects (bucket_id, name, metadata) values ('midias', a::text || '/anon.m4a', '{"size": 1}'::jsonb);
        falhas := array_append(falhas, 'anon gravou no bucket midias');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      -- tipo declarado diferente do arquivo no Storage: o banco usa o do Storage e recusa
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.jpg', a, jsonb_build_object('size', 10, 'mimetype', 'audio/mp4'))
        returning name into t;
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho) values ('imagem', 'Errada', 'x.jpg', t, 'image/jpeg', 1);
        falhas := array_append(falhas, 'mídia com tipo trocado aceita');
      exception when check_violation then oks := oks + 1; end;
      execute 'reset role';

      -- limites da conta: 50 MB (tabela e envio) e 200 arquivos (envio). A já tem 12345 + 10 bytes.
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.pdf', a, jsonb_build_object('size', 52428800 - 12345 + 1, 'mimetype', 'application/pdf'))
        returning name into t;
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into storage.objects (bucket_id, name, owner, metadata)
          values ('midias', a::text || '/' || gen_random_uuid()::text || '.m4a', a, '{"size": 10}'::jsonb);
        falhas := array_append(falhas, 'envio aceito com a conta em 50 MB');
      exception when others then oks := oks + 1; end;
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho) values ('documento', 'Grande', 'g.pdf', t, 'application/pdf', 1);
        falhas := array_append(falhas, 'biblioteca passou de 50 MB');
      exception when others then
        if sqlerrm like '%50 MB%' then oks := oks + 1; else falhas := array_append(falhas, ('50 MB recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      update storage.objects set metadata = '{"size": 1}'::jsonb where bucket_id = 'midias' and name = t;
      insert into storage.objects (bucket_id, name, owner, metadata)
        select 'midias', a::text || '/' || gen_random_uuid()::text || '.m4a', a, '{"size": 1}'::jsonb from generate_series(1, 200);
      execute 'set local role authenticated';
      begin
        insert into storage.objects (bucket_id, name, owner, metadata)
          values ('midias', a::text || '/' || gen_random_uuid()::text || '.m4a', a, '{"size": 1}'::jsonb);
        falhas := array_append(falhas, 'envio aceito com 200 arquivos na conta');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      -- bucket privado, com limite por arquivo e tipos fechados
      select (not public and file_size_limit <= 16777216 and not ('text/html' = any (allowed_mime_types)))::text into t
        from storage.buckets where id = 'midias';
      if t = 'true' then oks := oks + 1; else falhas := array_append(falhas, 'bucket midias público, sem limite ou aceitando qualquer tipo'); end if;
    end;
  else
    pulados := array_append(pulados, '0074 (biblioteca de mídia)');
  end if;

  -- 0075: venda sem duplicar (registrar_venda_unica): chave por conta, sem afrouxar posse nem limite
  if to_regprocedure('registrar_venda_unica(uuid,uuid,text,jsonb,numeric,venda_tipo_pagamento,text,text,integer,date,date,uuid,uuid,numeric,boolean,numeric)') is not null then
    declare
      prod_b uuid;
      ch uuid := gen_random_uuid();
      r jsonb;
      r2 jsonb;
      venda_b uuid;
      est integer;
      i integer;
    begin
      -- produto de B com estoque, criado pelo dono do banco (sem o limite de produtos atrapalhar)
      alter table produtos disable trigger produtos_limites_do_plano;
      insert into produtos (owner_id, nome, preco_varejo, custo, estoque_atual) values (b, 'TESTE 0075', 10, 4, 5)
        returning id into prod_b;
      alter table produtos enable trigger produtos_limites_do_plano;

      execute 'set local role anon';
      begin
        perform registrar_venda_unica(ch, null, null, jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 1, 'preco_unitario', 10)), 0, 'a_vista', null, null);
        falhas := array_append(falhas, 'anon chamou registrar_venda_unica');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      r := registrar_venda_unica(ch, null, 'TESTE', jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 2, 'preco_unitario', 10)), 0, 'a_vista', null, null);
      venda_b := (r->>'venda_id')::uuid;
      if (r->>'criada')::boolean then oks := oks + 1; else falhas := array_append(falhas, '0075: primeira chamada não criou a venda'); end if;
      r2 := registrar_venda_unica(ch, null, 'TESTE', jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 2, 'preco_unitario', 10)), 0, 'a_vista', null, null);
      if (r2->>'venda_id')::uuid = venda_b and not (r2->>'criada')::boolean then oks := oks + 1; else falhas := array_append(falhas, '0075: repetir a chave criou outra venda'); end if;
      select count(*) into n from vendas where chave_idempotencia = ch;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0075: venda duplicada pela chave'); end if;
      select estoque_atual into est from produtos where id = prod_b;
      if est = 3 then oks := oks + 1; else falhas := array_append(falhas, ('0075: estoque baixou errado, ficou ' || est)); end if;
      select count(*) into n from lancamentos_caixa where venda_id = venda_b;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0075: caixa duplicado ou ausente'); end if;
      begin
        perform registrar_venda_unica(gen_random_uuid(), null, null, jsonb_build_array(jsonb_build_object('produto_id', prod_a, 'quantidade', 1, 'preco_unitario', 1)), 0, 'a_vista', null, null, p_encomenda => true);
        falhas := array_append(falhas, '0075: B vendeu produto de A');
      exception when others then
        if sqlerrm like '%produto não encontrado%' then oks := oks + 1; else falhas := array_append(falhas, ('0075: produto de A recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      begin
        perform registrar_venda_unica(null, null, null, jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 1, 'preco_unitario', 1)), 0, 'a_vista', null, null);
        falhas := array_append(falhas, '0075: venda sem chave aceita');
      exception when others then oks := oks + 1; end;

      -- A com a mesma chave: cria a venda dela e nunca recebe a de B
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      r := registrar_venda_unica(ch, null, 'TESTE', jsonb_build_array(jsonb_build_object('produto_id', prod_a, 'quantidade', 1, 'preco_unitario', 1)), 0, 'a_vista', null, null, p_encomenda => true);
      if (r->>'criada')::boolean and (r->>'venda_id')::uuid <> venda_b then oks := oks + 1; else falhas := array_append(falhas, '0075: A recebeu a venda de B pela chave'); end if;
      update vendas set chave_idempotencia = gen_random_uuid() where id = venda_b;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0075: A mexeu na chave da venda de B'); end if;
      execute 'reset role';

      -- plano grátis no limite: chave nova é recusada pelo gatilho; repetir a chave já usada só devolve a venda
      update auth.users set created_at = now() - interval '60 days' where id = b;
      delete from assinaturas where owner_id = b;
      alter table vendas disable trigger vendas_limites_do_plano;
      for i in 1..25 loop
        insert into vendas (owner_id, valor_total, cliente_nome) values (b, 0, 'TESTE limite');
      end loop;
      alter table vendas enable trigger vendas_limites_do_plano;
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        perform registrar_venda_unica(gen_random_uuid(), null, null, jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 1, 'preco_unitario', 1)), 0, 'a_vista', null, null);
        falhas := array_append(falhas, '0075: passou do limite do plano grátis');
      exception when others then
        if sqlerrm like '%limite de%vendas%' then oks := oks + 1; else falhas := array_append(falhas, ('0075: limite recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      r2 := registrar_venda_unica(ch, null, 'TESTE', jsonb_build_array(jsonb_build_object('produto_id', prod_b, 'quantidade', 2, 'preco_unitario', 10)), 0, 'a_vista', null, null);
      if (r2->>'venda_id')::uuid = venda_b then oks := oks + 1; else falhas := array_append(falhas, '0075: repetir a chave no limite não devolveu a venda'); end if;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0075 (venda sem duplicar)');
  end if;

  -- 0076: sequências. B não lê, não altera, não apaga nem reordena as de A; não põe passo na sequência
  -- de A nem aponta para resposta ou arquivo de A; anon nada; 50 sequências e 20 passos travados.
  if to_regclass('public.sequencia_passos') is not null then
    declare
      sq_a uuid;
      ps_a uuid;
      ps_a2 uuid;
      rp_a3 uuid;
      rp_a4 uuid;
      sq_b uuid;
      t text;
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into sequencias (titulo, ordem) values ('TESTE 0076', 3) returning id into sq_a;
      insert into respostas_prontas (titulo, texto) values ('Resposta 0076', 'Oi {negocio}') returning id into rp_a3;
      insert into respostas_prontas (titulo, texto) values ('Outra 0076', 'x') returning id into rp_a4;
      insert into sequencia_passos (sequencia_id, ordem, texto) values (sq_a, 0, 'Boas-vindas') returning id into ps_a;
      insert into sequencia_passos (sequencia_id, ordem, resposta_id) values (sq_a, 1, rp_a3) returning id into ps_a2;
      select count(*) into n from sequencia_passos where sequencia_id = sq_a;
      if n = 2 then oks := oks + 1; else falhas := array_append(falhas, '0076: A não criou os passos dela'); end if;
      begin
        insert into sequencia_passos (sequencia_id) values (sq_a);
        falhas := array_append(falhas, '0076: passo vazio aceito');
      exception when others then
        if sqlerrm like '%precisa de um texto%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: passo vazio recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      begin
        insert into sequencia_passos (sequencia_id, texto, resposta_id) values (sq_a, 'x', rp_a3);
        falhas := array_append(falhas, '0076: passo com texto e resposta aceito');
      exception when check_violation then oks := oks + 1; end;
      begin
        insert into sequencia_passos (sequencia_id, texto) values (sq_a, repeat('x', 2001));
        falhas := array_append(falhas, '0076: texto acima de 2000 caracteres aceito');
      exception when check_violation then oks := oks + 1; end;
      -- limite de 20 passos por sequência
      insert into sequencia_passos (sequencia_id, ordem, texto) select sq_a, g, 'p' from generate_series(2, 19) g;
      begin
        insert into sequencia_passos (sequencia_id, texto) values (sq_a, 'vigésimo primeiro');
        falhas := array_append(falhas, '0076: passou de 20 passos');
      exception when others then
        if sqlerrm like '%20 passos%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: limite de passos recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      delete from sequencia_passos where sequencia_id = sq_a and texto = 'p';
      -- apagar a resposta deixa o passo vazio, sem apagar o passo nem travar a exclusão
      delete from respostas_prontas where id = rp_a3;
      select count(*) into n from sequencia_passos where id = ps_a2 and resposta_id is null;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0076: apagar a resposta apagou ou travou o passo'); end if;
      execute 'reset role';

      -- B
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from sequencias where id = sq_a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B leu sequência de A'); end if;
      select count(*) into n from sequencia_passos where sequencia_id = sq_a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B leu passos de A'); end if;
      update sequencias set titulo = 'INVADIDO' where id = sq_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B alterou sequência de A'); end if;
      update sequencia_passos set texto = 'INVADIDO' where id = ps_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B alterou passo de A'); end if;
      delete from sequencia_passos where id = ps_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B apagou passo de A'); end if;
      delete from sequencias where id = sq_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0076: B apagou sequência de A'); end if;
      perform reordenar_sequencias(array[sq_a]);
      perform reordenar_passos_sequencia(sq_a, array[ps_a2, ps_a]);
      begin
        insert into sequencia_passos (owner_id, sequencia_id, texto) values (b, sq_a, 'INJETADO');
        falhas := array_append(falhas, '0076: B pôs passo na sequência de A');
      exception when others then
        if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: passo na sequência de A recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      begin
        insert into sequencias (owner_id, titulo) values (a, 'INJETADA');
        falhas := array_append(falhas, '0076: B criou sequência em nome de A');
      exception when others then oks := oks + 1; end;
      insert into sequencias (titulo) values ('Sequência B') returning id into sq_b;
      begin
        insert into sequencia_passos (sequencia_id, resposta_id) values (sq_b, rp_a4);
        falhas := array_append(falhas, '0076: B apontou para resposta de A');
      exception when others then
        if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: resposta de A recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      -- arquivo de A (visto pelo dono do banco, não por B)
      select id::text into t from midias where owner_id = a limit 1;
      if t is not null then
        execute 'set local role authenticated';
        begin
          insert into sequencia_passos (sequencia_id, midia_id) values (sq_b, t::uuid);
          falhas := array_append(falhas, '0076: B apontou para arquivo de A');
        exception when others then
          if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: arquivo de A recusado pelo motivo errado: ' || sqlerrm)); end if;
        end;
        execute 'reset role';
      end if;
      execute 'set local role authenticated';
      -- B não move o passo dele para a sequência de A
      insert into sequencia_passos (sequencia_id, texto) values (sq_b, 'meu') returning id::text into t;
      begin
        update sequencia_passos set sequencia_id = sq_a where id = t::uuid;
        falhas := array_append(falhas, '0076: B moveu passo para a sequência de A');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      select titulo into t from sequencias where id = sq_a;
      if t = 'TESTE 0076' then oks := oks + 1; else falhas := array_append(falhas, '0076: sequência de A mudou depois de B'); end if;
      select (select ordem from sequencia_passos where id = ps_a)::text || ',' || (select ordem from sequencia_passos where id = ps_a2)::text into t;
      if t = '0,1' then oks := oks + 1; else falhas := array_append(falhas, ('0076: B reordenou passos de A: ' || coalesce(t, 'nada'))); end if;
      select ordem::text into t from sequencias where id = sq_a;
      if t = '3' then oks := oks + 1; else falhas := array_append(falhas, '0076: B reordenou sequência de A'); end if;
      select count(*) into n from sequencia_passos where sequencia_id = sq_a;
      if n = 2 then oks := oks + 1; else falhas := array_append(falhas, '0076: passos de A mudaram depois de B'); end if;

      -- anon
      execute 'set local role anon';
      begin
        perform 1 from sequencias;
        falhas := array_append(falhas, '0076: anon leu sequencias');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        perform 1 from sequencia_passos;
        falhas := array_append(falhas, '0076: anon leu sequencia_passos');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        insert into sequencias (owner_id, titulo) values (a, 'ANON');
        falhas := array_append(falhas, '0076: anon gravou sequencias');
      exception when others then oks := oks + 1; end;
      begin
        perform reordenar_passos_sequencia(sq_a, array[ps_a]);
        falhas := array_append(falhas, '0076: anon chamou reordenar_passos_sequencia');
      exception when others then oks := oks + 1; end;
      execute 'reset role';

      -- A reordena e o limite de 50 sequências
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform reordenar_passos_sequencia(sq_a, array[ps_a2, ps_a]);
      select ordem::text into t from sequencia_passos where id = ps_a;
      if t = '1' then oks := oks + 1; else falhas := array_append(falhas, '0076: A não reordenou os passos dela'); end if;
      select count(*) into n from sequencias where owner_id = a;
      insert into sequencias (titulo) select 'S' || g from generate_series(n + 1, 50) g;
      begin
        insert into sequencias (titulo) values ('Quinquagésima primeira');
        falhas := array_append(falhas, '0076: passou de 50 sequências');
      exception when others then
        if sqlerrm like '%50 sequências%' then oks := oks + 1; else falhas := array_append(falhas, ('0076: limite de sequências recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0076 (sequências)');
  end if;

  -- 0077: área WhatsApp. Favorito só do dono; vídeo até 16 MB e o resto até 10 MB, com o tamanho do
  -- Storage; documentos novos com o tipo conferido; uso_whatsapp só conta o que é da conta; anon nada.
  if to_regprocedure('uso_whatsapp()') is not null then
    declare
      rp_f uuid;
      sq_f uuid;
      md_f uuid;
      md_v uuid;
      t text;
      j jsonb;
      fav boolean;
      v_bytes_b bigint;
    begin
      execute 'reset role';
      -- o bloco da 0076 deixou A no limite de 50 sequências: abre espaço para uma
      delete from sequencias where owner_id = a and titulo ~ '^S[0-9]+$';
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into respostas_prontas (titulo, texto) values ('Fav 0077', 'x') returning id into rp_f;
      insert into sequencias (titulo) values ('Fav 0077') returning id into sq_f;
      update respostas_prontas set favorito = true where id = rp_f;
      update sequencias set favorito = true where id = sq_f;
      select count(*) into n from respostas_prontas where id = rp_f and favorito;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0077: A não marcou a resposta como favorita'); end if;
      select count(*) into n from sequencias where id = sq_f and favorito;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0077: A não marcou a sequência como favorita'); end if;
      execute 'reset role';

      -- arquivos no Storage criados como postgres (o bloco da 0074 deixou a conta com 200 arquivos no envio)
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.mp4', a, jsonb_build_object('size', 12000000, 'mimetype', 'video/mp4'))
        returning name into t;
      execute 'set local role authenticated';
      insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho, duracao)
        values ('video', 'Vídeo A', 'v.mp4', t, 'video/mp4', 1, 30) returning id into md_v;
      select tamanho::text || mime into t from midias where id = md_v;
      if t = '12000000video/mp4' then oks := oks + 1; else falhas := array_append(falhas, ('0077: vídeo de 12 MB não registrou certo: ' || coalesce(t, 'nada'))); end if;
      update midias set favorito = true where id = md_v;
      select count(*) into n from midias where id = md_v and favorito;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0077: A não marcou o arquivo como favorito'); end if;
      execute 'reset role';

      -- foto de 12 MB: passa no bucket (16 MB) mas não na tabela (10 MB)
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.jpg', a, jsonb_build_object('size', 12000000, 'mimetype', 'image/jpeg'))
        returning name into t;
      execute 'set local role authenticated';
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho) values ('imagem', 'Grande', 'g.jpg', t, 'image/jpeg', 1);
        falhas := array_append(falhas, '0077: foto acima de 10 MB aceita');
      exception when others then
        if sqlerrm like '%10 MB%' then oks := oks + 1; else falhas := array_append(falhas, ('0077: foto grande recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.mp4', a, jsonb_build_object('size', 16777217, 'mimetype', 'video/mp4'))
        returning name into t;
      execute 'set local role authenticated';
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho) values ('video', 'Enorme', 'e.mp4', t, 'video/mp4', 1);
        falhas := array_append(falhas, '0077: vídeo acima de 16 MB aceito');
      exception when others then
        if sqlerrm like '%16 MB%' then oks := oks + 1; else falhas := array_append(falhas, ('0077: vídeo grande recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';

      -- documento do Word entra como documento, com o tipo do Storage; foto declarada como vídeo, não
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.docx', a,
          jsonb_build_object('size', 100, 'mimetype', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
        returning name into t;
      execute 'set local role authenticated';
      insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho)
        values ('documento', 'Contrato', 'c.docx', t, 'application/pdf', 1) returning id into md_f;
      select mime into t from midias where id = md_f;
      if t like '%wordprocessingml%' then oks := oks + 1; else falhas := array_append(falhas, '0077: documento Word não registrou com o tipo do Storage'); end if;
      execute 'reset role';
      insert into storage.objects (bucket_id, name, owner, metadata)
        values ('midias', a::text || '/' || gen_random_uuid()::text || '.mp4', a, jsonb_build_object('size', 100, 'mimetype', 'image/jpeg'))
        returning name into t;
      execute 'set local role authenticated';
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho) values ('video', 'Falso', 'f.mp4', t, 'video/mp4', 1);
        falhas := array_append(falhas, '0077: foto registrada como vídeo');
      exception when check_violation then oks := oks + 1; end;
      begin
        insert into midias (tipo, titulo, nome_arquivo, path, mime, tamanho)
          values ('documento', 'Exe', 'x.exe', a::text || '/' || gen_random_uuid()::text || '.exe', 'application/pdf', 1);
        falhas := array_append(falhas, '0077: caminho .exe aceito');
      exception when others then oks := oks + 1; end;
      j := uso_whatsapp();
      if (j ->> 'videos')::int >= 1 and (j ->> 'documentos')::int >= 1 and (j ->> 'mensagens')::int >= 1 and (j ->> 'bytes')::bigint > 0 then
        oks := oks + 1;
      else
        falhas := array_append(falhas, ('0077: uso_whatsapp de A errado: ' || coalesce(j::text, 'nada')));
      end if;
      execute 'reset role';

      -- B não marca nem desmarca favorito de A, e o uso dele não conta o de A
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      update respostas_prontas set favorito = false where id = rp_f;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0077: B mexeu no favorito da resposta de A'); end if;
      update midias set favorito = false where id = md_v;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0077: B mexeu no favorito do arquivo de A'); end if;
      update sequencias set favorito = false where id = sq_f;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0077: B mexeu no favorito da sequência de A'); end if;
      select count(*) into n from midias where id = md_v;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0077: B leu o vídeo de A'); end if;
      j := uso_whatsapp();
      select count(*) into n from midias where tipo = 'video';
      if (j ->> 'videos')::int = n then oks := oks + 1; else falhas := array_append(falhas, '0077: uso_whatsapp de B contou o de A'); end if;
      -- o espaço de B é só o da pasta de B (A tem um vídeo de 12 MB no bucket)
      select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint into v_bytes_b
        from storage.objects o where o.bucket_id = 'midias' and (storage.foldername(o.name))[1] = b::text;
      if (j ->> 'bytes')::bigint = v_bytes_b and (j ->> 'bytes')::bigint < 12000000 then oks := oks + 1;
      else falhas := array_append(falhas, ('0077: bytes de B somou arquivos de A: ' || coalesce(j ->> 'bytes', 'nada'))); end if;
      execute 'reset role';
      select (select favorito from respostas_prontas where id = rp_f) and (select favorito from midias where id = md_v)
        and (select favorito from sequencias where id = sq_f) into fav;
      if fav then oks := oks + 1; else falhas := array_append(falhas, '0077: favoritos de A mudaram depois de B'); end if;

      execute 'set local role anon';
      begin
        perform uso_whatsapp();
        falhas := array_append(falhas, '0077: anon chamou uso_whatsapp');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        update midias set favorito = true;
        falhas := array_append(falhas, '0077: anon mexeu em midias');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'reset role';
      select (not public and file_size_limit = 16777216 and 'video/mp4' = any (allowed_mime_types) and not ('text/html' = any (allowed_mime_types)))::text into t
        from storage.buckets where id = 'midias';
      if t = 'true' then oks := oks + 1; else falhas := array_append(falhas, '0077: bucket midias sem vídeo, com limite errado ou aceitando HTML'); end if;
    end;
  else
    pulados := array_append(pulados, '0077 (área WhatsApp)');
  end if;
  -- 0078: tem_itens_whatsapp (menu do app). Só olha o que é de quem chama; anon nada.
  if to_regprocedure('tem_itens_whatsapp()') is not null then
    declare
      tem boolean;
      espera boolean;
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select tem_itens_whatsapp() into tem;
      execute 'reset role';
      select exists (select 1 from respostas_prontas where owner_id = a) or exists (select 1 from midias where owner_id = a)
        or exists (select 1 from sequencias where owner_id = a) into espera;
      if tem = espera and tem then oks := oks + 1; else falhas := array_append(falhas, '0078: tem_itens_whatsapp de A errado'); end if;
      -- B sem nada próprio: os itens de A não contam
      delete from sequencia_passos where owner_id = b;
      delete from sequencias where owner_id = b;
      delete from midias where owner_id = b;
      delete from respostas_prontas where owner_id = b;
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select tem_itens_whatsapp() into tem;
      if tem = false then oks := oks + 1; else falhas := array_append(falhas, '0078: tem_itens_whatsapp de B contou os itens de A'); end if;
      execute 'reset role';
      execute 'set local role anon';
      begin
        perform tem_itens_whatsapp();
        falhas := array_append(falhas, '0078: anon chamou tem_itens_whatsapp');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0078 (tem_itens_whatsapp)');
  end if;

  -- 0079: fluxos automáticos. Grafo com forma e tamanho travados, ligar só com um Iniciar, 30 fluxos;
  -- execução só de fluxo ligado e do dono, uma ativa por conversa, sem reinício antes do intervalo,
  -- nunca em status ou lista; envio só de execução rodando, 30 por execução, 200 por dia, 2 s entre
  -- envios; histórico sem apagar e uso diário só o banco escreve; conta B e anon sem nada de A.
  if to_regclass('public.fluxo_execucoes') is not null then
    declare
      fx_a uuid;
      fx_off uuid;
      fx_b uuid;
      ex_a uuid;
      ex_a2 uuid;
      ex_b uuid;
      t text;
      j jsonb;
      g_ok constant jsonb := '{"versao":1,"nos":[{"id":"ini","tipo":"iniciar","x":0,"y":0,"dados":{}},{"id":"t1","tipo":"texto","x":0,"y":200,"dados":{"texto":"oi"}}],"ligacoes":[{"id":"l1","de":"ini","saida":"proximo","para":"t1"}]}';
      g_sem_ini constant jsonb := '{"versao":1,"nos":[{"id":"t1","tipo":"texto","x":0,"y":0,"dados":{"texto":"oi"}}],"ligacoes":[]}';
    begin
      execute 'reset role';
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into fluxos (titulo, grafo) values ('Fluxo 0078', g_ok) returning id into fx_a;
      update fluxos set ativo = true where id = fx_a;
      select count(*) into n from fluxos where id = fx_a and ativo and owner_id = a;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0079: A não ligou o próprio fluxo'); end if;
      insert into fluxos (titulo, grafo) values ('Desligado 0078', g_sem_ini) returning id into fx_off;
      begin
        update fluxos set ativo = true where id = fx_off;
        falhas := array_append(falhas, '0079: fluxo sem Iniciar foi ligado');
      exception when check_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        insert into fluxos (titulo, grafo) values ('Enorme', jsonb_build_object('versao', 1, 'ligacoes', '[]'::jsonb,
          'nos', (select jsonb_agg(jsonb_build_object('id', 'n' || g, 'tipo', 'texto')) from generate_series(1, 61) g)));
        falhas := array_append(falhas, '0079: grafo com 61 nós aceito');
      exception when check_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        insert into fluxos (titulo, grafo) values ('Torto', '{"nos": "x"}');
        falhas := array_append(falhas, '0079: grafo fora do formato aceito');
      exception when check_violation then oks := oks + 1; end;

      -- execução: A começa numa conversa; outra ativa na mesma conversa, não
      execute 'set local role authenticated';
      insert into fluxo_execucoes (fluxo_id, conversa, contato_nome) values (fx_a, '5511999990000@c.us', 'Cliente') returning id into ex_a;
      select fluxo_titulo into t from fluxo_execucoes where id = ex_a;
      if t = 'Fluxo 0078' then oks := oks + 1; else falhas := array_append(falhas, '0079: execução sem o nome do fluxo'); end if;
      execute 'reset role';
      update fluxos set ativo = true, grafo = g_ok where id = fx_off;
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_off, '5511999990000@c.us');
        falhas := array_append(falhas, '0079: duas execuções ativas na mesma conversa');
      exception when unique_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, 'status@broadcast');
        falhas := array_append(falhas, '0079: execução em status aceita');
      exception when check_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, '1234567890@broadcast');
        falhas := array_append(falhas, '0079: execução em lista de transmissão aceita');
      exception when check_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      update fluxos set ativo = false where id = fx_off;
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_off, '5511888880000@c.us');
        falhas := array_append(falhas, '0079: execução de fluxo desligado');
      exception when others then
        if sqlerrm like '%desligado%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: fluxo desligado recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;

      -- envio: o primeiro passa; o segundo logo em seguida espera o intervalo
      execute 'set local role authenticated';
      insert into fluxo_envios (execucao_id, no_id, tipo, resumo) values (ex_a, 't1', 'texto', 'oi');
      select count(*) into n from fluxo_envios where execucao_id = ex_a;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0079: A não registrou o envio'); end if;
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (ex_a, 't1', 'texto');
        falhas := array_append(falhas, '0079: dois envios sem o intervalo mínimo');
      exception when others then
        if sqlerrm like '%Espere%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: intervalo recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      begin
        update fluxo_envios set resumo = 'mudou';
        falhas := array_append(falhas, '0079: A mudou um envio registrado');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        delete from fluxo_execucoes where id = ex_a;
        falhas := array_append(falhas, '0079: A apagou o histórico');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        update fluxo_uso_diario set envios = 0;
        falhas := array_append(falhas, '0079: A zerou o próprio uso do dia');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        update fluxo_execucoes set conversa = '5511777770000@c.us' where id = ex_a;
        falhas := array_append(falhas, '0079: A trocou a conversa da execução');
      exception when others then oks := oks + 1; end;

      -- limite por execução: 30 envios já registrados (gravados direto, sem o intervalo)
      execute 'reset role';
      alter table fluxo_envios disable trigger fluxo_envios_preparar;
      insert into fluxo_envios (owner_id, execucao_id, no_id, tipo, criado_em)
        select a, ex_a, 't1', 'texto', now() - interval '1 hour' from generate_series(1, 29);
      alter table fluxo_envios enable trigger fluxo_envios_preparar;
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (ex_a, 't1', 'texto');
        falhas := array_append(falhas, '0079: passou de 30 mensagens numa execução');
      exception when others then
        if sqlerrm like '%30 mensagens%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: limite por execução recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;

      -- pausada não envia; terminada não volta
      execute 'set local role authenticated';
      update fluxo_execucoes set estado = 'pausada', motivo = 'Você escreveu na conversa.' where id = ex_a;
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (ex_a, 't1', 'texto');
        falhas := array_append(falhas, '0079: execução pausada enviou');
      exception when others then
        if sqlerrm like '%não está rodando%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: pausada recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      update fluxo_execucoes set estado = 'concluida' where id = ex_a;
      select count(*) into n from fluxo_execucoes where id = ex_a and terminada_em is not null;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0079: execução concluída sem a hora do fim'); end if;
      begin
        update fluxo_execucoes set estado = 'rodando' where id = ex_a;
        falhas := array_append(falhas, '0079: execução terminada voltou a rodar');
      exception when others then
        if sqlerrm like '%já terminou%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: volta recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      -- o mesmo fluxo não recomeça para o mesmo contato antes de 24 h
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, '5511999990000@c.us');
        falhas := array_append(falhas, '0079: fluxo recomeçou para o mesmo contato antes do intervalo');
      exception when others then
        if sqlerrm like '%há pouco%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: reinício recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, '120363000000000000@g.us') returning id into ex_a2;

      -- limites do dia (contador mexido como postgres)
      execute 'reset role';
      update fluxo_uso_diario set envios = 200 where owner_id = a and dia = dia_no_brasil();
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (ex_a2, 't1', 'texto');
        falhas := array_append(falhas, '0079: passou de 200 mensagens automáticas no dia');
      exception when others then
        if sqlerrm like '%200 mensagens%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: limite do dia recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      update fluxo_uso_diario set execucoes = 300 where owner_id = a and dia = dia_no_brasil();
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, '5511666660000@c.us');
        falhas := array_append(falhas, '0079: passou de 300 execuções no dia');
      exception when others then
        if sqlerrm like '%300 fluxos%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: limite de execuções recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      j := uso_whatsapp();
      if (j ->> 'fluxos')::int >= 2 and (j ->> 'envios_hoje')::int = 200 then oks := oks + 1; else falhas := array_append(falhas, ('0079: uso_whatsapp sem os fluxos: ' || coalesce(j::text, 'nada'))); end if;
      execute 'reset role';

      -- B não vê nem mexe em nada de A
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from fluxos where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B leu os fluxos de A'); end if;
      select count(*) into n from fluxo_execucoes where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B leu as execuções de A'); end if;
      select count(*) into n from fluxo_envios where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B leu os envios de A'); end if;
      select count(*) into n from fluxo_uso_diario where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B leu o uso de A'); end if;
      update fluxos set ativo = false, grafo = g_sem_ini where id = fx_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B mexeu no fluxo de A'); end if;
      update fluxo_execucoes set estado = 'interrompida' where id = ex_a2;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B parou a execução de A'); end if;
      delete from fluxos where id = fx_a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0079: B apagou o fluxo de A'); end if;
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (fx_a, '5511555550000@c.us');
        falhas := array_append(falhas, '0079: B começou o fluxo de A');
      exception when others then
        if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: execução de B recusada pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (ex_a2, 'x', 'texto');
        falhas := array_append(falhas, '0079: B registrou envio na execução de A');
      exception when others then
        if sqlerrm like '%relacionado%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: envio de B recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      begin
        insert into fluxos (owner_id, titulo) values (a, 'INJETADO');
        falhas := array_append(falhas, '0079: B criou fluxo na conta de A');
      exception when others then oks := oks + 1; end;
      -- B pode ter o próprio fluxo e execução na mesma conversa (contas separadas)
      execute 'set local role authenticated';
      insert into fluxos (titulo, grafo, ativo) values ('Fluxo B', g_ok, true) returning id into fx_b;
      insert into fluxo_execucoes (fluxo_id, conversa) values (fx_b, '5511999990000@c.us') returning id into ex_b;
      select count(*) into n from fluxo_execucoes;
      if n = 1 then oks := oks + 1; else falhas := array_append(falhas, '0079: B vê execuções que não são dele'); end if;
      execute 'reset role';
      select ativo::text || grafo::text into t from fluxos where id = fx_a;
      if t = 'true' || g_ok::text then oks := oks + 1; else falhas := array_append(falhas, '0079: fluxo de A mudou depois de B'); end if;

      -- anon: nada
      execute 'set local role anon';
      begin
        perform 1 from fluxos;
        falhas := array_append(falhas, '0079: anon leu fluxos');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        perform 1 from fluxo_execucoes;
        falhas := array_append(falhas, '0079: anon leu fluxo_execucoes');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        perform 1 from fluxo_envios;
        falhas := array_append(falhas, '0079: anon leu fluxo_envios');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        perform 1 from fluxo_uso_diario;
        falhas := array_append(falhas, '0079: anon leu fluxo_uso_diario');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        insert into fluxo_execucoes (owner_id, fluxo_id, conversa) values (a, fx_a, '5511444440000@c.us');
        falhas := array_append(falhas, '0079: anon começou uma execução');
      exception when insufficient_privilege then oks := oks + 1; end;
      begin
        perform reordenar_fluxos(array[fx_a]);
        falhas := array_append(falhas, '0079: anon chamou reordenar_fluxos');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'reset role';

      -- apagar o fluxo (como o dono) mantém o histórico sem o fluxo
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      delete from fluxos where id = fx_a;
      select count(*) into n from fluxo_execucoes where id in (ex_a, ex_a2) and fluxo_id is null;
      if n = 2 then oks := oks + 1; else falhas := array_append(falhas, '0079: apagar o fluxo levou o histórico junto'); end if;

      -- limite de 30 fluxos por conta
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into fluxos (titulo) select 'F' || g from generate_series(1, 30 - (select count(*) from fluxos)::int) g;
      begin
        insert into fluxos (titulo) values ('Trigésimo primeiro');
        falhas := array_append(falhas, '0079: passou de 30 fluxos');
      exception when others then
        if sqlerrm like '%30 fluxos%' then oks := oks + 1; else falhas := array_append(falhas, ('0079: limite de fluxos recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0079 (fluxos automáticos)');
  end if;

  -- 0080: ajustes dos fluxos. Execução esquecida há mais de 25 h não trava a conversa; o "set null"
  -- do apagar não reabre execução terminada; B não grava linha com o dono A nem lendo pelo gatilho.
  if to_regclass('public.fluxo_execucoes') is not null and exists (
    select 1 from pg_proc where proname = 'preparar_execucao_fluxo' and prosrc like '%25 hours%'
  ) then
    declare
      fx uuid;
      ex_velha uuid;
      ex_nova uuid;
      t text;
      g constant jsonb := '{"versao":1,"nos":[{"id":"ini","tipo":"iniciar","x":0,"y":0,"dados":{}},{"id":"t1","tipo":"texto","x":0,"y":200,"dados":{"texto":"oi"}}],"ligacoes":[{"id":"l1","de":"ini","saida":"proximo","para":"t1"}]}';
    begin
      execute 'reset role';
      delete from fluxos where owner_id = a and titulo ~ '^F[0-9]+$';
      -- o bloco da 0079 deixou A nos limites do dia
      update fluxo_uso_diario set execucoes = 0, envios = 0 where owner_id = a and dia = dia_no_brasil();
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into fluxos (titulo, grafo, ativo, reiniciar_horas) values ('Fluxo 0080', g, true, 1) returning id into fx;
      insert into fluxo_execucoes (fluxo_id, conversa) values (fx, '5511333330000@c.us') returning id into ex_velha;
      execute 'reset role';
      -- a extensão perdeu essa execução: parada desde dois dias atrás
      alter table fluxo_execucoes disable trigger fluxo_execucoes_preparar;
      update fluxo_execucoes set atualizada_em = now() - interval '2 days', iniciada_em = now() - interval '2 days', estado = 'pausada' where id = ex_velha;
      alter table fluxo_execucoes enable trigger fluxo_execucoes_preparar;
      execute 'set local role authenticated';
      insert into fluxo_execucoes (fluxo_id, conversa) values (fx, '5511333330000@c.us') returning id into ex_nova;
      select estado into t from fluxo_execucoes where id = ex_velha;
      if t = 'interrompida' then oks := oks + 1; else falhas := array_append(falhas, ('0080: execução esquecida não foi encerrada: ' || coalesce(t, 'nada'))); end if;
      update fluxo_execucoes set estado = 'concluida' where id = ex_nova;
      execute 'reset role';
      -- o "set null" junto com reabrir é recusado
      begin
        update fluxo_execucoes set fluxo_id = null, estado = 'rodando' where id = ex_nova;
        falhas := array_append(falhas, '0080: execução terminada reabriu junto com o set null');
      exception when others then
        if sqlerrm like '%junto com o fluxo%' or sqlerrm like '%só sai quando%' then oks := oks + 1; else falhas := array_append(falhas, ('0080: reabrir recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      -- B tenta gravar com o dono A: recusado no gatilho, sem dizer nada do fluxo de A
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (owner_id, fluxo_id, conversa) values (a, fx, '5511222220000@c.us');
        falhas := array_append(falhas, '0080: B gravou execução com o dono A');
      exception when others then
        if sqlerrm like '%outra conta%' then oks := oks + 1; else falhas := array_append(falhas, ('0080: B recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      begin
        insert into fluxo_envios (owner_id, execucao_id, no_id, tipo) values (a, ex_nova, 't1', 'texto');
        falhas := array_append(falhas, '0080: B gravou envio com o dono A');
      exception when others then
        if sqlerrm like '%outra conta%' then oks := oks + 1; else falhas := array_append(falhas, ('0080: envio de B recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      -- apagar o fluxo (o dono) leva só o fluxo_id, sem reabrir nada
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      delete from fluxos where id = fx;
      select count(*)::text into t from fluxo_execucoes where id in (ex_velha, ex_nova) and fluxo_id is null and estado in ('interrompida', 'concluida');
      if t = '2' then oks := oks + 1; else falhas := array_append(falhas, '0080: apagar o fluxo mexeu no estado das execuções'); end if;
      -- o menu conta os fluxos
      execute 'set local role authenticated';
      if tem_itens_whatsapp() then oks := oks + 1; else falhas := array_append(falhas, '0080: tem_itens_whatsapp sem os fluxos'); end if;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0080 (ajustes dos fluxos)');
  end if;

  -- 0081: travas que falham fechadas. Envio só com o fluxo existindo e ligado; desligar e apagar
  -- interrompem as execuções; a mesma pessoa em @lid e @c.us é uma só; fluxo_id não some à mão;
  -- interruptor geral na conta só do dono.
  if to_regclass('public.fluxo_interruptor') is not null then
    declare
      f1 uuid;
      f2 uuid;
      x1 uuid;
      x2 uuid;
      t text;
      g constant jsonb := '{"versao":1,"nos":[{"id":"ini","tipo":"iniciar","x":0,"y":0,"dados":{}},{"id":"t1","tipo":"texto","x":0,"y":200,"dados":{"texto":"oi"}}],"ligacoes":[{"id":"l1","de":"ini","saida":"proximo","para":"t1"}]}';
    begin
      execute 'reset role';
      delete from fluxos where owner_id = a and titulo ~ '^F[0-9]+$';
      update fluxo_uso_diario set execucoes = 0, envios = 0 where owner_id = a and dia = dia_no_brasil();
      update fluxo_envios set criado_em = criado_em - interval '1 minute' where owner_id = a;
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into fluxos (titulo, grafo, ativo) values ('Fluxo 0081 a', g, true) returning id into f1;
      insert into fluxos (titulo, grafo, ativo) values ('Fluxo 0081 b', g, true) returning id into f2;
      -- a pessoa chega como @lid; a extensão manda a chave com o número
      insert into fluxo_execucoes (fluxo_id, conversa, conversa_chave) values (f1, '123456789012345@lid', '5511444440001@c.us') returning id into x1;
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (f2, '5511444440001@c.us');
        falhas := array_append(falhas, '0081: a mesma pessoa em @lid e @c.us teve duas execuções');
      exception when unique_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      -- a mesma conversa com outra chave (o número apareceu depois): continua uma execução só
      begin
        insert into fluxo_execucoes (fluxo_id, conversa, conversa_chave) values (f2, '123456789012345@lid', '123456789012345@lid');
        falhas := array_append(falhas, '0082: a mesma conversa teve duas execuções com chaves diferentes');
      exception when unique_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        insert into fluxo_execucoes (fluxo_id, conversa, conversa_chave) values (f2, '120363000000000099@g.us', '5511444440001@c.us');
        falhas := array_append(falhas, '0081: grupo aceitou chave de outra conversa');
      exception when others then oks := oks + 1; end;
      execute 'set local role authenticated';
      begin
        update fluxo_execucoes set fluxo_id = null where id = x1;
        falhas := array_append(falhas, '0081: fluxo_id anulado à mão com o fluxo existindo');
      exception when others then
        if sqlerrm like '%só sai quando%' then oks := oks + 1; else falhas := array_append(falhas, ('0081: anular recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'set local role authenticated';
      insert into fluxo_envios (execucao_id, no_id, tipo) values (x1, 't1', 'texto');
      oks := oks + 1;
      execute 'reset role';
      -- fluxo desligado sem passar pelo gatilho que interrompe: o envio é recusado assim mesmo
      alter table fluxos disable trigger fluxos_parar_execucoes_desligar;
      update fluxos set ativo = false where id = f1;
      alter table fluxos enable trigger fluxos_parar_execucoes_desligar;
      delete from fluxo_envios where execucao_id = x1;
      execute 'set local role authenticated';
      begin
        insert into fluxo_envios (execucao_id, no_id, tipo) values (x1, 't1', 'texto');
        falhas := array_append(falhas, '0081: envio de fluxo desligado aceito');
      exception when others then
        if sqlerrm like '%desligado%' then oks := oks + 1; else falhas := array_append(falhas, ('0081: envio de fluxo desligado recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      execute 'reset role';
      update fluxos set ativo = true where id = f1;
      -- desligar pelo app interrompe a execução
      execute 'set local role authenticated';
      update fluxos set ativo = false where id = f1;
      select estado || ':' || coalesce(motivo, '') into t from fluxo_execucoes where id = x1;
      if t = 'interrompida:O fluxo foi desligado.' then oks := oks + 1; else falhas := array_append(falhas, ('0081: desligar não interrompeu: ' || coalesce(t, 'nada'))); end if;
      -- reinício pela chave: o mesmo fluxo para a mesma pessoa, agora em @c.us, antes de 24 h
      update fluxos set ativo = true where id = f1;
      begin
        insert into fluxo_execucoes (fluxo_id, conversa) values (f1, '5511444440001@c.us');
        falhas := array_append(falhas, '0081: reinício pela outra forma do número passou');
      exception when others then
        if sqlerrm like '%há pouco%' then oks := oks + 1; else falhas := array_append(falhas, ('0081: reinício recusado pelo motivo errado: ' || sqlerrm)); end if;
      end;
      -- apagar o fluxo interrompe e depois tira o fluxo_id
      execute 'set local role authenticated';
      insert into fluxo_execucoes (fluxo_id, conversa) values (f2, '5511444440002@c.us') returning id into x2;
      delete from fluxos where id = f2;
      select estado || ':' || coalesce(motivo, '') || ':' || coalesce(fluxo_id::text, 'nulo') into t from fluxo_execucoes where id = x2;
      if t = 'interrompida:O fluxo foi apagado.:nulo' then oks := oks + 1; else falhas := array_append(falhas, ('0081: apagar não interrompeu: ' || coalesce(t, 'nada'))); end if;
      -- interruptor geral na conta
      -- (com a 0083 a chave é por navegador; antes dela, por conta)
      if exists (select 1 from information_schema.columns where table_name = 'fluxo_interruptor' and column_name = 'dispositivo') then
        insert into fluxo_interruptor (dispositivo, ligado) values ('11111111-1111-4111-8111-111111111111', true) on conflict (owner_id, dispositivo) do update set ligado = true;
      else
        execute 'insert into fluxo_interruptor (ligado) values (true) on conflict (owner_id) do update set ligado = true';
      end if;
      select bool_or(ligado)::text into t from fluxo_interruptor where owner_id = a;
      if t = 'true' then oks := oks + 1; else falhas := array_append(falhas, '0081: A não gravou o interruptor'); end if;
      execute 'reset role';
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from fluxo_interruptor where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0081: B leu o interruptor de A'); end if;
      update fluxo_interruptor set ligado = false where owner_id = a;
      get diagnostics n = row_count;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0081: B mexeu no interruptor de A'); end if;
      begin
        insert into fluxo_interruptor (owner_id, dispositivo, ligado) values (a, '22222222-2222-4222-8222-222222222222', false);
        falhas := array_append(falhas, '0081: B gravou interruptor na conta de A');
      exception when others then oks := oks + 1; end;
      execute 'reset role';
      execute 'set local role anon';
      begin
        perform 1 from fluxo_interruptor;
        falhas := array_append(falhas, '0081: anon leu fluxo_interruptor');
      exception when insufficient_privilege then oks := oks + 1; end;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0081 (travas dos fluxos)');
  end if;

  -- 0083: interruptor por navegador (cada um a sua linha, até 20 por conta) e a limpeza da execução
  -- esquecida pela chave OU pela conversa.
  if exists (select 1 from information_schema.columns where table_name = 'fluxo_interruptor' and column_name = 'dispositivo') then
    declare
      f1 uuid;
      x1 uuid;
      x2 uuid;
      t text;
      g constant jsonb := '{"versao":1,"nos":[{"id":"ini","tipo":"iniciar","x":0,"y":0,"dados":{}},{"id":"t1","tipo":"texto","x":0,"y":200,"dados":{"texto":"oi"}}],"ligacoes":[{"id":"l1","de":"ini","saida":"proximo","para":"t1"}]}';
    begin
      execute 'reset role';
      update fluxo_uso_diario set execucoes = 0, envios = 0 where owner_id = a and dia = dia_no_brasil();
      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into fluxo_interruptor (dispositivo, ligado) values ('11111111-1111-4111-8111-111111111111', true) on conflict (owner_id, dispositivo) do update set ligado = true;
      insert into fluxo_interruptor (dispositivo, ligado) values ('22222222-2222-4222-8222-222222222222', false) on conflict (owner_id, dispositivo) do update set ligado = false;
      select string_agg(dispositivo || '=' || ligado::text, ',' order by dispositivo) into t from fluxo_interruptor where dispositivo in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
      if t = '11111111-1111-4111-8111-111111111111=true,22222222-2222-4222-8222-222222222222=false' then oks := oks + 1; else falhas := array_append(falhas, ('0083: dois navegadores não ficaram com linhas próprias: ' || coalesce(t, 'nada'))); end if;
      begin
        insert into fluxo_interruptor (dispositivo, ligado) values ('nao-e-uuid', true);
        falhas := array_append(falhas, '0083: dispositivo fora do formato aceito');
      exception when check_violation then oks := oks + 1; end;
      execute 'set local role authenticated';
      insert into fluxo_interruptor (dispositivo, ligado) select gen_random_uuid()::text, false from generate_series(1, 25);
      select count(*) into n from fluxo_interruptor where owner_id = a;
      if n <= 20 then oks := oks + 1; else falhas := array_append(falhas, ('0083: passou de 20 navegadores: ' || n)); end if;
      -- execução esquecida na mesma conversa com outra chave: a nova começa e a velha é encerrada
      insert into fluxos (titulo, grafo, ativo) values ('Fluxo 0083', g, true) returning id into f1;
      insert into fluxo_execucoes (fluxo_id, conversa, conversa_chave) values (f1, '123456789099999@lid', '123456789099999@lid') returning id into x1;
      execute 'reset role';
      alter table fluxo_execucoes disable trigger fluxo_execucoes_preparar;
      update fluxo_execucoes set atualizada_em = now() - interval '2 days', iniciada_em = now() - interval '2 days' where id = x1;
      alter table fluxo_execucoes enable trigger fluxo_execucoes_preparar;
      update fluxos set reiniciar_horas = 1 where id = f1;
      execute 'set local role authenticated';
      insert into fluxo_execucoes (fluxo_id, conversa, conversa_chave) values (f1, '123456789099999@lid', '5511333390000@c.us') returning id into x2;
      select estado into t from fluxo_execucoes where id = x1;
      if t = 'interrompida' then oks := oks + 1; else falhas := array_append(falhas, ('0083: a esquecida da mesma conversa (outra chave) não foi encerrada: ' || coalesce(t, 'nada'))); end if;
      execute 'reset role';
      -- B não vê nem grava os navegadores de A
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into n from fluxo_interruptor where owner_id = a;
      if n = 0 then oks := oks + 1; else falhas := array_append(falhas, '0083: B viu os navegadores de A'); end if;
      execute 'reset role';
    end;
  else
    pulados := array_append(pulados, '0083 (interruptor por navegador)');
  end if;

  if cardinality(falhas) = 0 then
    raise exception 'SEGURANCA OK: % testes passaram. Pulados: %. (resultado, tudo desfeito)', oks, pulados;
  else
    raise exception 'SEGURANCA FALHOU: % passaram, falhas: %. Pulados: %. (tudo desfeito)', oks, falhas, pulados;
  end if;
end;
$teste$;
