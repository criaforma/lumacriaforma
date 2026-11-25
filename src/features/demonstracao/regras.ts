// Regras puras da demonstração (docs/spec-demonstracao-whatsapp.md): o celular autorizado e os
// comandos que trocam o papel da Luma. Sem banco e sem rede.
// O telefone é sempre comparado inteiro, depois de posto na forma canônica; nunca por sufixo.
import type { ModoDemo } from "./tipos";

const SO_DIGITOS = /^\d{10,15}$/;

/**
 * Forma canônica de um número internacional só com dígitos. No Brasil (55), o WhatsApp às vezes
 * entrega o celular sem o nono dígito: 55 + DDD + 8 dígitos começando em 6 a 9 ganha o 9.
 * null = não é um telefone.
 */
export function canonizarTelefone(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const digitos = bruto.replace(/\D/g, "");
  if (!SO_DIGITOS.test(digitos)) return null;
  if (digitos.startsWith("55") && digitos.length === 12 && /[6-9]/.test(digitos.charAt(4))) {
    return `${digitos.slice(0, 4)}9${digitos.slice(4)}`;
  }
  return digitos;
}

/**
 * O número digitado na tela. Com 10 ou 11 dígitos é um número brasileiro com DDD e ganha o 55;
 * com 12 a 15 já traz o código do país. null = inválido.
 */
export function normalizarTelefoneInformado(bruto: string): string | null {
  const digitos = bruto.replace(/\D/g, "").replace(/^0+/, "");
  if (digitos.length === 10 || digitos.length === 11) return canonizarTelefone(`55${digitos}`);
  return canonizarTelefone(digitos);
}

/** O telefone (canônico) entre os identificadores de uma mensagem; null = veio sem telefone. */
export function telefoneDosIds(ids: readonly { tipo: string; valor: string }[]): string | null {
  for (const id of ids) {
    if (id.tipo !== "telefone") continue;
    const t = canonizarTelefone(id.valor);
    if (t) return t;
  }
  return null;
}

/** Só o celular autorizado entra na demonstração; sem número cadastrado, ninguém entra. */
export function ehCelularAutorizado(
  ids: readonly { tipo: string; valor: string }[],
  autorizado: string | null,
): boolean {
  const esperado = canonizarTelefone(autorizado);
  return esperado !== null && telefoneDosIds(ids) === esperado;
}

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * "simular atendimento" e "explicar solução" trocam o papel da Luma. Só a mensagem inteira vale
 * (sem acento, caixa ou pontuação), para uma frase comum do cliente simulado não trocar o papel.
 */
export function comandoDeModo(texto: string | null | undefined): ModoDemo | null {
  const limpo = semAcento(texto ?? "");
  if (limpo === "simular atendimento") return "simular";
  if (limpo === "explicar solucao") return "explicar";
  return null;
}

/** A resposta fixa (sem modelo) que confirma a troca de papel. */
export function respostaDoComando(modo: ModoDemo, empresa: string): string {
  return modo === "simular"
    ? `Combinado! A partir de agora eu atendo como a ${empresa}. Pode mandar a primeira mensagem como se fosse um cliente.`
    : `Voltamos para a apresentação. Posso explicar como eu atenderia os clientes da ${empresa}.`;
}

/** Áudio, imagem e anexo não são interpretados na demonstração. */
export const TEXTO_SO_POR_ESCRITO =
  "Nesta demonstração eu sigo só por texto. Pode escrever a sua mensagem?";
