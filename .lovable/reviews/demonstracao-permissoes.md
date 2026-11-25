# Ajuste de permissões da demonstração

As quatro áreas foram criadas conforme a proposta aprovada. As regras de acesso já impedem visitantes e atendentes de ler ou gravar dados.

Na conferência, o ambiente havia acrescentado permissões automáticas além das solicitadas. O ajuste abaixo remove essas permissões extras **somente das quatro áreas novas**, mantendo administradores e atendimento automático com os acessos previstos. Nenhum dado ou área existente será alterado.

```sql
revoke all privileges on public.demo_ajustes, public.demo_empresas,
  public.demo_sessoes, public.demo_mensagens from anon, authenticated;
grant select, insert, update on public.demo_ajustes to authenticated;
grant select, insert, update, delete on public.demo_empresas to authenticated;
grant select on public.demo_sessoes, public.demo_mensagens to authenticated;
```

As regras administrativas existentes continuam obrigatórias; estas permissões não dão acesso a atendentes.