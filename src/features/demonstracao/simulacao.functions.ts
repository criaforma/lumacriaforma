import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { empresaSchema } from "./empresa";

const idSchema = z.string().uuid();
const modoSchema = z.enum(["simular", "explicar"]);
const perguntaSchema = z.string().trim().min(1).max(4000);

export const sessoesSimulacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ empresaId: idSchema }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: sessoes, error } = await context.supabase.from("demo_tela_sessoes")
      .select("id,empresa_nome,criada_em").eq("empresa_id", data.empresaId).order("criada_em", { ascending: false }).limit(100);
    if (error) throw new Error("Não foi possível carregar as conversas.");
    return sessoes;
  });

export const iniciarSimulacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ empresaId: idSchema }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: empresa, error: erroEmpresa } = await context.supabase.from("demo_empresas").select("*").eq("id", data.empresaId).maybeSingle();
    if (erroEmpresa || !empresa) throw new Error("Empresa não encontrada.");
    const { nome, ...snapshot } = empresaSchema.parse(empresa);
    const { data: sessao, error } = await context.supabase.from("demo_tela_sessoes")
      .insert({ empresa_id: empresa.id, empresa_nome: nome, contexto: snapshot, criada_por: context.userId })
      .select("id").single();
    if (error) throw new Error("Não foi possível iniciar a conversa.");
    return sessao;
  });

export const historicoSimulacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sessaoId: idSchema, antes: z.string().datetime().optional() }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    let q = context.supabase.from("demo_tela_turnos").select("id,pergunta,resposta,modo,status,erro,criada_em")
      .eq("sessao_id", data.sessaoId).order("criada_em", { ascending: false }).limit(50);
    if (data.antes) q = q.lt("criada_em", data.antes);
    const { data: turnos, error } = await q;
    if (error) throw new Error("Não foi possível carregar o histórico.");
    return turnos.reverse();
  });

export const enviarSimulacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sessaoId: idSchema, turnoId: idSchema, modo: modoSchema, pergunta: perguntaSchema }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: admin, error: acesso } = await sb.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: sessao, error: erroSessao } = await sb.from("demo_tela_sessoes").select("*").eq("id", data.sessaoId).maybeSingle();
    if (erroSessao || !sessao) throw new Error("Conversa não encontrada.");
    const snapshot = empresaSchema.omit({ nome: true }).parse(sessao.contexto);
    const { error: reserva } = await sb.from("demo_tela_turnos").insert({ id: data.turnoId, sessao_id: sessao.id, modo: data.modo, pergunta: data.pergunta });
    if (reserva) {
      if (reserva.code === "23505") return { ok: false, erro: "Esta conversa já tem uma pergunta em processamento. Consulte o histórico antes de enviar outra." };
      throw new Error("Não foi possível salvar a pergunta. Nenhuma resposta foi solicitada.");
    }
    const { data: anteriores, error: erroHistorico } = await sb.from("demo_tela_turnos")
      .select("pergunta,resposta").eq("sessao_id", sessao.id).eq("modo", data.modo).eq("status", "respondida")
      .order("criada_em", { ascending: false }).limit(30);
    if (erroHistorico) {
      const { data: marcado, error: erroMarca } = await sb.from("demo_tela_turnos").update({ status: "falhou", erro: "Não foi possível ler o histórico." }).eq("id", data.turnoId).select("id").maybeSingle();
      if (erroMarca || !marcado) throw new Error("Falha ao registrar o estado da pergunta. Consulte o histórico antes de continuar.");
      return { ok: false, erro: "Não foi possível ler o histórico. Nenhuma resposta foi solicitada." };
    }
    const { responderSimulacao } = await import("./simulacao.server");
    const resultado = await responderSimulacao({ empresa: sessao.empresa_nome, contexto: snapshot, modo: data.modo,
      historico: anteriores.reverse().flatMap(t => t.resposta ? [{ pergunta: t.pergunta, resposta: t.resposta }] : []), pergunta: data.pergunta });
    const { data: gravado, error: erroGravar } = await sb.from("demo_tela_turnos").update(resultado.ok
      ? { status: "respondida", resposta: resultado.texto, respondida_em: new Date().toISOString() }
      : { status: "falhou", erro: resultado.erro }).eq("id", data.turnoId).eq("status", "processando").select("id").maybeSingle();
    if (erroGravar || !gravado) return { ok: false, erro: "A resposta foi solicitada, mas não foi possível salvar o resultado. Não reenvie automaticamente." };
    return resultado.ok ? { ok: true, erro: "" } : { ok: false, erro: resultado.erro };
  });

export const apagarSimulacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sessaoId: idSchema }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: deletada, error } = await context.supabase.from("demo_tela_sessoes").delete().eq("id", data.sessaoId).select("id").maybeSingle();
    if (error || !deletada) throw new Error("Não foi possível excluir a conversa.");
    return { ok: true };
  });