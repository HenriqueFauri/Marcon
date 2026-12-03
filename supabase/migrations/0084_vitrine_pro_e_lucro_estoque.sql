-- 1. Lucro estimado em estoque: adiciona valor_venda_estoque no fim de produtos_com_estoque.
-- Precisa recriar: produtos ganhou colunas depois da 0008, e o p.* as colocaria no meio da
-- view antiga ("create or replace view" não aceita isso).
drop view if exists produtos_com_estoque;

create view produtos_com_estoque
with (security_invoker = true) as
select
  p.*,
  case
    when p.tem_variacoes then coalesce(v.estoque_total, 0)
    else p.estoque_atual
  end as estoque_total,
  case
    when p.tem_variacoes then coalesce(v.custo_min, p.custo)
    else p.custo
  end as custo_min,
  case
    when p.tem_variacoes then coalesce(v.custo_max, p.custo)
    else p.custo
  end as custo_max,
  case
    when p.tem_variacoes then coalesce(v.valor_estoque, 0)
    else greatest(p.estoque_atual, 0) * p.custo
  end as valor_estoque,
  case
    when p.tem_variacoes then coalesce(v.valor_venda_estoque, 0)
    else greatest(p.estoque_atual, 0) * p.preco_varejo
  end as valor_venda_estoque
from produtos p
left join (
  select
    pv.produto_id,
    sum(pv.estoque) as estoque_total,
    min(coalesce(pv.custo, pp.custo)) as custo_min,
    max(coalesce(pv.custo, pp.custo)) as custo_max,
    sum(greatest(pv.estoque, 0) * coalesce(pv.custo, pp.custo)) as valor_estoque,
    sum(greatest(pv.estoque, 0) * coalesce(pv.preco_venda, pp.preco_varejo)) as valor_venda_estoque
  from produto_variacoes pv
  join produtos pp on pp.id = pv.produto_id
  group by pv.produto_id
) v on v.produto_id = p.id;

-- 2. Vitrine profissional: parcelamento com taxas, identidade visual, apresentação inicial e contato.
alter table vitrines
  add column if not exists parcelamento jsonb not null default '[]'::jsonb check (jsonb_typeof(parcelamento) = 'array'),
  add column if not exists fonte text not null default 'padrao' check (fonte in ('padrao', 'serif', 'mono')),
  add column if not exists estilo_cartao text not null default 'arredondado' check (estilo_cartao in ('arredondado', 'quadrado', 'suave')),
  add column if not exists colunas_celular integer not null default 2 check (colunas_celular in (1, 2)),
  add column if not exists apresentacao_titulo text check (char_length(apresentacao_titulo) <= 80),
  add column if not exists apresentacao_texto text check (char_length(apresentacao_texto) <= 320),
  add column if not exists horario_atendimento text check (char_length(horario_atendimento) <= 80);

-- 3. Atualiza vitrine_dados mantendo tudo da 0061 e expondo os novos campos da loja.
create or replace function vitrine_dados(p_owner uuid) returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'loja', jsonb_build_object(
      'nome', coalesce(nullif(u.raw_user_meta_data->>'nome_negocio', ''), u.raw_user_meta_data->>'nome'),
      'logo_path', case when caminho_do_dono(u.raw_user_meta_data->>'empresa_logo_path', u.id) then u.raw_user_meta_data->>'empresa_logo_path' end,
      'whatsapp', vt.whatsapp,
      'cor', vt.cor,
      'tema', vt.tema,
      'cor_botao', vt.cor_botao,
      'cor_fundo', vt.cor_fundo,
      'cor_texto', vt.cor_texto,
      'cor_faixa', vt.cor_faixa,
      'boas_vindas', vt.boas_vindas,
      'anuncio', vt.anuncio,
      'entrega', vt.entrega,
      'frete_fixo', vt.frete_fixo,
      'regioes_frete', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'nome', r.nome, 'valor', r.valor) order by lower(r.nome))
        from vitrine_regioes_frete r where r.owner_id = vt.owner_id
      ), '[]'::jsonb),
      'instagram', vt.instagram,
      'endereco', case when vt.mostrar_endereco then nullif(u.raw_user_meta_data->>'empresa_endereco', '') end,
      'formas_pagamento', coalesce((
        select jsonb_agg(fp.nome order by fp.nome) from formas_pagamento fp where fp.owner_id = vt.owner_id
      ), '[]'::jsonb),
      'ref', (select a.codigo from afiliados a where a.owner_id = vt.owner_id),
      'parcelamento', vt.parcelamento,
      'fonte', vt.fonte,
      'estilo_cartao', vt.estilo_cartao,
      'colunas_celular', vt.colunas_celular,
      'apresentacao_titulo', vt.apresentacao_titulo,
      'apresentacao_texto', vt.apresentacao_texto,
      'horario_atendimento', vt.horario_atendimento
    ),
    'produtos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'nome', coalesce(nullif(btrim(p.vitrine_titulo), ''), p.nome),
        'marca', p.marca,
        'descricao', coalesce(nullif(btrim(p.vitrine_descricao), ''), p.descricao),
        'categoria', c.nome,
        'preco', p.preco_varejo,
        'destaque', p.destaque,
        'tem_variacoes', p.tem_variacoes,
        'esgotado', case
          when p.tem_variacoes then not exists (
            select 1 from produto_variacoes v
            where v.produto_id = p.id and v.owner_id = p.owner_id
              and v.estoque > 0
          )
          else p.estoque_atual <= 0
        end,
        'ultimas', case
          when vt.ultimas_unidades and not p.tem_variacoes
            and p.estoque_atual between 1 and 5
          then p.estoque_atual
        end,
        'variacoes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', v.id,
            'nome', v.nome_combinacao,
            'preco', coalesce(v.preco_venda, p.preco_varejo),
            'esgotado', v.estoque <= 0,
            'ultimas', case
              when vt.ultimas_unidades
                and v.estoque between 1 and 5
              then v.estoque
            end
          ) order by v.created_at)
          from produto_variacoes v where v.produto_id = p.id and v.owner_id = p.owner_id
        ), '[]'::jsonb),
        'fotos', coalesce((
          select jsonb_agg(jsonb_build_object('path', f.path, 'variacao_id', f.variacao_id) order by (f.id = p.vitrine_capa_id) desc nulls last, f.ordem, f.created_at)
          from produto_fotos f
          where f.produto_id = p.id and f.owner_id = p.owner_id and f.na_vitrine and caminho_do_dono(f.path, p.owner_id)
        ), '[]'::jsonb)
      ) order by p.created_at desc)
      from produtos p
      left join categorias c on c.id = p.categoria_id
      where p.owner_id = vt.owner_id and p.na_vitrine and p.status = 'ativo'
    ), '[]'::jsonb)
  )
  from vitrines vt
  join auth.users u on u.id = vt.owner_id
  where vt.owner_id = p_owner;
$$;

revoke execute on function vitrine_dados(uuid) from public, anon, authenticated;
