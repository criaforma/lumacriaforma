import { lerTexto, type RespostaHttp } from "../../../servidor/http";
import { ErroGateway } from "../../nucleo/tipos";

const MOTIVOS = {
  missing_credentials: "A Zernio não recebeu a credencial de acesso.",
  invalid_credentials: "A Zernio recusou a credencial de acesso.",
  insufficient_permissions: "A chave da Zernio não tem permissão para cadastrar esse webhook ou seus eventos.",
  restricted_api_key: "A Zernio recusou a operação por uma restrição da chave de acesso.",
  account_not_found: "A Zernio não encontrou a conta de WhatsApp indicada nessa equipe.",
  profile_not_found: "A Zernio não encontrou o perfil indicado nessa equipe.",
  invalid_request: "A Zernio recusou os campos do cadastro do webhook.",
  validation_error: "A Zernio recusou os campos do cadastro do webhook.",
  rate_limit_exceeded: "A Zernio limitou temporariamente as chamadas. Tente novamente mais tarde.",
} as const;

export type DiagnosticoWebhook = {
  etapa: "listar" | "criar" | "atualizar";
  status: number;
  codigo: string;
  mensagem: string;
};

/** Só códigos permitidos e frases próprias: nunca o corpo ou mensagem do provedor. */
export class ErroCadastroWebhook extends ErroGateway {
  readonly diagnostico: DiagnosticoWebhook;

  constructor(etapa: DiagnosticoWebhook["etapa"], resposta: RespostaHttp) {
    super(`zernio_http_${resposta.status}`, resposta.status >= 400 && resposta.status < 500 && resposta.status !== 429);
    const codigo = lerTexto(resposta.corpo, "code") ?? "";
    const conhecido = Object.prototype.hasOwnProperty.call(MOTIVOS, codigo);
    this.diagnostico = {
      etapa, status: resposta.status,
      codigo: conhecido ? codigo : "resposta_nao_classificada",
      mensagem: conhecido ? MOTIVOS[codigo as keyof typeof MOTIVOS] : "A Zernio recusou o cadastro do webhook sem um motivo reconhecido pelo app.",
    };
  }
}

export function textoDiagnosticoWebhook(d: DiagnosticoWebhook): string {
  return `Webhook Zernio: ${d.etapa}, HTTP ${d.status}, ${d.codigo}. ${d.mensagem}`;
}