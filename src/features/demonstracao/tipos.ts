// Contratos da demonstração da Luma pelo WhatsApp (docs/spec-demonstracao-whatsapp.md). Tipos
// puros: nada aqui toca no banco nem roda só no servidor.

/** Os campos da empresa demonstrada, na ordem em que entram nas instruções. */
export const CAMPOS_EMPRESA_DEMO = [
  ["nicho", "Nicho"],
  ["problema", "Problema que a empresa quer resolver"],
  ["empresa_oferta", "Empresa e oferta"],
  ["cliente_ideal", "Cliente ideal"],
  ["preco", "Preço"],
  ["diferenciais", "Diferenciais"],
  ["objecoes", "Objeções comuns e como responder"],
  ["tom_voz", "Tom de voz"],
  ["horario", "Horário de atendimento"],
] as const;

export type CampoEmpresaDemo = (typeof CAMPOS_EMPRESA_DEMO)[number][0];

/** A cópia da empresa guardada na sessão: a troca de empresa nunca muda uma sessão aberta. */
export type ContextoDemo = Record<CampoEmpresaDemo, string>;

/** explicar = a Luma apresenta a solução; simular = ela atende como a empresa. */
export type ModoDemo = "explicar" | "simular";

export const MAX_NOME_EMPRESA = 120;
export const MAX_CAMPO_EMPRESA = 4000;
/** Mensagens do histórico que vão para o modelo (as mais novas da sessão). */
export const MAX_HISTORICO_DEMO = 60;
