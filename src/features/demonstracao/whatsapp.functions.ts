import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizarTelefoneInformado } from "./regras";

export const estadoDemoWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const [ajustes, ativa, conexao, ultima] = await Promise.all([
      context.supabase.from("demo_ajustes").select("telefone").eq("id", true).maybeSingle(),
      context.supabase.from("demo_sessoes").select("id,empresa_id,empresa_nome,telefone,modo,iniciada_em,conexao_id").eq("ativa", true).maybeSingle(),
      context.supabase.from("conexoes").select("id,gateway,status").eq("ativa", true).order("atualizado_em", { ascending: false }).limit(1).maybeSingle(),
      context.supabase.from("demo_sessoes").select("id,empresa_nome").order("iniciada_em", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (ajustes.error || ativa.error || conexao.error || ultima.error) throw new Error("Não foi possível consultar a demonstração do WhatsApp.");
    return { telefone: ajustes.data?.telefone ?? "", ativa: ativa.data, conexao: conexao.data, ultima: ultima.data };
  });

export const salvarCelularDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ telefone: z.string().max(40).transform(normalizarTelefoneInformado).refine(v => v !== null, "Informe um celular válido com DDD.") }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    if (!data.telefone) throw new Error("Informe um celular válido com DDD.");
    const ativa = await context.supabase.from("demo_sessoes").select("id").eq("ativa", true).maybeSingle();
    if (ativa.error) throw new Error("Não foi possível conferir a demonstração ativa.");
    if (ativa.data) throw new Error("Encerre a demonstração antes de trocar o celular autorizado.");
    const { data: gravado, error } = await context.supabase.from("demo_ajustes")
      .upsert({ id: true, telefone: data.telefone }).select("telefone").maybeSingle();
    if (error || !gravado) throw new Error("Não foi possível salvar o celular autorizado.");
    return gravado;
  });

export const mensagensDemoWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sessaoId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: mensagens, error } = await context.supabase.from("demo_mensagens")
      .select("id,direcao,texto,status,erro,criado_em,enviada_em,entregue_em,lida_em")
      .eq("sessao_id", data.sessaoId).order("criado_em", { ascending: false }).order("ordem", { ascending: false }).limit(100);
    if (error) throw new Error("Não foi possível carregar as mensagens da demonstração.");
    return mensagens.reverse();
  });

export const ativarDemoWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ empresaId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const cerebro = await context.supabase.from("ia_chaves").select("id,status").eq("finalidade", "resposta").maybeSingle();
    if (cerebro.error) throw new Error("Não foi possível conferir o Cérebro da Luma.");
    if (!cerebro.data || ["invalida", "removida", "sem_credito"].includes(cerebro.data.status)) throw new Error("Configure um Cérebro disponível na Configuração antes de ativar.");
    const { data: id, error } = await context.supabase.rpc("demo_iniciar", { p_empresa: data.empresaId });
    if (error || !id) {
      const mensagens: Record<string, string> = {
        sem_telefone: "Confirme primeiro o celular autorizado.",
        sem_conexao_ativa: "Conecte o WhatsApp na Configuração antes de ativar.",
        empresa_nao_encontrada: "A empresa selecionada não está mais disponível.",
      };
      throw new Error(mensagens[error?.message ?? ""] ?? "Não foi possível ativar a demonstração.");
    }
    return { id };
  });

export const encerrarDemoWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { error } = await context.supabase.rpc("demo_encerrar");
    if (error) throw new Error("Não foi possível encerrar a demonstração.");
    return { ok: true };
  });