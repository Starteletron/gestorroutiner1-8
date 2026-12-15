# Emissão de NFS-e direto pelo sistema (Spedy)

## Situação atual (verificada)

- A integração Spedy já existe para NF-e/NFC-e: `emit-spedy-product-invoice` (payload completo, polling, PDF/XML, logs), `spedy-cancel-invoice`, `spedy-webhook`, `sync-spedy-invoices`.
- A NFS-e hoje é apenas um formulário simples em `EmitirNotaTab.tsx` que chama o proxy genérico `spedy-api` (`POST /service-invoices`), sem polling, sem PDF/XML, sem webhook, sem cancelamento e sem configuração municipal.
- A tabela `fiscal_invoices` já tem os campos de serviço (`iss_amount`, `iss_rate`, `iss_withheld`, `invoice_type`, `pdf_url`, `xml_url`).
- `fiscal_settings` já tem `default_city_service_code`, `default_federal_service_code`, `default_iss_rate`, `default_taxation_type` (usados só nesse formulário simples).

## O que a API da Spedy exige (estudo)

- Endpoint: `POST /v1/service-invoices`. Emissão **assíncrona** — o 2xx só confirma o aceite; o resultado chega por webhook ou consulta.
- Obrigatórios pelo schema: `description` (discriminação) e `total.invoiceAmount`. Na prática as prefeituras exigem também `federalServiceCode` (LC 116), `cityServiceCode` e/ou `cnaeCode`.
- Bloco `total`: `issBaseTax`, `issRate`, `issAmount`, deduções, descontos, e retenções (`issWithheld`, `irWithheld`, `pisWithheld`, `cofinsWithheld`, `inssWithheld`, `csllWithheld`) com as respectivas alíquotas/valores.
- `taxationType`: tributado no município, fora do município, isento, imune, suspenso, exportação, não incidência.
- `taxLocation` (competência do ISS) x `location` (cidade da prestação, com código IBGE).
- `rpsNumber`/`rpsSeries`/`batchNumber` variam por provedor (RPS tradicional ou DPS do Ambiente Nacional).
- Configuração por empresa (bloco `serviceInvoice`): `issueType` (`annfs` | `website` | `alt`), `userName`, `password`, `authNumber` (Sigep/Softplan).
- Municípios suportados: `GET /v1/service-invoices/cities` (retorna provedor e regimes).
- Operações: `GET /{id}`, `/{id}/pdf`, `/{id}/xml`, `/{id}/check-status`, `/{id}/resend-email`. **Não existe carta de correção nem inutilização** — correção = cancelar e reemitir.

## Entrega planejada

### 1. Banco de dados
- Nova tabela `service_catalog` por empresa: nome, descrição padrão, `federal_service_code` (LC 116), `city_service_code`, `cnae_code`, `nbs_code`, alíquota de ISS, `taxation_type`, retenções padrão, valor sugerido, ativo. Com GRANTs, RLS por `can_access_company` e timestamps.
- Nova tabela `service_invoice_settings` por empresa: `issue_type`, usuário/senha do provedor (criptografados via funções existentes de encrypt), `auth_number`, série e próximo número de RPS, cidade/provedor detectado, `tax_location` padrão, envio automático de e-mail.
- `fiscal_invoices`: campos complementares de serviço (`service_code`, `city_service_code`, `cnae_code`, `taxation_type`, `rps_number`, `rps_series`, `iss_base`, retenções, `origin_type`, `origin_id`) para rastrear a origem (venda, ordem de lava-jato, cotação ou avulsa).

### 2. Edge function dedicada `emit-spedy-service-invoice`
Espelhando a maturidade da de produto:
- Monta o payload completo (`receiver` com endereço/IBGE, `total` com ISS e retenções, `taxationType`, `taxLocation`, `location`, RPS, `cnaeCode`).
- `integrationId` idempotente, validação de campos obrigatórios com mensagens claras em português.
- Polling curto do status, download de PDF (DANFSE) e XML para o storage, gravação em `fiscal_invoices` e log de erro no payload.
- Ações auxiliares: `check-status`, `resend-email` e listagem de municípios suportados.
- Cancelamento: estender `spedy-cancel-invoice` para o caminho `/service-invoices/{id}/cancel`.
- Webhook: estender `spedy-webhook` e `sync-spedy-invoices` para reconhecer o modelo `serviceInvoice`.

### 3. Configuração fiscal (interno e cliente)
- Nova aba "NFS-e" na configuração fiscal da empresa: consulta de município suportado, provedor, `issueType`, credenciais do provedor, série/número de RPS, códigos padrão (LC 116, municipal, CNAE), alíquota de ISS, tipo de tributação e local de apuração.
- Tela de cadastro de serviços (CRUD do `service_catalog`), com os códigos e tributação por serviço.

### 4. Emissão
Diálogo único de emissão de NFS-e, reutilizado nos quatro pontos:
- **Avulsa**: em Financeiro > Emitir Nota (substitui o formulário atual pelo novo, completo).
- **Venda/pedido de serviço**: botão "Emitir NFS-e" no pedido/venda, pré-preenchendo tomador e itens de serviço.
- **Lava-Jato**: botão "Emitir NFS-e" na ordem finalizada, usando o serviço do catálogo vinculado.
- **Cotação aprovada**: botão de emissão a partir da cotação de serviço.

O diálogo permite escolher o serviço do catálogo, ajustar valor, deduções, descontos, retenções e discriminação; mostra o cálculo do ISS antes de enviar.

### 5. Acompanhamento
- Listagem de NFS-e com status ao vivo (realtime), download de PDF/XML, reenvio de e-mail, "consultar na prefeitura" (check-status) e cancelamento com justificativa.
- Mesma experiência disponível na área do cliente, restrita às empresas dele.

## Observações técnicas
- Segredos do provedor municipal ficam criptografados no banco (mesma abordagem já usada para a senha do certificado), nunca expostos no frontend.
- Toda a chamada à Spedy continua saindo apenas de edge functions com a API key resolvida por empresa (`resolveSpedyAuth`).
- Sandbox/produção seguem o `environment` já configurado em `fiscal_settings`.
