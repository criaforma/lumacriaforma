// @vitest-environment node
// Banco isolado: o remix não trouxe as migrations anteriores. As dependências abaixo
// imitam apenas os contratos já conferidos no banco, nunca dados de produção.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const sql = readFileSync('drizzle/migrations/0000_luma_demonstracao_whatsapp.sql', 'utf8');
const acessos = readFileSync('drizzle/migrations/0001_luma_demo_acessos_restritos.sql', 'utf8');
const tela = readFileSync('drizzle/migrations/0002_luma_demo_tela_historico.sql', 'utf8');
const acessosTela = readFileSync('drizzle/migrations/0003_luma_demo_tela_acessos_restritos.sql', 'utf8');
const reserva = readFileSync('drizzle/migrations/0004_luma_demo_reserva_sem_repeticao.sql', 'utf8');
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
  await db.exec(acessos);
  await db.exec(tela);
  await db.exec(acessosTela);
  await db.exec(reserva);
  await db.query('insert into public.membros values ($1, true, $2), ($3, true, $4)',
    [ADMIN, 'admin', ATENDENTE, 'atendente']);
  await db.query('insert into public.conexoes values ($1, true, now())', [CONEXAO]);
  await db.query('insert into public.demo_ajustes (telefone) values ($1)', [TELEFONE]);
  await db.query("insert into public.demo_empresas (id, nome, preco) values ($1, 'Empresa teste', 'R$ 100')", [EMPRESA]);
}, 30_000);

afterEach(async () => { await db.close(); });

