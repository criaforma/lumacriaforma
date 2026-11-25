# Webhook Zernio
- [x] Preservar diagnóstico seguro na criação e atualização do webhook.
- [x] Exibir o diagnóstico na Configuração e no onboarding.
- [x] Verificar testes e revisão local (256 testes; Configuração autenticada em duas larguras, sem alterar a conexão).
- [ ] Identificar e corrigir a recusa real — depende de nova tentativa pela tela após a entrega do diagnóstico.

# Demonstração da Luma pelo WhatsApp
- [x] Simulação na tela: AI Gateway, cadastro de empresas, modos simular/explicar e histórico salvo; conferida autenticada com resposta real, recarga, desktop e celular. 74 testes passaram. Dados fictícios removidos pela tela.
- [x] Remover permissões automáticas extras do histórico da tela — autorizado por Poliana; migration 0003 aplicada e privilégios exatos conferidos.
- [x] Definir o canal: WhatsApp já conectado, com Poliana conversando do próprio celular.
- [x] Definir a escolha da empresa antes da reunião, uma demonstração por vez.
- [x] Identificar o celular autorizado — número recebido; interpretar como Brasil (+55), DDD 16, sem fixá-lo no código ou incluí-lo em migration.
- [x] Organizar funcionamento e critérios de aceite em `docs/spec-demonstracao-whatsapp.md`.
- [x] Fechar o funcionamento proposto — “ok” de Poliana recebido.
- [x] Fundação sem banco: celular autorizado, troca de papel e instruções da Luma (`src/features/demonstracao/`), com testes.
- [x] Aplicar a estrutura do banco — autorizado por Poliana; `drizzle/migrations/0000_luma_demonstracao_whatsapp.sql` aplicada, tipos gerados e RLS/RPCs conferidos por leitura.
- [x] Restringir GRANTs automáticos do ambiente nas quatro tabelas novas — autorização recebida; `0001_luma_demo_acessos_restritos.sql` aplicada e permissões exatas conferidas no banco por leitura.
- [x] Concluir confirmação do celular, escolha/ativação em Demonstrações e processamento com Cérebro; IA da tela preservada. Testes isolados e tela autenticada: celular salvo, empresa fictícia ativada, recarga e encerramento conferidos, sem envio real; empresa fictícia removida.
- [x] Proteger a reserva de respostas do WhatsApp contra repetição automática após interrupção — autorizado por Poliana; migration 0004 aplicada e função/permissões conferidas por leitura.
- [x] Preparar consultas administrativas de sessão/mensagens e cadastro validado do celular; 13 testes passaram, sem gravar dados reais.
- [x] Verificar isolamento, reserva sem repetição, Cérebro sem ferramentas e callbacks nas duas ordens com testes isolados.
- [ ] Publicar com autorização e verificar uma conversa real de teste pelo WhatsApp — depende da publicação e de mensagem enviada por Poliana do celular autorizado. Demonstração deixada encerrada.