import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), generate: vi.fn(), modelo: vi.fn(), enviar: vi.fn(), ativa: vi.fn(), chave: vi.fn(), carregar: vi.fn(), traduzir: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: m.from } }));
vi.mock("ai", () => ({ generateText: m.generate }));
vi.mock("@/features/mensageria/nucleo/conexoes.server", () => ({ carregarConexao: m.carregar, conexaoAtiva: m.ativa }));
vi.mock("@/features/mensageria/ia/chaves.server", () => ({ lerChaveUtilizavel: m.chave }));
vi.mock("@/features/mensageria/ia/modelo.server", () => ({ criarModelo: m.modelo, opcoesDoProvedor: () => ({ openai: { store: false } }) }));
vi.mock("@/features/mensageria/gateways", () => ({ adaptadorDe: () => ({ enviar: m.enviar, traduzir: m.traduzir }) }));
import { encaminharEventoDemo, processarDemoWhatsApp } from "./whatsapp.server";
import type { ConexaoServidor, Evento } from "@/features/mensageria/nucleo/tipos";
const c: ConexaoServidor = { id: "00000000-0000-4000-8000-000000000001", gateway: "zernio", id_externo: "x", parametros: {}, segredos: {}, oficial: false };
const entrada = { id: "00000000-0000-4000-8000-000000000002", direcao: "entrada", tipo: "texto", texto: "Quero conhecer seus serviços", status: "pendente" };
const t = { sessao: "00000000-0000-4000-8000-000000000003", empresa: "Empresa teste", contexto: { nicho: "cosméticos" }, modo: "simular", conexao: c.id, destino: [{ tipo: "telefone", valor: "5516992977352" }], mensagens: [entrada] };
beforeEach(() => {
  Object.values(m).forEach(f => f.mockReset());
  m.rpc.mockResolvedValue({ data: null, error: null });
  m.carregar.mockResolvedValue(c); m.ativa.mockResolvedValue(c);
  m.chave.mockResolvedValue({ ok: true, chave: { provedor: "openai", modelo: "modelo-configurado", chave: "chave-falsa" } });
  m.modelo.mockReturnValue("cerebro-configurado");
  m.generate.mockResolvedValue({ text: "Olá! Como posso ajudar?" });
  m.traduzir.mockReturnValue([]);
  const q = { select: () => q, eq: () => q, gte: () => q, gt: () => q, order: () => q, limit: async () => ({ data: [], error: null }), maybeSingle: async () => ({ data: { id: t.sessao, sessao_id: t.sessao, ativa: true }, error: null }) };
  m.from.mockReturnValue(q);
});
function reservar() {
  m.rpc.mockImplementation(async (nome: string) => ({ data: nome === "demo_pegar_trabalho" ? t : nome === "demo_concluir_resposta" ? 1 : null, error: null }));
}
it("reserva antes da inferência e usa apenas o Cérebro sem ferramentas e sem retries", async () => {
  reservar();
  await processarDemoWhatsApp(Date.now() + 45_000);
  expect(m.chave).toHaveBeenCalledWith("resposta");
  expect(m.generate).toHaveBeenCalledWith(expect.objectContaining({ model: "cerebro-configurado", maxRetries: 0, system: expect.stringContaining("Empresa teste") }));
  expect(m.generate.mock.calls[0]?.[0]).not.toHaveProperty("tools");
  expect(m.rpc.mock.invocationCallOrder[0]).toBeLessThan(m.generate.mock.invocationCallOrder[0] ?? 0);
  expect(m.rpc).toHaveBeenCalledWith("demo_concluir_resposta", expect.objectContaining({ p_entradas: [entrada.id], p_modo: "simular", p_respostas: ["Olá! Como posso ajudar?"] }));
});
it("uma falha de IA é definitiva e não faz outra inferência", async () => {
  reservar(); m.generate.mockRejectedValue(new Error("corpo privado do provedor"));
  await processarDemoWhatsApp(Date.now() + 45_000);
  expect(m.generate).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("demo_falhar_resposta", expect.objectContaining({ p_definitivo: true, p_erro: "geracao_incerta" }));
});
it("comando simular atendimento muda o papel sem consumir o Cérebro", async () => {
  m.rpc.mockImplementation(async (nome: string) => ({ data: nome === "demo_pegar_trabalho" ? { ...t, modo: "explicar", mensagens: [{ ...entrada, texto: "simular atendimento" }] } : nome === "demo_concluir_resposta" ? 1 : null, error: null }));
  await processarDemoWhatsApp(Date.now() + 45_000);
  expect(m.generate).not.toHaveBeenCalled();
  expect(m.rpc).toHaveBeenCalledWith("demo_concluir_resposta", expect.objectContaining({ p_modo: "simular" }));
});
it("telefone é canonizado antes da decisão persistida; duplicata continua na demonstração", async () => {
  m.rpc.mockResolvedValue({ data: "duplicada", error: null });
  const ev: Evento = { tipo: "entrada", ids: [{ tipo: "telefone", valor: "5516992977352" }], msg: { id_externo: "W1", tipo: "texto", texto: "Oi", momento: "2026-11-25T20:00:00Z" } };
  await expect(encaminharEventoDemo(ev, c, [{ tipo: "telefone", valor: "551692977352" }])).resolves.toBe(true);
  expect(m.rpc).toHaveBeenCalledWith("demo_registrar_entrada", expect.objectContaining({ p_telefone: "5516992977352" }));
});
it("destinatário fora da demonstração segue o atendimento normal", async () => {
  m.rpc.mockResolvedValue({ data: "fora", error: null });
  const ev: Evento = { tipo: "entrada", ids: [], msg: { id_externo: "W2", tipo: "texto", momento: "2026-11-25T20:00:00Z" } };
  await expect(encaminharEventoDemo(ev, c, [])).resolves.toBe(false);
});
it("envio incerto nunca é repetido ao gateway", async () => {
  let pego = false;
  m.rpc.mockImplementation(async (nome: string) => {
    if (nome === "demo_pegar_envio" && !pego) { pego = true; return { data: { id: entrada.id, texto: "Olá", conexao: c.id, destino: t.destino, telefone: "5516992977352", tentativas: 1 }, error: null }; }
    return { data: null, error: null };
  });
  m.enviar.mockRejectedValue(new Error("tempo de espera"));
  await processarDemoWhatsApp(Date.now() + 45_000);
  expect(m.enviar).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("demo_falhar_envio", { p_msg: entrada.id, p_erro: "envio_incerto", p_definitivo: true });
});
it("salva o identificador aceito e reconcilia callback que chegou antes da gravação", async () => {
  let pego = false;
  m.rpc.mockImplementation(async (nome: string) => {
    if (nome === "demo_pegar_envio" && !pego) { pego = true; return { data: { id: entrada.id, texto: "Olá", conexao: c.id, destino: t.destino, telefone: "5516992977352", tentativas: 1 }, error: null }; }
    return { data: nome === "demo_atualizar_status" ? 1 : null, error: null };
  });
  m.enviar.mockResolvedValue({ id_externo: "W1", id_gateway: "G1" });
  const q = { select: () => q, eq: () => q, is: () => q, gte: () => q, gt: () => q, order: () => q, update: () => q,
    limit: async () => ({ data: [{ id: 1, payload: {} }], error: null }),
    maybeSingle: async () => ({ data: { id: t.sessao, sessao_id: t.sessao }, error: null }),
    then: (resolve: (v: unknown) => void) => resolve({ data: [{ id: entrada.id }], error: null }) };
  m.from.mockImplementation((tabela: string) => tabela === "eventos_webhook" ? q : { ...q, limit: async () => ({ data: [], error: null }) });
  m.traduzir.mockReturnValue([{ tipo: "status", id: "G1", status: "entregue", momento: "2026-11-25T20:00:00Z" }]);
  await processarDemoWhatsApp(Date.now() + 45_000);
  expect(m.enviar).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("demo_concluir_envio", { p_msg: entrada.id, p_id_externo: "W1", p_id_gateway: "G1" });
  expect(m.from).toHaveBeenCalledWith("eventos_webhook");
  expect(m.rpc).toHaveBeenCalledWith("demo_atualizar_status", { p_conexao: c.id, p_id: "G1", p_status: "entregue", p_momento: "2026-11-25T20:00:00Z" });
});