describe('Demonstração: estrutura e isolamento', () => {
  it('reserva antes da inferência e não oferece a mesma pergunta duas vezes', async () => {
    await iniciar();
    await entrada();
    await db.exec("update public.demo_mensagens set criado_em = now() - interval '4 seconds'");
    const trabalho = await db.query<{ trabalho: { mensagens: { tentativas: number }[] } }>(
      'select public.demo_pegar_trabalho() as trabalho');
    expect(trabalho.rows[0]?.trabalho.mensagens[0]?.tentativas).toBe(1);
    expect((await db.query('select erro, tentativas from public.demo_mensagens')).rows[0])
      .toEqual({ erro: 'geracao_em_andamento', tentativas: 1 });
    expect((await db.query('select public.demo_pegar_trabalho() as trabalho')).rows[0])
      .toEqual({ trabalho: null });
  });

  it('após 90 segundos registra geração incerta sem repetir a tentativa', async () => {
    await iniciar();
    await entrada();
    await db.exec("update public.demo_mensagens set criado_em = now() - interval '4 seconds'");
    await db.query('select public.demo_pegar_trabalho()');
    await db.exec("update public.demo_sessoes set pego_em = now() - interval '91 seconds'");
    expect((await db.query('select public.demo_pegar_trabalho() as trabalho')).rows[0])
      .toEqual({ trabalho: null });
    expect((await db.query('select status, erro, tentativas from public.demo_mensagens')).rows[0])
      .toEqual({ status: 'falhou', erro: 'geracao_incerta', tentativas: 1 });
    expect((await db.query('select public.demo_pegar_trabalho() as trabalho')).rows[0])
      .toEqual({ trabalho: null });
  });

  it('não expira antes de 90 segundos e permite nova pergunta depois da incerteza', async () => {
    await iniciar();
    await entrada();
    await db.exec("update public.demo_mensagens set criado_em = now() - interval '4 seconds'");
    await db.query('select public.demo_pegar_trabalho()');
    await db.exec("update public.demo_sessoes set pego_em = now() - interval '89 seconds'");
    await db.query('select public.demo_pegar_trabalho()');
    expect((await db.query('select status, erro from public.demo_mensagens')).rows[0])
      .toEqual({ status: 'pendente', erro: 'geracao_em_andamento' });
    await db.exec("update public.demo_sessoes set pego_em = now() - interval '91 seconds'");
    await entrada('entrada-nova');
    await db.exec("update public.demo_mensagens set criado_em = now() - interval '4 seconds'");
    const trabalho = await db.query<{ trabalho: { mensagens: { id_externo: string }[] } }>(
      'select public.demo_pegar_trabalho() as trabalho');
    expect(trabalho.rows[0]?.trabalho.mensagens.map(m => m.id_externo)).toEqual(['entrada-nova']);
    expect((await db.query("select tentativas from public.demo_mensagens where id_externo = 'entrada-1'")).rows[0])
      .toEqual({ tentativas: 1 });
  });

  it.each([
    ['demo_ajustes', true, true, false],
    ['demo_empresas', true, true, true],
    ['demo_sessoes', false, false, false],
    ['demo_mensagens', false, false, false],
    ['demo_tela_sessoes', true, false, true],
    ['demo_tela_turnos', true, true, true],
  ] as const)('permissões exatas de %s, sem privilégios automáticos extras', async (tabela, insere, edita, apaga) => {
    const resultado = await db.query<{
      anon: boolean; le: boolean; insere: boolean; edita: boolean; apaga: boolean;
      esvazia: boolean; gatilho: boolean; referencia: boolean; motor: boolean;
    }>(`select
      has_table_privilege('anon', $1, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon,
      has_table_privilege('authenticated', $1, 'SELECT') as le,
      has_table_privilege('authenticated', $1, 'INSERT') as insere,
      has_table_privilege('authenticated', $1, 'UPDATE') as edita,
      has_table_privilege('authenticated', $1, 'DELETE') as apaga,
      has_table_privilege('authenticated', $1, 'TRUNCATE') as esvazia,
      has_table_privilege('authenticated', $1, 'TRIGGER') as gatilho,
      has_table_privilege('authenticated', $1, 'REFERENCES') as referencia,
      (has_table_privilege('service_role', $1, 'SELECT')
        and has_table_privilege('service_role', $1, 'INSERT')
        and has_table_privilege('service_role', $1, 'UPDATE')
        and has_table_privilege('service_role', $1, 'DELETE')) as motor`, [`public.${tabela}`]);
    expect(resultado.rows[0]).toEqual({
      anon: false, le: true, insere, edita, apaga,
      esvazia: false, gatilho: false, referencia: false, motor: true,
    });
  });

  it('administrador ainda cadastra e edita empresas e celular, mas não grava sessões ou mensagens diretamente', async () => {
    await comoUsuario(ADMIN, "insert into public.demo_empresas (nome) values ('Nova empresa teste')");
    expect((await comoUsuario(ADMIN, 'select * from public.demo_empresas')).rows).toHaveLength(2);
    await comoUsuario(ADMIN, "update public.demo_ajustes set telefone = '5511999990001'");
    expect((await comoUsuario(ADMIN, 'select telefone from public.demo_ajustes')).rows[0]?.['telefone'])
      .toBe('5511999990001');
    await expect(comoUsuario(ADMIN, 'delete from public.demo_ajustes')).rejects.toThrow(/permission denied/);
    await expect(comoUsuario(ADMIN, 'delete from public.demo_sessoes')).rejects.toThrow(/permission denied/);
    await expect(comoUsuario(ADMIN, "update public.demo_mensagens set texto = 'Alterada'"))
      .rejects.toThrow(/permission denied/);
  });

  it('somente administradores leem e editam as empresas', async () => {
    expect((await comoUsuario(ADMIN, 'select * from public.demo_empresas')).rows).toHaveLength(1);
    expect((await comoUsuario(ATENDENTE, 'select * from public.demo_empresas')).rows).toHaveLength(0);
    await expect(comoUsuario(ATENDENTE, "insert into public.demo_empresas (nome) values ('Proibida')"))
      .rejects.toThrow(/row-level security/);
    await db.exec('set role anon');
    try {
      await expect(db.query('select * from public.demo_empresas')).rejects.toThrow(/permission denied/);
      await expect(db.query("insert into public.demo_empresas (nome) values ('Proibida')"))
        .rejects.toThrow(/permission denied/);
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