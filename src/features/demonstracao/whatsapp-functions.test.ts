import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: "auth" }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let parse: (v: unknown) => unknown = v => v;
  const b = {
    middleware: () => b,
    inputValidator: (schema: { parse: (v: unknown) => unknown }) => { parse = v => schema.parse(v); return b; },
    handler: (h: (v: unknown) => unknown) => async (o?: { data: unknown }) => h({ data: parse(o?.data), context: { supabase: { rpc: m.rpc, from: m.from } } }),
  };
  return b;
} }));
import { estadoDemoWhatsApp, mensagensDemoWhatsApp, salvarCelularDemo, ativarDemoWhatsApp, encerrarDemoWhatsApp } from "./whatsapp.functions";
beforeEach(() => { m.rpc.mockReset(); m.from.mockReset(); });
it("nega consulta, mensagens e cadastro de celular a quem não é administrador", async () => {
  m.rpc.mockResolvedValue({ data: false, error: null });
  await expect(estadoDemoWhatsApp()).rejects.toThrow("Acesso exclusivo");
  await expect(mensagensDemoWhatsApp({ data: { sessaoId: "00000000-0000-4000-8000-000000000001" } })).rejects.toThrow("Acesso exclusivo");
  await expect(salvarCelularDemo({ data: { telefone: "16992977352" } })).rejects.toThrow("Acesso exclusivo");
  await expect(ativarDemoWhatsApp({ data: { empresaId: "00000000-0000-4000-8000-000000000001" } })).rejects.toThrow("Acesso exclusivo");
  await expect(encerrarDemoWhatsApp()).rejects.toThrow("Acesso exclusivo");
  expect(m.from).not.toHaveBeenCalled();
});
it("normaliza o celular informado por Poliana com Brasil e DDD 16", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  const upsert = vi.fn().mockReturnValue({ select: () => ({ maybeSingle: async () => ({ data: { telefone: "5516992977352" }, error: null }) }) });
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }), upsert };
  m.from.mockReturnValue(q);
  await salvarCelularDemo({ data: { telefone: "16992977352" } });
  expect(upsert).toHaveBeenCalledWith({ id: true, telefone: "5516992977352" });
});
it("zero linhas gravadas não significa celular salvo", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }), upsert: () => q };
  m.from.mockReturnValue(q);
  await expect(salvarCelularDemo({ data: { telefone: "16992977352" } })).rejects.toThrow("Não foi possível salvar");
});
it("não permite trocar o celular enquanto a sessão permanece ativa", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  const upsert = vi.fn();
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "ativa" }, error: null }), upsert };
  m.from.mockReturnValue(q);
  await expect(salvarCelularDemo({ data: { telefone: "16992977352" } })).rejects.toThrow("Encerre a demonstração");
  expect(upsert).not.toHaveBeenCalled();
});
it("ativa a empresa selecionada somente com Cérebro disponível", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  m.rpc.mockImplementation(async (nome: string) => ({ data: nome === "eh_admin" ? true : id, error: null }));
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "cerebro", status: "ativa" }, error: null }) };
  m.from.mockReturnValue(q);
  await expect(ativarDemoWhatsApp({ data: { empresaId: id } })).resolves.toEqual({ id });
  expect(m.rpc).toHaveBeenCalledWith("demo_iniciar", { p_empresa: id });
});
it("não ativa empresa com Cérebro inválido", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { status: "invalida" }, error: null }) };
  m.from.mockReturnValue(q);
  await expect(ativarDemoWhatsApp({ data: { empresaId: "00000000-0000-4000-8000-000000000001" } })).rejects.toThrow("Configure um Cérebro");
  expect(m.rpc).not.toHaveBeenCalledWith("demo_iniciar", expect.anything());
});