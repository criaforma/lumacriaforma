// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { empresaVazia } from "./empresa";
const m = vi.hoisted(() => ({ gerar: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ generateResponse: m.gerar, GatewayError: class extends Error {} }));
import { responderSimulacao } from "./simulacao.server";
const { nome: _, ...contexto } = empresaVazia();
beforeEach(() => { m.gerar.mockReset(); });
it("usa o modelo aprovado e extrai apenas o texto do resultado", async () => {
  m.gerar.mockResolvedValue({ output: [{ type: "message", content: [{ type: "output_text", text: "Olá!" }] }] });
  const r = await responderSimulacao({ empresa: "Clínica", contexto, modo: "explicar", historico: [], pergunta: "Como você ajudaria?" });
  expect(r).toEqual({ ok: true, texto: "Olá!" });
  expect(m.gerar).toHaveBeenCalledWith(expect.objectContaining({ model: "openai/gpt-6.1-sol", input: [{ role: "user", content: "Como você ajudaria?" }] }));
});
it("preserva falha segura e não reenvia uma geração de resultado desconhecido", async () => {
  m.gerar.mockImplementation(() => { throw new Error("corpo privado do provedor"); });
  const r = await responderSimulacao({ empresa: "Clínica", contexto, modo: "simular", historico: [], pergunta: "Olá" });
  expect(r.ok).toBe(false); expect(JSON.stringify(r)).not.toContain("corpo privado"); expect(m.gerar).toHaveBeenCalledTimes(1);
});