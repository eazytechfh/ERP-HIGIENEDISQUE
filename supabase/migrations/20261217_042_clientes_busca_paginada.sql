-- Consulta de clientes por endereço ou contrato no banco, com paginação real.
create index if not exists idx_clientes_lista_nome
  on public.clientes (nome, id) where deleted_at is null;

create index if not exists idx_clientes_lista_status_nome
  on public.clientes (status, nome, id) where deleted_at is null;

create index if not exists idx_clientes_lista_criacao
  on public.clientes (created_at desc, id desc) where deleted_at is null;

create index if not exists idx_clientes_lista_atualizacao
  on public.clientes (updated_at desc, id desc) where deleted_at is null;

create extension if not exists pg_trgm;

create index if not exists idx_clientes_nome_trgm
  on public.clientes using gin (nome gin_trgm_ops) where deleted_at is null;

create index if not exists idx_clientes_fantasia_trgm
  on public.clientes using gin (nome_fantasia gin_trgm_ops) where deleted_at is null;

create index if not exists idx_clientes_cpf_trgm
  on public.clientes using gin (cpf gin_trgm_ops) where deleted_at is null;

create index if not exists idx_clientes_cnpj_trgm
  on public.clientes using gin (cnpj gin_trgm_ops) where deleted_at is null;

create index if not exists idx_cliente_locais_busca_trgm
  on public.cliente_locais using gin ((
    coalesce(endereco, '') || ' ' || coalesce(numero, '') || ' ' ||
    coalesce(bairro, '') || ' ' || coalesce(cidade, '') || ' ' ||
    coalesce(cep, '') || ' ' || coalesce(nome, '')
  ) gin_trgm_ops) where deleted_at is null;

create index if not exists idx_contratos_numero_trgm
  on public.contratos using gin (numero gin_trgm_ops) where deleted_at is null;

create or replace function public.search_clientes_por_vinculo(
  p_search text,
  p_field text,
  p_status text,
  p_sort text,
  p_page integer,
  p_page_size integer
)
returns table (cliente_id uuid, total_count bigint)
language sql stable security invoker
set search_path = public
as $$
  with matched as (
    select c.id, c.nome, c.created_at, c.updated_at
    from public.clientes c
    where c.deleted_at is null
      and (p_status = 'todos' or c.status = p_status)
      and (
        (p_field in ('todos', 'endereco') and exists (
          select 1 from public.cliente_locais l
          where l.cliente_id = c.id and l.deleted_at is null
            and (
              coalesce(l.endereco, '') || ' ' || coalesce(l.numero, '') || ' ' ||
              coalesce(l.bairro, '') || ' ' || coalesce(l.cidade, '') || ' ' ||
              coalesce(l.cep, '') || ' ' || coalesce(l.nome, '')
            ) ilike '%' || p_search || '%'
        ))
        or (p_field in ('todos', 'contrato') and exists (
          select 1 from public.contratos ct
          where ct.cliente_id = c.id and ct.deleted_at is null
            and ct.numero ilike '%' || p_search || '%'
        ))
      )
  )
  select m.id, count(*) over ()
  from matched m
  order by
    case when p_sort = 'created_desc' then m.created_at end desc,
    case when p_sort = 'created_asc' then m.created_at end asc,
    case when p_sort = 'updated_desc' then m.updated_at end desc,
    case when p_sort = 'updated_asc' then m.updated_at end asc,
    case when p_sort = 'nome_asc' then lower(btrim(m.nome)) end asc,
    m.id asc
  limit greatest(1, least(100, coalesce(p_page_size, 20)))
  offset greatest(0, (greatest(1, coalesce(p_page, 1)) - 1) * greatest(1, least(100, coalesce(p_page_size, 20))))
$$;

revoke all on function public.search_clientes_por_vinculo(text, text, text, text, integer, integer) from public;
grant execute on function public.search_clientes_por_vinculo(text, text, text, text, integer, integer) to authenticated;
