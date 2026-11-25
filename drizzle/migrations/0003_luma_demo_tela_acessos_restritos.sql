revoke all on public.demo_tela_sessoes from anon, authenticated;
grant select, insert, delete on public.demo_tela_sessoes to authenticated;
grant all on public.demo_tela_sessoes to service_role;
revoke all on public.demo_tela_turnos from anon, authenticated;
grant select, insert, update, delete on public.demo_tela_turnos to authenticated;
grant all on public.demo_tela_turnos to service_role;