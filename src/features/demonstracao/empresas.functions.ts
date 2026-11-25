import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { empresaSchema } from "./empresa";

export const listarEmpresasDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data, error } = await context.supabase.from("demo_empresas")
      .select("id,nome,nicho,problema,empresa_oferta,cliente_ideal,preco,diferenciais,objecoes,tom_voz,horario")
      .order("nome").limit(1000);
    if (error) throw new Error("Não foi possível carregar as empresas. Tente novamente.");
    return data;
  });

export const salvarEmpresaDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid().optional(), empresa: empresaSchema }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const consulta = data.id
      ? context.supabase.from("demo_empresas").update(data.empresa).eq("id", data.id)
      : context.supabase.from("demo_empresas").insert(data.empresa);
    const { data: gravada, error } = await consulta.select("id").maybeSingle();
    if (error || !gravada) throw new Error("Não foi possível salvar a empresa. Confira seu acesso e tente novamente.");
    return gravada;
  });

export const excluirEmpresaDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: admin, error: acesso } = await context.supabase.rpc("eh_admin");
    if (acesso || !admin) throw new Error("Acesso exclusivo de administradores.");
    const { data: excluida, error } = await context.supabase.from("demo_empresas")
      .delete().eq("id", data.id).select("id").maybeSingle();
    if (error || !excluida) throw new Error("Não foi possível excluir a empresa. Tente novamente.");
    return { ok: true };
  });