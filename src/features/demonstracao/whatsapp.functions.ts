import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizarTelefoneInformado } from "./regras";

export const estadoDemoWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const [ajustes, ativa, conexao] = await Promise.all([
      context.supabase.from("demo_ajustes").select("telefone").eq("id", true).maybeSingle(),
      context.supabase.from("demo_sessoes").select("id,empresa_id,empresa_nome,telefone,modo,iniciada_em,conexao_id").eq("ativa", true).maybeSingle(),
      context.supabase.from("conexoes").select("id,gateway").eq("ativa", true).order("atualizado_em", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (ajustes.error || ativa.error || conexao.error) throw new Error("Não foi possível consultar a demonstração do WhatsApp.");
    return { telefone: ajustes.data?.telefone ?? "", ativa: ativa.data, conexao: conexao.data };
  });

export const salvarCelularDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ telefone: z.string().max(40).transform(normalizarTelefoneInformado).refine(v => v !== null, "Informe um celular válido com DDD.") }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    if (!data.telefone) throw new Error("Informe um celular válido com DDD.");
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