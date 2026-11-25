# Integração da demonstração no WhatsApp

## Decisões aprovadas
- Usar o modelo e a chave do Cérebro da Luma já configurados, sem mudar a IA da tela.
- Reaproveitar o WhatsApp conectado; só o celular autorizado participa da empresa ativada.
- Empresa/contexto/histórico separados das conversas reais; nenhuma ferramenta comercial.
- Apenas texto. Comandos exatos alternam simular atendimento e explicar solução.

## Execução
| Etapa | Arquivos | Aceite |
|---|---|---|
| Reserva segura | Nova migration substituindo `demo_pegar_trabalho()` | Interrupção de uma geração não provoca nova inferência; entradas novas continuam processáveis. Teste isolado em PGlite. |
| Encaminhamento | `src/features/demonstracao/whatsapp.server.ts`, `src/features/mensageria/nucleo/webhook.server.ts` | Entradas/ecos/status da demonstração não criam contato real; duplicatas preservam a decisão anterior. |
| Respostas/envios | `src/features/demonstracao/whatsapp.server.ts`, `src/features/mensageria/nucleo/ciclo.server.ts`, `motor.server.ts` | Cérebro sem ferramentas, falhas seguras, envios sem repetição incerta, callback reconciliado nas duas ordens e motor renovado enquanto há trabalho. |
| Tela | `src/features/demonstracao/WhatsAppDemo.tsx`, `whatsapp.functions.ts`, `TelaDemonstracoes.tsx` | Admin cadastra celular, ativa/encerra empresa, acompanha histórico e falhas. Validar desktop/celular. |
| Canal real | Publicação autorizada e mensagem enviada por Poliana | Entrada, resposta e confirmação de entrega lidas de volta. Sem essa etapa, canal nativo permanece não verificado. |

## Contratos
- Funções administrativas usam autenticação e `eh_admin()` antes de qualquer ação.
- Webhook assinado atual chama as RPCs da demonstração antes das RPCs do atendimento comum.
- Reserva de IA é transacional; entrada marcada como em geração não é novamente selecionada. Reserva expirada vira falha segura.
- Erro depois de solicitar IA ou envio não autoriza replay. Nenhuma chave ou corpo privado do provedor vai à tela ou log.
- Status não casado permanece no inbox existente e é reconciliado depois de salvar o identificador de envio.
- Publicar e ativar uma sessão real são passos separados; ativar não envia mensagem.

Fundação e migration antecedem o processamento; tela e testes podem seguir após contratos. Revisão de frontend isolada; servidor e efeitos externos ficam com a sessão principal. Não adicionar conector novo nem segredo manual.