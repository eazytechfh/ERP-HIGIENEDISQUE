-- Permite refazer uma OS cancelada: o indice unico de fingerprint passa a
-- ignorar OS canceladas, evitando conflito com o agendamento identico.
drop index if exists public.ux_servicos_fingerprint;

create unique index if not exists ux_servicos_fingerprint
  on public.servicos (os_fingerprint)
  where os_fingerprint is not null
    and deleted_at is null
    and status <> 'cancelado';
