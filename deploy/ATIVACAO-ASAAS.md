# Ativação da cobrança automática da taxa (Asaas) — passo a passo pós-Junta

Preparado em 30/12/2026 e aprovado pelo Eudes: deixar tudo pronto e **ligar a
chave só depois que a Junta aprovar** a alteração e a **nova conta Asaas**
existir já como G.R.I Empreendimentos Imobiliários (a conta antiga foi
encerrada, protocolo 2274303 — não reativar). Sem chave no servidor, o portal
não cobra automático: vale o modo seguro (Pix manual do painel ou direto para
a moderação).

Como funciona quando ligado: corretor/imobiliária publica → portal cria a
cobrança Pix de R$ 9,90 no Asaas → mostra QR Code + copia e cola → pagou, o
Asaas avisa o portal pelo webhook → pagamento confirmado sozinho (sem
comprovante) → anúncio vai para a **moderação** → aprovado, entra na vitrine.
Cobrança vencida expira sem liberar; o corretor gera outra em "Meus anúncios".
O botão "Já paguei — verificar pagamento" confere direto no Asaas se o
webhook atrasar. Confirmar/isentar na mão continua no painel (reserva).

## No dia da ativação (só chave + webhook)

1. **Abrir a conta Asaas** da G.R.I (CNPJ atualizado após a Junta) e concluir
   a aprovação da conta. Cadastrar a chave Pix da conta (EVP) se o Asaas pedir
   para gerar QR Pix.
2. **Gerar a chave de API de produção**: Asaas → Integrações → Chaves de API.
   A chave aparece uma única vez — copiar direto para o `.env` do servidor,
   nunca para chat/GitHub/prints.
3. **Criar o webhook**: Asaas → Integrações → Webhooks → novo webhook:
   - URL: `https://portalreidoimovel.com.br/api/webhooks/asaas`
   - Eventos: `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`,
     `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`
   - Token de autenticação: gerar um token longo (32+ caracteres, sem espaços,
     diferente da chave de API) — é o mesmo valor que vai no `.env`.
4. **Preencher o `.env` no servidor** (`/opt/portal-grupo-reis/.env`, permissão
   restrita ao usuário do serviço):
   ```
   ASAAS_API_KEY=<chave de produção>
   ASAAS_WEBHOOK_TOKEN=<token do webhook>
   ASAAS_ENV=producao
   ```
   Reiniciar o serviço: `sudo systemctl restart portal-grupo-reis`.
5. **Teste real de R$ 9,90**: cadastrar um corretor de teste (CRECI + CPF),
   publicar um anúncio, pagar o Pix de verdade e conferir: pagamento vira
   "confirmado" sozinho, anúncio cai na moderação, aprovar e ver na vitrine.
   Depois apagar o anúncio de teste. Conferir também no Asaas se a cobrança
   consta recebida e o valor líquido (taxa do Asaas por Pix recebido).
6. Se algo falhar no teste: tirar `ASAAS_API_KEY` do `.env` e reiniciar —
   volta o modo seguro na hora, sem perder anúncios.

## Observações

- `ASAAS_ENV=sandbox` (padrão sem a variável) aponta para
  `https://api-sandbox.asaas.com/v3`; produção é `https://api.asaas.com/v3`.
  Chave de sandbox não funciona em produção e vice-versa.
- Corretor/imobiliária informa CPF/CNPJ no cadastro (o Asaas exige para criar
  o pagador). Conta antiga sem documento informa em "Meus anúncios" ao gerar
  a cobrança. O documento fica só no banco do servidor e não é exibido.
- Webhook duplicado não confirma duas vezes (id do evento guardado); valor
  divergente da taxa não confirma e gera alerta no painel.
- Testes locais sem conta real: `npm test` (Asaas simulado em
  `testes/cobranca-asaas.test.js`).
