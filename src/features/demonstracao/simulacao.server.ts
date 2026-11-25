import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { montarInstrucoesDemonstracao } from "./instrucoes";
import type { ContextoDemo, ModoDemo } from "./tipos";

export async function responderSimulacao(d: {
  empresa: string; contexto: ContextoDemo; modo: ModoDemo;
  historico: { pergunta: string; resposta: string }[]; pergunta: string;
}) {
  try {
    const resposta = await generateResponse({
      model: "openai/gpt-6.1-sol",
      instructions: montarInstrucoesDemonstracao(d),
      input: [
        ...d.historico.flatMap(t => [
          { role: "user" as const, content: t.pergunta },
          { role: "assistant" as const, content: t.resposta },
        ]),
        { role: "user" as const, content: d.pergunta },
      ],
    });
    const texto = resposta.output.flatMap(item => item.type === "message"
      ? item.content.flatMap(c => c.type === "output_text" ? [c.text] : []) : []).join("\n\n").trim();
    if (!texto) return { ok: false as const, erro: "A Luma não retornou uma resposta para esta pergunta." };
    return { ok: true as const, texto };
  } catch (e) {
    if (e instanceof GatewayError) {
      console.warn("luma_demo_gateway", { code: e.code, httpStatus: e.httpStatus, ids: e.ids });
      if (e.httpStatus === 402) return { ok: false as const, erro: "Os créditos de IA precisam ser renovados no Lovable." };
      if (e.httpStatus === 429) return { ok: false as const, erro: "A IA está recebendo muitas perguntas. Aguarde antes de enviar outra." };
    }
    return { ok: false as const, erro: "Não foi possível concluir a resposta. A pergunta foi salva; não será reenviada automaticamente." };
  }
}