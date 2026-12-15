# Parcelamentos no mesmo padrão das abas de impostos

Hoje a aba Parcelamentos é uma lista de contratos em accordion com cronograma de bolinhas, e os anexos aparecem numa tabela secundária com um único botão "Informar Pagamento" que só marca uma flag — sem data, sem anexo de comprovante e sem observações. As demais abas de impostos (DAS, FGTS, INSS, IRRF, TVI) já têm cartões de resumo, tabela de guias com vencimento, situação, guia, comprovante e o diálogo completo de "Informar pagamento".

## O que será feito

### 1. Cabeçalho no padrão das abas de impostos
- Cartões de resumo iguais aos das outras abas: **Guias em aberto**, **Valor em aberto**, além de **Parcela mensal** e **Saldo devedor**.
- Filtros no topo: ano e situação (Todas / Pendências / Em dia / Pagas).
- Botão de exportar PDF mantido.

### 2. Tabela de parcelas no padrão dos impostos
Cada contrato continua expansível, mas por dentro passa a ter a mesma tabela das abas de impostos:

- Colunas: **Parcela / Competência**, **Vencimento** (com "vence em X dias" / "vencida há X dias"), **Valor**, **Situação** (Em aberto / Vencida / Informado / Pago), **Guia**, **Comprovante** e **Ações**.
- Botão **Informar pagamento** em cada parcela, abrindo o mesmo diálogo usado nos impostos: data do pagamento, comprovante (upload de arquivo ou link) e observações. Ao confirmar, grava o comprovante e a data na parcela e abre a solicitação para o escritório (categoria `guia_paga`), como já acontece nos impostos.
- Quando já houver comprovante, botão verde "Ver comprovante" e a ação passa a ser "Atualizar comprovante".
- Guias e comprovantes do bucket privado continuam abrindo por URL assinada.
- Versão em cartões no celular, igual à das abas de impostos.

### 3. Parcelas reais, não só o contador
- A lista de parcelas passa a usar `installment_payments` (número da parcela, vencimento, valor, status, comprovante) quando existirem registros, casando com o documento/guia da mesma competência.
- Quando não houver registros de parcela, o cronograma continua sendo calculado por `data_inicio` + `dia_vencimento` + `parcelas_pagas`, como hoje.
- O cronograma de bolinhas é substituído por uma barra de progresso enxuta acima da tabela (X de Y parcelas pagas).

## Detalhes técnicos

- Novo componente `src/components/cliente/installments/InstallmentPaymentsTable.tsx`, espelhando a tabela e o diálogo de `ClientTaxesView.tsx`, reaproveitando `FileUploadButton` (bucket `company-documents`, subpasta `comprovantes/parcelamentos`) e o `MediaViewer`.
- `InstallmentAttachments.tsx` é substituído por essa tabela dentro de `ClientInstallmentsView.tsx`; o carregamento e assinatura de URLs de `installment_documents` é mantido e passa a ser mesclado com as linhas de `installment_payments`.
- Ao informar pagamento: grava `data_pagamento`, `comprovante_url` e status em `installment_payments` quando a parcela existir; caso contrário grava em `installment_documents` (`data_pagamento`, `comprovante_url`, `client_informed_payment`). Em seguida cria a `client_requests` com protocolo, como hoje.
- Sem mudança de schema; apenas leitura/gravação nas colunas já existentes.
