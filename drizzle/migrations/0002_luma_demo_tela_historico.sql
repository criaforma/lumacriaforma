create table public.demo_tela_sessoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.demo_empresas(id) on delete set null,
  empresa_nome text not null,
  contexto jsonb not null,
  criada_por uuid not null,
  criada_em timestamptz not null default now()
);
grant select, insert, delete on public.demo_tela_sessoes to authenticated;
grant all on public.demo_tela_sessoes to service_role;
alter table public.demo_tela_sessoes enable row level security;
create policy demo_tela_sessoes_admin on public.demo_tela_sessoes
  for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));

create table public.demo_tela_turnos (
  id uuid primary key,
  sessao_id uuid not null references public.demo_tela_sessoes(id) on delete cascade,
  modo text not null check (modo in ('simular', 'explicar')),
  pergunta text not null check (char_length(btrim(pergunta)) between 1 and 4000),
  resposta text,
  status text not null default 'processando'
    check (status in ('processando', 'respondida', 'falhou')),
  erro text,
  criada_em timestamptz not null default now(),
  respondida_em timestamptz,
  check (status <> 'respondida' or nullif(btrim(resposta), '') is not null)
);
grant select, insert, update, delete on public.demo_tela_turnos to authenticated;
grant all on public.demo_tela_turnos to service_role;
alter table public.demo_tela_turnos enable row level security;
create policy demo_tela_turnos_admin on public.demo_tela_turnos
  for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create index demo_tela_turnos_historico
  on public.demo_tela_turnos(sessao_id, criada_em, id);
create unique index demo_tela_turnos_uma_geracao
  on public.demo_tela_turnos(sessao_id) where status = 'processando';