# Demonstração da Luma pelo WhatsApp

## Funcionamento proposto

- Poliana escolhe a empresa antes da reunião e conversa pelo próprio celular com o WhatsApp já conectado.
- O número informado será interpretado como brasileiro, com DDD 16 e código do país +55. Ele será cadastrado pela tela, não fixado no código nem incluído como dado inicial do banco.
- Uma área **Demonstrações**, exclusiva de administradores, guarda as empresas: nome, nicho, problema que querem resolver, oferta, objetivo, preços, diferenciais, objeções, horários e tom de voz. Os campos existentes do Contexto serão reaproveitados, sem substituir as informações do atendimento real.
- Ao iniciar, a Luma pode explicar como ajudaria aquela empresa. Ao pedir **“simular atendimento”**, Poliana faz o papel do cliente e a Luma atende como a empresa escolhida. **“explicar solução”** retorna à apresentação. A escolha do papel só vale na sessão de demonstração autorizada.
- A Luma pode sugerir estratégias de vendas adequadas ao nicho, mas não inventa preços, condições ou fatos da empresa, nem promete resultados garantidos. Informações não fornecidas são tratadas como perguntas ou hipóteses explícitas.
- Cada início ou troca de empresa abre uma sessão nova; o histórico anterior nunca é fornecido à próxima demonstração. Encerrar desativa a sessão e cancela respostas ainda não enviadas.
- Só o celular autorizado entra na demonstração. Os demais contatos continuam no atendimento normal. As conversas simuladas não criam clientes, não movimentam o funil, não avisam atendentes e não entram nos resultados comerciais.
- Primeira entrega: mensagens de texto pelo WhatsApp. Áudios e anexos da demonstração não serão interpretados como texto nem enviados ao atendimento real; recebem uma orientação para continuar por escrito.
- Iniciar pela tela não envia uma mensagem: Poliana envia a primeira pelo WhatsApp. Compras, pagamentos, reservas e agendamentos permanecem apenas simulados.

## Contratos técnicos e execução

**Premissas:** TanStack Start e a autenticação atual; permissão administrativa conferida pelo servidor e por RLS através de `public.eh_admin()`. Nenhum novo conector, segredo ou login. O webhook atual continua exigindo a assinatura do provedor. O código executa no runtime de Workers.

**Armazenamento proposto:** novas tabelas em `public` para empresas, sessões com cópia do contexto e mensagens de demonstração. Nenhum dado pessoal em migration. GRANT e RLS na mesma migration; acesso de leitura e escrita de administradores, sem acesso anônimo. RPCs transacionais para ativar/encerrar, registrar entradas idempotentemente e reservar trabalho; operações de worker restritas a `service_role`. Uma sessão ativa por vez. Antes da aplicação, apresentar e obter autorização para o SQL exato; depois conferir o arquivo gerado e a estrutura apenas por leitura. Não alterar o schema existente nem os arquivos gerados manualmente.

**Contratos de aplicação:** `normalizarTelefone` interpreta o número local brasileiro, sem comparação por sufixo; `selecionarDemonstracao` requer sessão ativa, conexão e número autorizado. O encaminhamento das entradas ocorre antes de `registrarEntrada`, e deve preservar a decisão na reentrega de mensagens já registradas. `montarInstrucoesDemonstracao` tem apenas a capacidade de responder, sem ferramentas de atualização de contatos ou de transferência para humano.

| Etapa | Caminhos reais ou novos propostos | Aceite verificável |
|---|---|---|
| Fundação | `src/features/demonstracao/tipos.ts`, `regras.ts`, `instrucoes.ts`; estrutura aplicada pelo Lovable em `drizzle/migrations/` | Testes de normalização do celular informado; outros números e sessão inativa não entram; administradores autorizados, demais usuários negados; SQL e tipos gerados conferidos. |
| Atendimento isolado | `src/features/demonstracao/*.server.ts`; `src/features/mensageria/nucleo/webhook.server.ts`, `ciclo.server.ts` | Entrada duplicada não gera resposta duplicada; empresa e histórico fixados na sessão; nenhum cliente/funil criado; troca/encerramento impede envio pendente; falha do banco não vira sucesso; resposta de envio persistida e callbacks reconciliados em qualquer ordem. |
| Tela | `src/routes/app/demonstracoes.tsx`; `src/features/demonstracao/TelaDemonstracoes.tsx`; navegação em `src/features/plataforma/areas.ts` e `Layout.tsx` | Administrador cadastra, edita, seleciona, inicia, encerra e lê de volta; nome da empresa ativa sempre visível; validação e erros em português; conferência em duas larguras; metadados próprios da página. |
| Revisão e teste real | Testes próximos aos módulos e em `src/test/`; `docs/roteiro-teste-real.md` e seção Depois do remix no `CLAUDE.md` | Testes de isolamento, virada de dia e volume acima de 1.000 mensagens; revisão de tela e de permissões; teste por Poliana iniciando pelo próprio WhatsApp, com entrada, resposta e histórico lidos de volta; não declarar entrega sem verificar os callbacks do destino publicado. |

Fundação antecede as telas e o atendimento. Tela e atendimento podem ser construídos em paralelo depois dos contratos e dos tipos gerados. Toda aplicação de estrutura e todo envio externo ficam com a sessão principal e exigem a autorização prevista nas regras do projeto. A publicação também exige autorização; salvar código não atualiza automaticamente o site publicado.

## Estado

### Simulação na tela

Entregue a tela administrativa `/app/demonstracoes`: cadastro e seleção de empresas, conversas persistidas e alternância entre simular atendimento e explicar solução. Histórico independente do WhatsApp nas migrations 0002 e 0003, com permissões exatas conferidas. AI Gateway com SDK oficial e modelo aprovado `openai/gpt-6.1-sol`; contexto fixado ao iniciar a conversa, últimos 30 turnos respondidos do mesmo modo e reserva idempotente antes de inferência. Falhas não geram reenvio automático. A tela foi exercitada com empresa fictícia e resposta real, persistência após recarregar e largura de celular sem transbordamento. Integração da demonstração no WhatsApp permanece fora desta entrega.

Funcionamento e estrutura aprovados por Poliana em 25/11/2026. Fundação sem banco pronta e testada em `src/features/demonstracao/` (`tipos.ts`, `regras.ts`, `instrucoes.ts`). Estrutura aplicada em `drizzle/migrations/0000_luma_demonstracao_whatsapp.sql`, com tipos regenerados e quatro policies administrativas e treze RPCs conferidos por leitura. A revogação dos GRANTs automáticos excedentes foi autorizada e aplicada em `drizzle/migrations/0001_luma_demo_acessos_restritos.sql`: visitantes sem privilégios, empresas com CRUD administrativo, ajustes sem DELETE e sessões/mensagens apenas para leitura administrativa, mantendo o acesso do motor. Permissões e RLS conferidos no banco por leitura. Testes isolados em `src/test/banco/demonstracao.test.ts` cobrem permissões exatas, sessão única, deduplicação, cancelamento e status. Depois: encaminhamento no webhook (`aplicarEventos`), etapa da demonstração no motor (`rodarCiclo`, com a pendência da demonstração na renovação do toque), tela **Demonstrações** e teste real. A demonstração ainda não está disponível.

Limites conhecidos: a mensagem que chegar do provedor sem o telefone (só com identificador interno) não entra na demonstração; o custo de IA das respostas da demonstração não entra no Dashboard.
