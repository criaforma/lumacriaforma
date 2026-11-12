# Diagnóstico do cadastro do webhook da Zernio

Preservar o status HTTP e um motivo seguro da recusa no cadastro automático, sem expor API Key, segredo de assinatura ou resposta completa do provedor.

## Entrega
- Identificar se a falha ocorreu ao listar, criar ou atualizar o webhook.
- Manter a assinatura obrigatória e o envio automático da URL e do segredo.
- Mostrar o diagnóstico seguro no aviso existente e registrar a mesma informação no servidor.
- Não alterar banco nem credenciais, nem repetir o cadastro real sem ação do usuário pela tela.

## Detalhes técnicos
- Usar motivos previamente permitidos e mensagens fixas em português; respostas desconhecidas recebem motivo genérico e status HTTP.
- Cobrir recusas e proteção contra vazamento nos testes existentes da Zernio e da configuração.
- Verificar que POST e PUT continuam enviando URL e segredo juntos.

## Próxima etapa
Após a mudança, repetir a conexão pela tela para obter o erro real; corrigir a causa comprovada, sem atribuir uma causa por suposição.