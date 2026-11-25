# Webhook Zernio
- [x] Preservar diagnóstico seguro na criação e atualização do webhook.
- [x] Exibir o diagnóstico na Configuração e no onboarding.
- [x] Verificar testes e revisão local (256 testes; Configuração autenticada em duas larguras, sem alterar a conexão).
- [ ] Identificar e corrigir a recusa real — depende de nova tentativa pela tela após a entrega do diagnóstico.

# Demonstração da Luma pelo WhatsApp
- [x] Definir o canal: WhatsApp já conectado, com Poliana conversando do próprio celular.
- [x] Definir a escolha da empresa antes da reunião, uma demonstração por vez.
- [x] Identificar o celular autorizado — número recebido; interpretar como Brasil (+55), DDD 16, sem fixá-lo no código ou incluí-lo em migration.
- [x] Organizar funcionamento e critérios de aceite em `docs/spec-demonstracao-whatsapp.md`.
- [ ] Fechar o funcionamento proposto — aguarda o “ok” de Poliana para a etapa de perguntas, conforme as regras do projeto.
- [ ] Apresentar e obter autorização para o SQL exato da estrutura necessária, antes de aplicar qualquer migration.
- [ ] Implementar a demonstração separada do atendimento real, com explicação da solução e simulação de atendimento, sem misturar informações entre empresas — depende do fechamento das perguntas e da estrutura aprovada.
- [ ] Verificar isolamento e uma conversa real de teste pelo WhatsApp — depende da implementação e do teste por Poliana.