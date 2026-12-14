create or replace function public.validate_servico_os_template()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Must match the version embedded by composeSavedOSDocumentHtml.
  template_version constant text := '2026-12-14.1';
  template_marker constant text := '<!-- HD_OS_TEMPLATE_VERSION:' || template_version || ' -->';
  actor_id uuid;
  actor_claims jsonb;
begin
  if nullif(btrim(new.os_documento_html), '') is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.os_documento_html is not distinct from old.os_documento_html then
      return new;
    end if;
  end if;

  if not starts_with(new.os_documento_html, template_marker) then
    raise sqlstate 'PT409' using
      message = 'O modelo da O.S. foi atualizado. Recarregue a pagina e gere a previa novamente.',
      detail = 'OS_TEMPLATE_OUTDATED';
  end if;

  actor_id := auth.uid();
  if actor_id is not null then
    actor_claims := auth.jwt();
    insert into public.audit_logs (
      actor_user_id, actor_nome, actor_email, action, entity, entity_id, entity_label, description, metadata
    ) values (
      actor_id,
      coalesce(actor_claims -> 'user_metadata' ->> 'nome', actor_claims ->> 'email'),
      actor_claims ->> 'email',
      'os_template_accepted',
      'servico',
      new.id::text,
      new.os_number,
      'Versão do modelo da O.S. validada na emissão.',
      jsonb_build_object('osTemplateVersion', template_version)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_servicos_validate_os_template on public.servicos;
-- On an upsert, validate the resulting insert or update, after numbering.
create trigger trg_servicos_validate_os_template
after insert or update of os_documento_html on public.servicos
for each row execute function public.validate_servico_os_template();
