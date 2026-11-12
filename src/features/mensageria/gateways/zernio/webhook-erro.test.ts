import { describe, expect, it } from "vitest";
import { ErroCadastroWebhook } from "./webhook-erro";

describe("diagnóstico seguro do cadastro da Zernio", () => {
  it("preserva o status e o código conhecido sem ecoar a resposta", () => {
    const erro = new ErroCadastroWebhook("atualizar", {
      status: 403,
      corpo: { code: "insufficient_permissions", error: "credencial privada", secret: "segredo privado" },
    });
    expect(erro.diagnostico).toEqual({
      etapa: "atualizar", status: 403, codigo: "insufficient_permissions",
      mensagem: "A chave da Zernio não tem permissão para cadastrar esse webhook ou seus eventos.",
    });
    expect(JSON.stringify(erro)).not.toContain("credencial privada");
    expect(JSON.stringify(erro)).not.toContain("segredo privado");
  });

  it("não repassa código ou campo desconhecido, mesmo quando parecem válidos", () => {
    const erro = new ErroCadastroWebhook("criar", {
      status: 400, corpo: { code: "chave_privada", param: "segredo_privado", error: "eco privado" },
    });
    expect(erro.diagnostico.codigo).toBe("resposta_nao_classificada");
    expect(erro.diagnostico.status).toBe(400);
    expect(JSON.stringify(erro)).not.toMatch(/chave_privada|segredo_privado|eco privado/);
  });
});