# Tornar visíveis as NFS-e canceladas

## Problema
Hoje a aba "Notas Fiscais" lista apenas NFS-e com `status = "authorized"`. Após o cancelamento, a nota some da tela, então o usuário não tem como saber se ela foi cancelada ou acompanhar o processamento assíncrono.

## Solução
Criar uma seção separada para NFS-e canceladas na mesma aba, mantendo o histórico visível e auditável.

### 1. Buscar notas canceladas
- Adicionar uma segunda consulta React Query em `UnsolicitedInvoicesTab.tsx` filtrando `fiscal_invoices` por:
  - `company_id`
  - `invoice_type = "serviceInvoice"`
  - `status = "canceled"`
  - competência baseada em `issued_on`
- Campos selecionados: `id, invoice_number, series, amount, receiver_name, description, issued_on, canceled_at, cancel_justification, pdf_url, xml_url, processing_status, processing_message`.

### 2. Renderizar seção "NFS-e canceladas"
- Inserir abaixo da seção "NFS-e autorizadas" um bloco similar, com:
  - Ícone e cor distintivos (`Ban`, tom vermelho/cinza).
  - Badge "Cancelada".
  - Número, tomador, data de emissão e valor.
  - Quando disponível: data do cancelamento e justificativa.
  - Links para PDF/XML (se ainda existirem).
  - Botão "Reemitir" que abre o diálogo de emissão com os mesmos dados da nota cancelada (pré-preenchimento).

### 3. Acompanhar processamento assíncrono
- Na seção de canceladas, exibir `processing_status` / `processing_message` quando o status não for ainda definitivo.
- Adicionar botão "Atualizar status" que chama a action `check-status` da edge function para a nota selecionada.

### 4. UX da lista autorizada
- Manter o filtro `status = "authorized"` na seção superior, garantindo que notas canceladas não fiquem lá.
- Adicionar contador de canceladas no título da nova seção.

## Arquivos envolvidos
- `src/components/app/fiscal/UnsolicitedInvoicesTab.tsx`
- `src/hooks/useServiceInvoices.ts` (já expõe `cancelInvoice`; reutilizar `checkStatus` se existir ou adicionar mutation de reemissão)
- `src/components/fiscal/EmitServiceInvoiceDialog.tsx` (receber pré-preenchimento de nota cancelada)

## Critérios de aceitação
- Notas canceladas continuam visíveis na competência em que foram emitidas.
- Usuário consegue diferenciar visualmente autorizada vs. cancelada.
- Justificativa e data do cancelamento aparecem quando preenchidas.
- Reemissão a partir de uma nota cancelada é possível em um clique.
