// @vitest-environment node
// Banco isolado: o remix não trouxe as migrations anteriores. As dependências abaixo
// imitam apenas os contratos já conferidos no banco, nunca dados de produção.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const sql = readFileSync('drizzle/migrations/0000_luma_demonstracao_whatsapp.sql', 'utf8');
const ADMIN = '10000000-0000-0000-0000-000000000001';
const ATENDENTE = '10000000-0000-0000-0000-000000000002';
const CONEXAO = '20000000-0000-0000-0000-000000000001';
const EMPRESA = '30000000-0000-0000-0000-000000000001';
const TELEFONE = '5511999990000';
let db: PGlite;

async function comoUsuario(id: string, comando: string) {
  await db.query("select set_config('test.uid', $1, false)", [id]);
  await db.exec('set role authenticated');
  try {
    return await db.query<Record<string, unknown>>(comando);
  } finally {
    await db.exec('reset role');
  }
}

async function iniciar() {
  const resultado = await comoUsuario(ADMIN, `select public.demo_iniciar('${EMPRESA}') as id`);
  const id = resultado.rows[0]?.['id'];
  if (typeof id !== 'string') throw new Error('Sessão não foi criada');
  return id;
}

async function entrada(id = 'entrada-1', telefone = TELEFONE) {
  return db.query<{ resultado: string }>(
    `select public.demo_registrar_entrada($1, $2, '[]', $3::jsonb) as resultado`,
    [CONEXAO, telefone, JSON.stringify({ id_externo: id, tipo: 'texto', texto: 'Olá' })],
  );
}

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    grant usage on schema public, auth to anon, authenticated, service_role;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.membros (user_id uuid, ativo boolean, papel text);
    create function public.eh_admin() returns boolean language sql stable security definer
      set search_path to '' as $$ select exists (select 1 from public.membros m
        where m.user_id = auth.uid() and m.ativo and m.papel = 'admin') $$;
    create function public.tg_tocar_atualizado_em() returns trigger language plpgsql as
      $$ begin new.atualizado_em = now(); return new; end $$;
    create table public.conexoes (id uuid primary key, ativa boolean, atualizado_em timestamptz);
    create table public.mensagens (conexao_id uuid, id_externo text);
    -- O ambiente real acrescenta GRANTs por padrão. RLS tem que negar acesso mesmo assim.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  await db.exec(sql);
  await db.query('insert into public.membros values ($1, true, $2), ($3, true, $4)',
    [ADMIN, 'admin', ATENDENTE, 'atendente']);
  await db.query('insert into public.conexoes values ($1, true, now())', [CONEXAO]);
  await db.query('insert into public.demo_ajustes (telefone) values ($1)', [TELEFONE]);
  await db.query("insert into public.demo_empresas (id, nome, preco) values ($1, 'Empresa teste', 'R$ 100')", [EMPRESA]);
}, 30_000);

afterEach(async () => { await db.close(); });

describe('Demonstração: estrutura e isolamento', () => {
  it('somente administradores leem e editam as empresas', async () => {
    expect((await comoUsuario(ADMIN, 'select * from public.demo_empresas')).rows).toHaveLength(1);
    expect((await comoUsuario(ATENDENTE, 'select * from public.demo_empresas')).rows).toHaveLength(0);
    await expect(comoUsuario(ATENDENTE, "insert into public.demo_empresas (nome) values ('Proibida')"))
      .rejects.toThrow(/row-level security/);
    await db.exec('set role anon');
    try {
      expect((await db.query('select * from public.demo_empresas')).rows).toHaveLength(0);
      await expect(db.query("insert into public.demo_empresas (nome) values ('Proibida')"))
        .rejects.toThrow(/row-level security/);
    } finally { await db.exec('reset role'); }
  });

  it('atendentes não iniciam nem encerram demonstrações ou executam tarefas do motor', async () => {
    await expect(comoUsuario(ATENDENTE, `select public.demo_iniciar('${EMPRESA}')`)).rejects.toThrow('sem_acesso');
    await expect(comoUsuario(ATENDENTE, 'select public.demo_encerrar()')).rejects.toThrow('sem_acesso');
    await expect(comoUsuario(ADMIN, 'select public.demo_pegar_trabalho()')).rejects.toThrow(/permission denied/);
  });

  it('uma sessão por vez, com cópia imutável das informações da empresa', async () => {
    const primeira = await iniciar();
    await db.query("update public.demo_empresas set preco = 'R$ 200' where id = $1", [EMPRESA]);
    const segunda = await iniciar();
    expect(primeira).not.toBe(segunda);
    expect((await db.query('select id from public.demo_sessoes where ativa')).rows).toHaveLength(1);
    const anterior = await db.query<{ preco: string; ativa: boolean }>(
      "select contexto ->> 'preco' as preco, ativa from public.demo_sessoes where id = $1", [primeira]);
    expect(anterior.rows[0]).toEqual({ preco: 'R$ 100', ativa: false });
  });

  it('outro número fica fora; mensagem repetida não duplica nem cria cliente real', async () => {
    await iniciar();
    expect((await entrada('outro', '5511999990001')).rows[0]?.resultado).toBe('fora');
    expect((await entrada()).rows[0]?.resultado).toBe('registrada');
    expect((await entrada()).rows[0]?.resultado).toBe('duplicada');
    expect((await db.query('select id from public.demo_mensagens')).rows).toHaveLength(1);
    expect((await db.query('select * from public.mensagens')).rows).toHaveLength(0);
  });

  it('encerrar cancela mais de 1.000 mensagens pendentes, inclusive na virada de dia', async () => {
    const sessao = await iniciar();
    await db.query(`insert into public.demo_mensagens (sessao_id, conexao_id, direcao, status, momento)
      select $1, $2, 'saida', 'na_fila', '2026-11-26 00:00:00-03'::timestamptz
      from generate_series(1, 1001)`, [sessao, CONEXAO]);
    await comoUsuario(ADMIN, 'select public.demo_encerrar()');
    const contagem = await db.query<{ n: number }>("select count(*)::integer as n from public.demo_mensagens where status = 'cancelada'");
    expect(contagem.rows[0]?.n).toBe(1001);
    expect((await entrada('apos-fim')).rows[0]?.resultado).toBe('fora');
    const resposta = await db.query<{ n: number }>("select public.demo_concluir_resposta($1, '{}', 'explicar', '[\"Resposta tardia\"]') as n", [sessao]);
    expect(resposta.rows[0]?.n).toBe(0);
  });

  it('status antigo não desfaz leitura e preserva horários do provedor', async () => {
    const sessao = await iniciar();
    await db.query(`insert into public.demo_mensagens (sessao_id, conexao_id, direcao, status, id_externo)
      values ($1, $2, 'saida', 'enviada', 'saida-1')`, [sessao, CONEXAO]);
    await db.query("select public.demo_atualizar_status($1, 'saida-1', 'lida', '2026-11-26 00:01:00-03')", [CONEXAO]);
    await db.query("select public.demo_atualizar_status($1, 'saida-1', 'entregue', '2026-11-25 23:59:00-03')", [CONEXAO]);
    const resultado = await db.query<{ status: string; leitura: string; entrega: string }>(
      "select status, lida_em::text as leitura, entregue_em::text as entrega from public.demo_mensagens");
    expect(resultado.rows[0]?.status).toBe('lida');
    expect(resultado.rows[0]?.leitura).toBe('2026-11-26 03:01:00+00');
    expect(resultado.rows[0]?.entrega).toBe('2026-11-26 02:59:00+00');
  });
});