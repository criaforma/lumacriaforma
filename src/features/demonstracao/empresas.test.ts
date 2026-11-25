import { beforeEach, describe, expect, it, vi } from "vitest";
import { empresaVazia } from "./empresa";
import { areaVisivelPara } from "@/features/plataforma/areas";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), middleware: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: "auth" }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse: (v: unknown) => unknown = v => v;
    const builder = {
      middleware: (v: unknown) => { mocks.middleware(v); return builder; },
      inputValidator: (schema: { parse: (v: unknown) => unknown }) => { parse = v => schema.parse(v); return builder; },
      handler: (h: (v: unknown) => unknown) => (o?: { data: unknown }) => h({
        data: parse(o?.data), context: { supabase: { rpc: mocks.rpc, from: mocks.from } },
      }),
    };
    return builder;
  },
}));
import { listarEmpresasDemo, salvarEmpresaDemo, excluirEmpresaDemo } from "./empresas.functions";

const id = "00000000-0000-4000-8000-000000000001";
const empresa = { ...empresaVazia(), nome: "EMPRESA TESTE Demonstração" };
beforeEach(() => { mocks.rpc.mockReset(); mocks.from.mockReset(); });

describe("acesso às empresas da demonstração", () => {
  it("exibe a área para administradores e oculta de atendentes", () => {
    expect(areaVisivelPara("demonstracoes", "admin")).toBe(true);
    expect(areaVisivelPara("demonstracoes", "atendente")).toBe(false);
  });
  it.each([false, null])("nega leitura, gravação e exclusão quando eh_admin retorna %s", async admin => {
    mocks.rpc.mockResolvedValue({ data: admin, error: null });
    await expect(listarEmpresasDemo()).rejects.toThrow("Acesso exclusivo");
    await expect(salvarEmpresaDemo({ data: { empresa } })).rejects.toThrow("Acesso exclusivo");
    await expect(excluirEmpresaDemo({ data: { id } })).rejects.toThrow("Acesso exclusivo");
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("nega acesso se a consulta de permissão falha", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: { message: "falha" } });
    await expect(listarEmpresasDemo()).rejects.toThrow("Acesso exclusivo");
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("não considera uma atualização de zero linhas como sucesso", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    const result = { maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) };
    const query = { eq: vi.fn().mockReturnThis(), select: vi.fn().mockReturnValue(result) };
    mocks.from.mockReturnValue({ update: vi.fn().mockReturnValue(query) });
    await expect(salvarEmpresaDemo({ data: { id, empresa } })).rejects.toThrow("Não foi possível salvar");
    expect(query.eq).toHaveBeenCalledWith("id", id);
  });
});