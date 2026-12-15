# Notas em processamento e sincronização com o Portal Nacional

## O problema

Quando a prefeitura demora ("município processando..."), a nota é gravada no sistema com situação de processamento, mas a tela de Notas Fiscais só lista as notas com situação **autorizada** e as **canceladas**. Resultado: a nota some da tela e só reaparece quando alguém consulta o status manualmente e ela vira autorizada — mesmo já estando emitida no Portal Nacional.

## O que será feito

1. **Bloco "Em processamento"** na aba de Notas Fiscais
   - Mostra as notas em fila/processando/rejeitadas da competência, em amarelo (processando) e vermelho (rejeitada), com número, tomador, valor, mensagem da prefeitura e horário.
   - Botão "Atualizar status" em cada nota, usando a consulta que já existe.
   - Atualização automática a cada 30 segundos enquanto existir nota em processamento, para a nota migrar sozinha para o bloco verde ao ser autorizada.

2. **Botão "Sincronizar com a Spedy / Portal Nacional"**
   - Busca na Spedy todas as NFS-e da empresa no período da competência selecionada e atualiza o sistema: notas que já estavam aqui têm situação, número, série, data, PDF e XML atualizados; notas emitidas fora do sistema (ou perdidas por falha de gravação) são criadas no sistema.
   - Ao final mostra um resumo: quantas foram atualizadas, quantas foram importadas e quantas continuam em processamento.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: nova ação `sync-invoices` que pagina `GET /v1/service-invoices` com `effectiveDateStart`/`effectiveDateEnd` (mês da competência) e faz upsert em `fiscal_invoices` por `spedy_invoice_id` (fallback: `integration_id`), preenchendo `status`, `invoice_number`, `series`, `amount`, dados do tomador, `processing_status/message`, `authorized_at`, `canceled_at`, `pdf_url`, `xml_url`. Sem alterar cálculos de tributos nem a emissão.
- `src/hooks/useServiceInvoices.ts`: `syncInvoices` (mutation) e query `pending-service-invoices` (status fora de authorized/canceled) com `refetchInterval` condicional.
- `src/components/app/fiscal/UnsolicitedInvoicesTab.tsx`: bloco "Em processamento", botão de sincronizar no cabeçalho e invalidação das listas após sincronizar.
- Notas importadas de fora recebem `origin_type: "sincronizada"` para ficarem distinguíveis das emitidas pelo sistema.
