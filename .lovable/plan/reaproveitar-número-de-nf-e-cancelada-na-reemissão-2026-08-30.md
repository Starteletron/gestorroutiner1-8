# Reaproveitar número de NF-e cancelada na reemissão

## Objetivo
Quando uma nota for cancelada e o usuário for emitir novamente para o mesmo pedido, oferecer a opção de **reutilizar o número/série da nota cancelada** (permitido pela SEFAZ, já que a numeração cancelada fica livre) ou **emitir com o próximo número da sequência**.

## Estado atual (confirmado)
- O número da NF-e vem de `fiscal_settings.nfe_proximo_numero` (série `nfe_serie`), com incremento automático após autorização (`emit-spedy-product-invoice/index.ts` ~linhas 1318 e 1648).
- O cancelamento grava em `fiscal_invoices`: `status = canceled`, `invoice_number`, `series`, `cancel_protocol` (`spedy-cancel-invoice/index.ts`).
- Hoje, ao reemitir, sempre é usado o próximo número — o número cancelado se perde.

## Mudanças

### 1. Frontend — `PedidosSiteTab.tsx` (área de emissão do pedido)
- Ao abrir a emissão de um pedido, buscar em `fiscal_invoices` a última nota **cancelada** vinculada ao pedido (por `integration_id`/`sale_number` + `company_id`), trazendo `invoice_number` e `series`.
- Se existir nota cancelada, exibir um seletor (estilo flat, card centralizado/coerente com o padrão atual):
  - **Reutilizar número cancelado Nº X / série Y** (opção padrão)
  - **Usar próximo número da sequência**
- Se não houver nota cancelada, nada muda — emissão segue com o próximo número, sem opção extra.

### 2. Edge function — `emit-spedy-product-invoice/index.ts`
- Aceitar no payload/overrides:
  - `reuseCanceledNumber: boolean`
  - `canceledInvoiceNumber` / `canceledInvoiceSeries` (ou buscar server-side pela nota cancelada do pedido — preferível, para não confiar no cliente)
- Quando `reuseCanceledNumber = true` e existir nota cancelada para o pedido:
  - `fiscalNumber`/`fiscalSeries` = número/série da nota cancelada.
  - **Não incrementar** `nfe_proximo_numero` (o número reutilizado já foi consumido da sequência).
  - Se o número cancelado for **maior ou igual** ao `nfe_proximo_numero` atual, alinhar `nfe_proximo_numero = numeroCancelado + 1` para não reutilizar número já autorizado.
- Quando `false` (ou sem nota cancelada): comportamento atual inalterado.
- Validação: só permitir reutilizar número cujo registro em `fiscal_invoices` esteja com `status = canceled`; caso contrário, retornar 400 com mensagem clara.

### 3. Registro
- O novo registro em `fiscal_invoices` da reemissão manterá `invoice_number`/`series` reutilizados, com histórico em `fiscal_invoice_events` preservado (cancelamento e nova autorização ficam auditáveis).

## Validação
- `deno check` na edge function e `tsgo --noEmit` no app.
- Teste manual no fluxo: emitir → cancelar → reemitir escolhendo cada opção, conferindo número na nota e o incremento da sequência.
