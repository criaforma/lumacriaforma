# Estrutura da demonstração da Luma pelo WhatsApp

## O que será criado, em palavras simples

Para a demonstração funcionar, o banco de dados do app precisa de quatro "gavetas" novas. Nada do que já existe é alterado ou apagado, e nenhum dado é gravado nesta etapa.

- **Seu celular autorizado** — guarda o número que pode entrar na demonstração. Você o informa pela tela.
- **Empresas de demonstração** — nome, nicho, problema a resolver, oferta, cliente ideal, preços, diferenciais, objeções, tom de voz e horários de cada empresa.
- **Demonstrações** — qual empresa está em demonstração agora (uma por vez), com uma cópia das informações dela, e se a Luma está explicando a solução ou simulando o atendimento.
- **Mensagens da demonstração** — o que você escreveu e o que a Luma respondeu, separadas das conversas dos clientes reais.

## Quem pode ver e mexer

- Só **administradores** veem e editam as empresas e o celular autorizado, e só eles iniciam ou encerram uma demonstração.
- Demonstrações e mensagens são apenas para leitura na tela; quem grava é o próprio atendimento automático.
- Atendentes e pessoas sem login não têm acesso a nada disso.

## O que isso garante

- Só mensagens do celular autorizado, com uma demonstração aberta, entram na demonstração. Todo o resto segue o atendimento normal.
- As mensagens da demonstração não criam contato, não entram no funil nem nos números do Dashboard.
- Trocar de empresa ou encerrar cancela qualquer resposta que ainda não saiu.
- A mesma mensagem recebida duas vezes não gera duas respostas.

## SQL exato

