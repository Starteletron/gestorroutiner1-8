# Vendas de serviço: lançamento no financeiro e emissão de NFS-e

Dois problemas confirmados na base e no código:

1. A venda do Lava-Jato é gravada em `sales` (existe a venda de R$ 20,00 de 02/09), mas nada é criado em `company_financial_transactions` — não há gatilho no banco nem código que gere a receita. Por isso "Lançamentos" fica vazio.
2. Na aba Pedidos, o diálogo "Selecione o Tipo de Documento Fiscal" só oferece NFC-e e NF-e. A NFS-e já existe no sistema (catálogo de serviços, configurações, `EmitServiceInvoiceDialog` e a função `emit-spedy-service-invoice`), mas não está ligada ao pedido.

## O que será feito

### 1. Receita automática no financeiro
- Ao registrar o pagamento de uma ordem de Lava-Jato (e de vendas de serviço em geral), criar o lançamento de receita em `company_financial_transactions` com: valor, descrição do serviço/cliente, data de pagamento, forma de pagamento, status pago (ou a receber, quando fiado, com vencimento), `origem`/`reference_type`/`reference_id` apontando para a venda.
- Fiado gera lançamento a receber com a data prevista informada; comprovante anexado é vinculado ao lançamento.
- Evitar duplicidade: um lançamento por venda (checagem por `reference_id`).
- Backfill das vendas de serviço já existentes que ainda não têm lançamento.

### 2. Tratativa de pedido de serviço
- Marcar o pedido/venda como "serviço" quando os itens vierem do catálogo de serviços (`service_catalog`) ou a venda for do Lava-Jato.
- No pedido de serviço, o diálogo de documento fiscal passa a oferecer **NFS-e** (e esconde NFC-e/NF-e, já que serviço não é operação de mercadoria). Em pedidos mistos, as opções aparecem conforme os itens.
- Escolher NFS-e abre o fluxo de nota de serviço já existente, pré-preenchido com tomador, descrição, valor e itens do pedido, emitindo pela função `emit-spedy-service-invoice`.
- O pedido passa a exibir status/número/link da NFS-e emitida no lugar dos campos de DANFE, e o cancelamento usa a rota de service-invoices.
- Cenário fiscal, CFOP, ICMS/PIS/COFINS e "Emitir NF-e" ficam ocultos em pedidos de serviço; no lugar entram os dados da NFS-e (código do serviço, ISS, tributação).

## Detalhes técnicos
- Identificação do serviço: vincular `sale_items` ao catálogo (nova coluna `service_catalog_id`) e/ou `sales.tipo_venda in ('lava-jato','servico')`; migração para a coluna e backfill dos itens do Lava-Jato.
- Novo helper compartilhado (ex.: `src/lib/sales-to-financeiro.ts`) usado por `useLavaJato.registrarPagamento` e pelas vendas de serviço do PDV.
- `PedidosSiteTab.tsx`: opções do diálogo derivadas do tipo do pedido; branch de NFS-e reusando `EmitServiceInvoiceDialog` + `useServiceInvoices`.
- Sem alteração nas regras atuais de NF-e/NFC-e de mercadoria.
