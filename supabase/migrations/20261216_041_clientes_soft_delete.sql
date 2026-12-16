-- A politica SELECT oculta clientes com deleted_at preenchido. Uma UPDATE
-- direta que preenche esse campo pode ser rejeitada pela verificacao de RLS.
-- A funcao valida a permissao e executa a exclusao logica sem expor
-- os clientes removidos nas consultas comuns.
create or replace function public.soft_delete_cliente(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('clientes.delete') then
    raise exception 'Voce nao possui permissao para excluir clientes.' using errcode = '42501';
  end if;

  update public.clientes
     set deleted_at = now()
   where id = p_cliente_id
     and deleted_at is null;

  if not found then
    raise exception 'Cliente nao encontrado ou ja excluido.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.soft_delete_cliente(uuid) from public, anon;
grant execute on function public.soft_delete_cliente(uuid) to authenticated;