```sql
-- Demonstração da Luma pelo WhatsApp (docs/spec-demonstracao-whatsapp.md).
-- Só acrescenta: nenhuma tabela, coluna ou função existente muda. Nenhum dado é gravado aqui.

create table public.demo_ajustes (
  id boolean primary key default true check (id),
  telefone text check (telefone is null or telefone ~ '^[0-9]{10,15}$'),
  atualizado_em timestamptz not null default now()
);
grant select, insert, update on public.demo_ajustes to authenticated;
grant all on public.demo_ajustes to service_role;
alter table public.demo_ajustes enable row level security;
create policy demo_ajustes_admin on public.demo_ajustes for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create trigger demo_ajustes_tocar before update on public.demo_ajustes
  for each row execute function public.tg_tocar_atualizado_em();

create table public.demo_empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  nicho text not null default '' check (char_length(nicho) <= 4000),
  problema text not null default '' check (char_length(problema) <= 4000),
  empresa_oferta text not null default '' check (char_length(empresa_oferta) <= 4000),
  cliente_ideal text not null default '' check (char_length(cliente_ideal) <= 4000),
  preco text not null default '' check (char_length(preco) <= 4000),
  diferenciais text not null default '' check (char_length(diferenciais) <= 4000),
  objecoes text not null default '' check (char_length(objecoes) <= 4000),
  tom_voz text not null default '' check (char_length(tom_voz) <= 4000),
  horario text not null default '' check (char_length(horario) <= 4000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
grant select, insert, update, delete on public.demo_empresas to authenticated;
grant all on public.demo_empresas to service_role;
alter table public.demo_empresas enable row level security;
create policy demo_empresas_admin on public.demo_empresas for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create trigger demo_empresas_tocar before update on public.demo_empresas
  for each row execute function public.tg_tocar_atualizado_em();

create table public.demo_sessoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.demo_empresas (id) on delete set null,
  empresa_nome text not null,
  contexto jsonb not null,
  conexao_id uuid not null references public.conexoes (id) on delete cascade,
  telefone text not null check (telefone ~ '^[0-9]{10,15}$'),
  destino jsonb not null default '[]'::jsonb,
  modo text not null default 'explicar' check (modo in ('explicar', 'simular')),
  ativa boolean not null default true,
  pego_em timestamptz,
  iniciada_por uuid,
  iniciada_em timestamptz not null default now(),
  encerrada_em timestamptz
);
create unique index demo_sessoes_uma_ativa on public.demo_sessoes (ativa) where ativa;
grant select on public.demo_sessoes to authenticated;
grant all on public.demo_sessoes to service_role;
alter table public.demo_sessoes enable row level security;
create policy demo_sessoes_admin_le on public.demo_sessoes for select to authenticated
  using ((select public.eh_admin()));

create table public.demo_mensagens (
  id uuid primary key default gen_random_uuid(),
  sessao_id uuid not null references public.demo_sessoes (id) on delete cascade,
  conexao_id uuid not null,
  direcao text not null check (direcao in ('entrada', 'saida')),
  tipo text not null default 'texto',
  texto text,
  id_externo text,
  id_gateway text,
  status text not null check (status in ('pendente', 'respondida', 'ignorada', 'na_fila',
    'enviando', 'enviada', 'entregue', 'lida', 'falhou', 'cancelada')),
  erro text,
  tentativas integer not null default 0,
  ordem integer not null default 0,
  pego_em timestamptz,
  enviar_apos timestamptz,
  momento timestamptz not null default now(),
  status_em timestamptz,
  enviada_em timestamptz,
  entregue_em timestamptz,
  lida_em timestamptz,
  falhou_em timestamptz,
  criado_em timestamptz not null default now()
);
create unique index demo_mensagens_id_externo on public.demo_mensagens (conexao_id, id_externo)
  where id_externo is not null;
create index demo_mensagens_id_gateway on public.demo_mensagens (conexao_id, id_gateway)
  where id_gateway is not null;
create index demo_mensagens_sessao on public.demo_mensagens (sessao_id, criado_em, ordem);
grant select on public.demo_mensagens to authenticated;
grant all on public.demo_mensagens to service_role;
alter table public.demo_mensagens enable row level security;
create policy demo_mensagens_admin_le on public.demo_mensagens for select to authenticated
  using ((select public.eh_admin()));

-- Fecha a sessão aberta: nada pendente dela é respondido nem enviado depois.
create function public.demo_fechar_ativa() returns integer
language plpgsql security definer set search_path to '' as $$
declare
  v_ids uuid[];
begin
  with fechadas as (
    update public.demo_sessoes s
       set ativa = false, encerrada_em = now(), pego_em = null
     where s.ativa
    returning s.id
  )
  select coalesce(array_agg(f.id), '{}') into v_ids from fechadas f;
  update public.demo_mensagens m
     set status = case when m.direcao = 'entrada' then 'ignorada' else 'cancelada' end,
         status_em = now()
   where m.sessao_id = any (v_ids) and m.status in ('pendente', 'na_fila');
  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

-- Tela (só admin): inicia a demonstração da empresa escolhida. A sessão anterior é fechada.
create function public.demo_iniciar(p_empresa uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_tel text;
  v_con uuid;
  v_e   public.demo_empresas;
  v_id  uuid;
begin
  if not public.eh_admin() then
    raise exception using message = 'sem_acesso', errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('demo_sessao'));
  select a.telefone into v_tel from public.demo_ajustes a where a.id;
  if v_tel is null then
    raise exception using message = 'sem_telefone', errcode = 'P0001';
  end if;
  select c.id into v_con from public.conexoes c where c.ativa order by c.atualizado_em desc limit 1;
  if v_con is null then
    raise exception using message = 'sem_conexao_ativa', errcode = 'P0001';
  end if;
  select * into v_e from public.demo_empresas e where e.id = p_empresa;
  if not found then
    raise exception using message = 'empresa_nao_encontrada', errcode = 'P0001';
  end if;
  perform public.demo_fechar_ativa();
  insert into public.demo_sessoes (empresa_id, empresa_nome, contexto, conexao_id, telefone, iniciada_por)
  values (v_e.id, btrim(v_e.nome),
          jsonb_build_object('nicho', v_e.nicho, 'problema', v_e.problema,
            'empresa_oferta', v_e.empresa_oferta, 'cliente_ideal', v_e.cliente_ideal,
            'preco', v_e.preco, 'diferenciais', v_e.diferenciais, 'objecoes', v_e.objecoes,
            'tom_voz', v_e.tom_voz, 'horario', v_e.horario),
          v_con, v_tel, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Tela (só admin): encerra a demonstração aberta. true = havia uma aberta.
create function public.demo_encerrar() returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if not public.eh_admin() then
    raise exception using message = 'sem_acesso', errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('demo_sessao'));
  return public.demo_fechar_ativa() > 0;
end;
$$;

-- Webhook: a mensagem recebida é da demonstração? 'registrada' e 'duplicada' = sim (não vira
-- lead); 'fora' = segue o atendimento normal. A reentrega repete a decisão já gravada.
create function public.demo_registrar_entrada(p_conexao uuid, p_telefone text, p_ids jsonb, p_msg jsonb)
returns text
language plpgsql security definer set search_path to '' as $$
declare
  v_id_ext text := nullif(btrim(coalesce(p_msg ->> 'id_externo', '')), '');
  v_sessao uuid;
begin
  if v_id_ext is null then
    raise exception using message = 'mensagem_invalida', errcode = 'P0001';
  end if;
  if exists (select 1 from public.demo_mensagens d
              where d.conexao_id = p_conexao and d.id_externo = v_id_ext) then
    return 'duplicada';
  end if;
  if exists (select 1 from public.mensagens m
              where m.conexao_id = p_conexao and m.id_externo = v_id_ext) then
    return 'fora';
  end if;
  select s.id into v_sessao
    from public.demo_sessoes s
   where s.ativa and s.conexao_id = p_conexao and s.telefone = p_telefone
     for update;
  if v_sessao is null then
    return 'fora';
  end if;
  insert into public.demo_mensagens (sessao_id, conexao_id, direcao, tipo, texto, id_externo, status, momento)
  values (v_sessao, p_conexao, 'entrada',
          coalesce(nullif(p_msg ->> 'tipo', ''), 'outro'),
          left(p_msg ->> 'texto', 4000), v_id_ext, 'pendente',
          coalesce((p_msg ->> 'momento')::timestamptz, now()))
  on conflict (conexao_id, id_externo) where id_externo is not null do nothing;
  if jsonb_typeof(p_ids) = 'array' and jsonb_array_length(p_ids) > 0 then
    update public.demo_sessoes s set destino = p_ids where s.id = v_sessao;
  end if;
  return 'registrada';
end;
$$;

-- Webhook: o eco de uma mensagem enviada é da demonstração? true = sim (não vira conversa).
create function public.demo_registrar_saida(p_conexao uuid, p_telefone text, p_ids jsonb, p_msg jsonb)
returns boolean
language plpgsql security definer set search_path to '' as $$
declare
  v_id_ext text := nullif(btrim(coalesce(p_msg ->> 'id_externo', '')), '');
  v_gw     text := nullif(btrim(coalesce(p_msg ->> 'id_gateway', '')), '');
begin
  if v_id_ext is not null and exists (select 1 from public.demo_mensagens d
       where d.conexao_id = p_conexao and d.id_externo = v_id_ext) then
    return true;
  end if;
  if v_gw is not null then
    update public.demo_mensagens d
       set id_externo = coalesce(d.id_externo, v_id_ext)
     where d.conexao_id = p_conexao and d.direcao = 'saida' and d.id_gateway = v_gw;
    if found then
      return true;
    end if;
  end if;
  if v_id_ext is not null and exists (select 1 from public.mensagens m
       where m.conexao_id = p_conexao and m.id_externo = v_id_ext) then
    return false;
  end if;
  return exists (
    select 1 from public.demo_sessoes s
     where s.ativa and s.conexao_id = p_conexao
       and (s.telefone = p_telefone
            or exists (select 1 from jsonb_array_elements(
                         case when jsonb_typeof(p_ids) = 'array' then p_ids else '[]'::jsonb end) e
                        where s.destino @> jsonb_build_array(e))));
end;
$$;

-- Webhook: confirmação de entrega de uma mensagem da demonstração. Devolve quantas casaram.
-- Um aviso mais antigo nunca desfaz um mais novo; a hora de cada aviso é guardada.
create function public.demo_atualizar_status(p_conexao uuid, p_id text, p_status text, p_momento timestamptz)
returns integer
language plpgsql security definer set search_path to '' as $$
declare
  v_casaram integer;
  v_ordem constant text[] := array['na_fila', 'enviando', 'enviada', 'entregue', 'lida'];
  v_quando timestamptz := coalesce(p_momento, now());
begin
  if nullif(btrim(coalesce(p_id, '')), '') is null
     or p_status not in ('enviada', 'entregue', 'lida', 'falhou') then
    return 0;
  end if;
  with alvo as (
    select d.id, d.status, d.erro
      from public.demo_mensagens d
     where d.conexao_id = p_conexao and d.direcao = 'saida'
       and (d.id_externo = p_id or d.id_gateway = p_id)
       for update
  ), muda as (
    update public.demo_mensagens d
       set enviada_em  = case when p_status = 'enviada'  then coalesce(d.enviada_em, v_quando)  else d.enviada_em end,
           entregue_em = case when p_status = 'entregue' then coalesce(d.entregue_em, v_quando) else d.entregue_em end,
           lida_em     = case when p_status = 'lida'     then coalesce(d.lida_em, v_quando)     else d.lida_em end,
           falhou_em   = case when p_status = 'falhou'   then coalesce(d.falhou_em, v_quando)   else d.falhou_em end,
           status = case
             when p_status = 'falhou' and a.status in ('enviando', 'enviada') then 'falhou'
             when p_status <> 'falhou' and a.status = 'falhou' and a.erro = 'envio_incerto' then p_status
             when p_status <> 'falhou' and array_position(v_ordem, a.status) is not null
                  and array_position(v_ordem, p_status) > array_position(v_ordem, a.status) then p_status
             else d.status end,
           erro = case
             when p_status = 'falhou' and a.status in ('enviando', 'enviada') then 'falha_no_gateway'
             when p_status <> 'falhou' and a.status = 'falhou' and a.erro = 'envio_incerto' then null
             else d.erro end,
           status_em = v_quando
      from alvo a
     where d.id = a.id
    returning d.id
  )
  select count(*) into v_casaram from alvo;
  return v_casaram;
end;
$$;

-- Motor: pega a demonstração com mensagem esperando resposta (a mais nova há 3 s ou mais).
create function public.demo_pegar_trabalho() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_s public.demo_sessoes;
begin
  select s.* into v_s
    from public.demo_sessoes s
   where s.ativa
     and (s.pego_em is null or s.pego_em < now() - interval '90 seconds')
     and exists (select 1 from public.demo_mensagens m
                  where m.sessao_id = s.id and m.status = 'pendente')
     and not exists (select 1 from public.demo_mensagens m
                      where m.sessao_id = s.id and m.status = 'pendente'
                        and m.criado_em > now() - interval '3 seconds')
   for update skip locked;
  if not found then
    return null;
  end if;
  update public.demo_sessoes s set pego_em = now() where s.id = v_s.id;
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
                 and m.status in ('pendente', 'respondida', 'na_fila', 'enviando', 'enviada', 'entregue', 'lida')
               order by m.criado_em desc, m.ordem desc, m.id desc
               limit 60) u), '[]'::jsonb));
end;
$$;

-- Motor: grava a resposta. Sessão encerrada ou entrada já respondida = nada é gravado (0).
create function public.demo_concluir_resposta(p_sessao uuid, p_entradas uuid[], p_modo text, p_respostas jsonb)
returns integer
language plpgsql security definer set search_path to '' as $$
declare
  v_s public.demo_sessoes;
  v_n integer;
begin
  select s.* into v_s from public.demo_sessoes s where s.id = p_sessao for update;
  if not found then
    raise exception using message = 'sessao_nao_encontrada', errcode = 'P0001';
  end if;
  if not v_s.ativa then
    return 0;
  end if;
  update public.demo_mensagens m
     set status = 'respondida', status_em = now()
   where m.sessao_id = p_sessao and m.id = any (p_entradas) and m.status = 'pendente';
  get diagnostics v_n = row_count;
  update public.demo_sessoes s
     set pego_em = null,
         modo = case when v_n > 0 and p_modo in ('explicar', 'simular') then p_modo else s.modo end
   where s.id = p_sessao;
  if v_n = 0 then
    return 0;
  end if;
  insert into public.demo_mensagens (sessao_id, conexao_id, direcao, tipo, texto, status, ordem)
  select p_sessao, v_s.conexao_id, 'saida', 'texto', left(btrim(r.texto), 4000), 'na_fila', r.n::integer
    from jsonb_array_elements_text(
           case when jsonb_typeof(p_respostas) = 'array' then p_respostas else '[]'::jsonb end
         ) with ordinality as r (texto, n)
   where btrim(r.texto) <> '';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Motor: a resposta não saiu. Passageiro: tenta de novo em 30 s, até 3 vezes; depois, falhou.
create function public.demo_falhar_resposta(p_sessao uuid, p_entradas uuid[], p_erro text, p_definitivo boolean)
returns void
language plpgsql security definer set search_path to '' as $$
begin
  update public.demo_mensagens m
     set tentativas = m.tentativas + 1,
         erro = left(p_erro, 100),
         status = case when coalesce(p_definitivo, false) or m.tentativas + 1 >= 3
                       then 'falhou' else m.status end,
         status_em = now()
   where m.sessao_id = p_sessao and m.id = any (p_entradas) and m.status = 'pendente';
  update public.demo_sessoes s
     set pego_em = now() - interval '60 seconds'
   where s.id = p_sessao;
end;
$$;

-- Motor: pega a próxima mensagem a enviar, uma por vez e na ordem. O envio sem confirmação há
-- mais de 2 min fica marcado como incerto e nunca é reenviado.
create function public.demo_pegar_envio() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_m public.demo_mensagens;
  v_s public.demo_sessoes;
begin
  update public.demo_mensagens m
     set status = 'falhou', erro = 'envio_incerto', status_em = now()
   where m.direcao = 'saida' and m.status = 'enviando'
     and m.pego_em < now() - interval '2 minutes';
  select s.* into v_s from public.demo_sessoes s where s.ativa for update skip locked;
  if not found then
    return null;
  end if;
  if exists (select 1 from public.demo_mensagens m
              where m.sessao_id = v_s.id and m.direcao = 'saida' and m.status = 'enviando') then
    return null;
  end if;
  select m.* into v_m
    from public.demo_mensagens m
   where m.sessao_id = v_s.id and m.direcao = 'saida' and m.status = 'na_fila'
   order by m.criado_em, m.ordem, m.id
   limit 1
     for update;
  if not found or (v_m.enviar_apos is not null and v_m.enviar_apos > now()) then
    return null;
  end if;
  update public.demo_mensagens m
     set status = 'enviando', tentativas = m.tentativas + 1, pego_em = now(), status_em = now()
   where m.id = v_m.id;
  return jsonb_build_object('id', v_m.id, 'texto', v_m.texto, 'conexao', v_m.conexao_id,
    'destino', v_s.destino, 'telefone', v_s.telefone, 'tentativas', v_m.tentativas + 1,
    'erro', v_m.erro);
end;
$$;

create function public.demo_concluir_envio(p_msg uuid, p_id_externo text, p_id_gateway text)
returns void
language plpgsql security definer set search_path to '' as $$
begin
  update public.demo_mensagens m
     set status = case when m.status in ('na_fila', 'enviando') then 'enviada' else m.status end,
         id_externo = coalesce(m.id_externo, nullif(btrim(coalesce(p_id_externo, '')), '')),
         id_gateway = coalesce(m.id_gateway, nullif(btrim(coalesce(p_id_gateway, '')), '')),
         enviada_em = coalesce(m.enviada_em, now()),
         erro = case when m.status in ('na_fila', 'enviando') then null else m.erro end,
         status_em = now()
   where m.id = p_msg;
  if not found then
    raise exception using message = 'mensagem_nao_encontrada', errcode = 'P0001';
  end if;
end;
$$;

create function public.demo_falhar_envio(p_msg uuid, p_erro text, p_definitivo boolean)
returns void
language plpgsql security definer set search_path to '' as $$
begin
  update public.demo_mensagens m
     set status = case when coalesce(p_definitivo, false) or m.tentativas >= 3
                       then 'falhou' else 'na_fila' end,
         erro = left(p_erro, 100),
         enviar_apos = now() + interval '15 seconds',
         status_em = now()
   where m.id = p_msg and m.status in ('na_fila', 'enviando');
end;
$$;

-- Motor: ainda há algo da demonstração para responder ou enviar?
create function public.demo_tem_pendencia() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.demo_mensagens m
      join public.demo_sessoes s on s.id = m.sessao_id
     where s.ativa and m.status in ('pendente', 'na_fila'));
$$;

revoke execute on function public.demo_fechar_ativa() from public, anon, authenticated;
revoke execute on function public.demo_registrar_entrada(uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.demo_registrar_saida(uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.demo_atualizar_status(uuid, text, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.demo_pegar_trabalho() from public, anon, authenticated;
revoke execute on function public.demo_concluir_resposta(uuid, uuid[], text, jsonb) from public, anon, authenticated;
revoke execute on function public.demo_falhar_resposta(uuid, uuid[], text, boolean) from public, anon, authenticated;
revoke execute on function public.demo_pegar_envio() from public, anon, authenticated;
revoke execute on function public.demo_concluir_envio(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.demo_falhar_envio(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.demo_tem_pendencia() from public, anon, authenticated;
grant execute on function public.demo_fechar_ativa() to service_role;
grant execute on function public.demo_registrar_entrada(uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.demo_registrar_saida(uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.demo_atualizar_status(uuid, text, text, timestamptz) to service_role;
grant execute on function public.demo_pegar_trabalho() to service_role;
grant execute on function public.demo_concluir_resposta(uuid, uuid[], text, jsonb) to service_role;
grant execute on function public.demo_falhar_resposta(uuid, uuid[], text, boolean) to service_role;
grant execute on function public.demo_pegar_envio() to service_role;
grant execute on function public.demo_concluir_envio(uuid, text, text) to service_role;
grant execute on function public.demo_falhar_envio(uuid, text, boolean) to service_role;
grant execute on function public.demo_tem_pendencia() to service_role;

revoke execute on function public.demo_iniciar(uuid) from public, anon;
revoke execute on function public.demo_encerrar() from public, anon;
grant execute on function public.demo_iniciar(uuid) to authenticated, service_role;
grant execute on function public.demo_encerrar() to authenticated, service_role;
```
