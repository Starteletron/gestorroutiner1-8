# Botão de cancelar NF-e ao lado do selo "Emitida/Sandbox"

## O que muda para o usuário

Na área de Pedidos (Financeiro), sempre que um pedido aparecer com o selo verde "Emitida" ou "Emitida/Sandbox", passa a existir logo ao lado um botão vermelho "Cancelar NF". Ao clicar, abre um diálogo pedindo a justificativa do cancelamento (mínimo 15 e máximo 255 caracteres, exigência da SEFAZ). Confirmando, a nota é cancelada na Spedy/SEFAZ, o pedido é atualizado e uma mensagem de sucesso mostra o protocolo.

O botão só aparece quando existe uma nota autorizada localizada no sistema (registro em `fiscal_invoices`). Notas apenas registradas manualmente, sem vínculo com a Spedy, continuam sem o botão.

## Detalhes técnicos

Arquivo principal: `src/components/app/financeiro/PedidosSiteTab.tsx`.

1. Expor o id da nota no grupo
   - Em `pdvSaleGroups`, adicionar `fiscal_invoice_id: invoiceFromFiscal?.id ?? null` e `fiscal_invoice_status: invStatus` ao objeto retornado, e declarar os campos em `OrderGroup`.
   - A consulta em `fiscal_invoices` já traz `id`, então não há mudança de query nem de banco.

2. Botão ao lado do selo de status
   - O selo é montado por `getStatusConfig` e renderizado na listagem (~linha 757) e no cabeçalho do pedido expandido (~linha 1031). Adicionar, imediatamente após o badge, um botão vermelho compacto (variante destrutiva, estilo flat como o restante da tela) visível quando `group.status === "nf_emitida" && group.fiscal_invoice_id`.
   - Na listagem, o clique não deve expandir a linha (`stopPropagation`).

3. Diálogo de cancelamento
   - Reaproveitar o mesmo fluxo já usado em `NotasFiscaisTab.tsx`: `supabase.functions.invoke("spedy-cancel-invoice", { body: { invoice_id, justification } })`, com validação de 15–255 caracteres, tratamento do erro vindo do `context` e toast de sucesso com protocolo.
   - Extrair/duplicar esse diálogo como componente local `CancelarNotaDialog` dentro de `PedidosSiteTab.tsx`, mantendo o visual flat (Dialog centralizado, sem sombra/arredondamento).

4. Atualização após cancelar
   - Invalidar as queries `financeiro-pdv-invoice-status`, `financeiro-pedidos-site` e `financeiro-pedidos-site-cancelados` para o pedido voltar ao estado correto na lista.

Sem alterações de banco de dados nem na edge function `spedy-cancel-invoice`, que já valida status autorizado, justificativa e registra auditoria em `spedy_integration_logs`.
