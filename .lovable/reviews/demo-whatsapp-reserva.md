# Reserva segura da demonstração no WhatsApp

A fila existente permite repetir a geração após uma interrupção. Esta alteração modifica somente a função que reserva o trabalho da demonstração:

- Marca as perguntas reservadas antes de chamar a IA.
- Não seleciona novamente perguntas cuja geração já começou.
- Depois de 90 segundos sem conclusão, marca a geração como incerta, sem reenviar.
- Não altera empresas, telefone, mensagens reais, permissões ou chaves.

## SQL exato

```sql
create or replace function public.demo_pegar_trabalho() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_s public.demo_sessoes;
begin
  -- Reserva vencida pode ter sido cobrada: falha segura, nunca nova inferência.
  update public.demo_mensagens m
     set status = 'falhou', erro = 'geracao_incerta', status_em = now()
    from public.demo_sessoes s
   where m.sessao_id = s.id and m.status = 'pendente'
     and m.erro = 'geracao_em_andamento'
     and s.pego_em < now() - interval '90 seconds';
  select s.* into v_s
    from public.demo_sessoes s
   where s.ativa
     and (s.pego_em is null or s.pego_em < now() - interval '90 seconds')
     and exists (select 1 from public.demo_mensagens m
                  where m.sessao_id = s.id and m.status = 'pendente'
                    and m.erro is distinct from 'geracao_em_andamento')
     and not exists (select 1 from public.demo_mensagens m
                      where m.sessao_id = s.id and m.status = 'pendente'
                        and m.erro is distinct from 'geracao_em_andamento'
                        and m.criado_em > now() - interval '3 seconds')
   for update skip locked;
  if not found then
    return null;
  end if;
  update public.demo_sessoes s set pego_em = now() where s.id = v_s.id;
  update public.demo_mensagens m
     set erro = 'geracao_em_andamento', tentativas = m.tentativas + 1
   where m.id in (
     select u.id from public.demo_mensagens u
      where u.sessao_id = v_s.id and u.status = 'pendente'
        and u.erro is distinct from 'geracao_em_andamento'
      order by u.criado_em desc, u.ordem desc, u.id desc limit 60);

  return jsonb_build_object(
    'sessao', v_s.id, 'empresa', v_s.empresa_nome, 'contexto', v_s.contexto, 'modo', v_s.modo,
    'conexao', v_s.conexao_id, 'destino', v_s.destino,
    'mensagens', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'direcao', u.direcao, 'tipo', u.tipo,
               'texto', u.texto, 'status', u.status, 'id_externo', u.id_externo,
               'tentativas', u.tentativas)
             order by u.criado_em, u.ordem, u.id)
        from (select m.* from public.demo_mensagens m
               where m.sessao_id = v_s.id
                 and (m.status <> 'pendente' or m.erro = 'geracao_em_andamento')
                 and m.status in ('pendente', 'respondida', 'na_fila', 'enviando', 'enviada', 'entregue', 'lida')
               order by m.criado_em desc, m.ordem desc, m.id desc
               limit 60) u), '[]'::jsonb));
end;
$$;

```
