// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { empresaVazia } from "./empresa";
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), responder: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: "auth" }));
vi.mock("./simulacao.server", () => ({ responderSimulacao: m.responder }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let parse: (v: unknown) => unknown = v => v;
  const b = {
    middleware: () => b,
    inputValidator: (s: { parse: (v: unknown) => unknown }) => { parse = v => s.parse(v); return b; },
    handler: (h: (v: unknown) => unknown) => (o: { data: unknown }) => h({ data: parse(o.data), context: { userId: "admin", supabase: { rpc: m.rpc, from: m.from } } }),
  }; return b;
} }));
import { apagarSimulacao, enviarSimulacao, historicoSimulacao, iniciarSimulacao, sessoesSimulacao } from "./simulacao.functions";
const id = "00000000-0000-4000-8000-000000000001";
const turno = "00000000-0000-4000-8000-000000000002";
const entrada = { sessaoId: id, turnoId: turno, modo: "simular" as const, pergunta: "Quanto custa?" };
beforeEach(() => { m.rpc.mockReset().mockResolvedValue({ data: true, error: null }); m.from.mockReset(); m.responder.mockReset(); });

describe("simulação salva e autorizada", () => {
  it.each([false, null])("nega todas as operações quando administrador é %s", async admin => {
    m.rpc.mockResolvedValue({ data: admin, error: null });
    await expect(enviarSimulacao({ data: entrada })).rejects.toThrow("Acesso exclusivo");
    await expect(iniciarSimulacao({ data: { empresaId: id } })).rejects.toThrow("Acesso exclusivo");
    await expect(sessoesSimulacao({ data: { empresaId: id } })).rejects.toThrow("Acesso exclusivo");
    await expect(historicoSimulacao({ data: { sessaoId: id } })).rejects.toThrow("Acesso exclusivo");
    await expect(apagarSimulacao({ data: { sessaoId: id } })).rejects.toThrow("Acesso exclusivo");
    expect(m.from).not.toHaveBeenCalled(); expect(m.responder).not.toHaveBeenCalled();
  });
  it("limita a pergunta a 4.000 caracteres antes de qualquer operação", async () => {
    expect(() => enviarSimulacao({ data: { ...entrada, pergunta: "x".repeat(4001) } })).toThrow();
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("não repete a IA quando o turno já existe ou há outra geração", async () => {
    const { nome: _, ...contexto } = empresaVazia();
    const sessao = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id, empresa_nome: "Empresa", contexto }, error: null }) };
    m.from.mockReturnValueOnce(sessao).mockReturnValueOnce({ insert: vi.fn().mockResolvedValue({ error: { code: "23505" } }) });
    expect((await enviarSimulacao({ data: entrada })).ok).toBe(false);
    expect(m.responder).not.toHaveBeenCalled();
  });
  it("responde com o contexto imutável, somente histórico do mesmo modo e persiste a resposta", async () => {
    const { nome: _, ...contexto } = { ...empresaVazia(), preco: "R$ 100" };
    const sessao = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id, empresa_nome: "Clínica", contexto }, error: null }) };
    const h = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue({ data: [{ pergunta: "Oi", resposta: "Olá" }], error: null }) };
    const upd = { update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: turno }, error: null }) };
    m.from.mockReturnValueOnce(sessao).mockReturnValueOnce({ insert: vi.fn().mockResolvedValue({ error: null }) }).mockReturnValueOnce(h).mockReturnValueOnce(upd);
    m.responder.mockResolvedValue({ ok: true, texto: "A avaliação custa R$ 100." });
    expect((await enviarSimulacao({ data: entrada })).ok).toBe(true);
    expect(m.responder).toHaveBeenCalledWith({ empresa: "Clínica", contexto, modo: "simular", historico: [{ pergunta: "Oi", resposta: "Olá" }], pergunta: "Quanto custa?" });
    expect(h.eq).toHaveBeenCalledWith("modo", "simular"); expect(h.limit).toHaveBeenCalledWith(30);
    expect(upd.update).toHaveBeenCalledWith(expect.objectContaining({ status: "respondida", resposta: "A avaliação custa R$ 100." }));
  });
});