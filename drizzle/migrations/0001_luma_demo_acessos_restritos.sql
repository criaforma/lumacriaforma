revoke all privileges on public.demo_ajustes, public.demo_empresas,
  public.demo_sessoes, public.demo_mensagens from anon, authenticated;
grant select, insert, update on public.demo_ajustes to authenticated;
grant select, insert, update, delete on public.demo_empresas to authenticated;
grant select on public.demo_sessoes, public.demo_mensagens to authenticated;
