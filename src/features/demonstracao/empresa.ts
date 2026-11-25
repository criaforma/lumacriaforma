import { z } from "zod";
import { MAX_CAMPO_EMPRESA, MAX_NOME_EMPRESA } from "./tipos";

const campo = z.string().trim().max(MAX_CAMPO_EMPRESA, "Use até 4.000 caracteres.");
export const empresaSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome da empresa.").max(MAX_NOME_EMPRESA, "Use até 120 caracteres."),
  nicho: campo, problema: campo, empresa_oferta: campo, cliente_ideal: campo,
  preco: campo, diferenciais: campo, objecoes: campo, tom_voz: campo, horario: campo,
});
export type DadosEmpresa = z.infer<typeof empresaSchema>;
export type EmpresaDemo = DadosEmpresa & { id: string };
export function empresaVazia(): DadosEmpresa {
  return { nome: "", nicho: "", problema: "", empresa_oferta: "", cliente_ideal: "", preco: "", diferenciais: "", objecoes: "", tom_voz: "", horario: "" };
}