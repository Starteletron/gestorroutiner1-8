# Emissão de NFS-e em lote

## Situação atual

Em Financeiro → Pedidos, a barra de seleção abre o diálogo "Emitir nota fiscal em lote", que só trabalha com NF-e / NFC-e. Como os pedidos do Lava-Jato são vendas de serviço (`is_service_sale`), eles entram nessa lista e aparecem sempre bloqueados: "Pedido sem cenário fiscal definido" e "Lavagem de Carro: NCM não informado" — exatamente o print enviado. A emissão de NFS-e hoje só existe pedido a pedido, pelo diálogo de serviço.

## O que será feito

### 1. Separar serviço de mercadoria na seleção

A barra de lote passa a reconhecer o tipo dos pedidos selecionados:

- seleção só de serviços → botão "Emitir NFS-e em lote";
- seleção só de mercadorias → botão atual "Emitir NF em lote" (sem mudanças);
- seleção mista → aviso de que serviço e mercadoria são emitidos separadamente, com atalho para emitir cada grupo na sequência.

O diálogo de NF-e deixa de receber pedidos de serviço, então os alertas de NCM/cenário somem dele.

### 2. Novo diálogo "Emitir NFS-e em lote"

Espelha o diálogo de NF-e em lote, mas com os campos da nota de serviço:

- Cabeçalho com o ambiente (Homologação/Produção) e o total selecionado.
- Seleção de um **serviço do catálogo** para aplicar a todos os pedidos, já pré-selecionado com o padrão da empresa; cada pedido pode ter o serviço trocado individualmente quando o item da venda estiver vinculado a um serviço do catálogo (nesse caso vem preenchido automaticamente).
- Códigos LC 116, código do município, CNAE, ISS e retenções carregados do serviço/das configurações de NFS-e da empresa (mesmas regras da emissão avulsa).
- Lista dos pedidos com tomador, valor e as pendências reais de NFS-e antes de emitir: sem código de serviço, sem alíquota de ISS, tomador sem documento/endereço obrigatório, configuração de NFS-e ausente.
- Contador "X de Y pedidos prontos para emissão" e botão que emite apenas os prontos.

### 3. Emissão sequencial com resultado por pedido

- Os pedidos são emitidos um a um (nunca em paralelo), com status por linha: aguardando, enviando, autorizada, processando no município, rejeitada.
- Cada pedido emitido grava a nota vinculada à venda (mesmo caminho da emissão avulsa) e atualiza o status do pedido, de forma que um reenvio não duplica a nota.
- Erros de um pedido não interrompem os demais; ao final aparece o resumo com quantas foram autorizadas, quantas ficaram em processamento e quantas falharam, com o motivo retornado pelo município/Spedy.
- Ao fechar, a lista de pedidos e as notas emitidas são atualizadas.

## Detalhes técnicos

- Novo componente `src/components/app/financeiro/BatchEmitServiceInvoiceDialog.tsx`, modelado em `BatchEmitInvoiceDialog.tsx`, usando `useServiceCatalog`, `useServiceInvoiceSettings` e `useServiceInvoiceEmission` (`emit` sequencial por pedido, `origin_type` de venda + `origin_id` do pedido para idempotência).
- `src/components/app/financeiro/PedidosSiteTab.tsx`: `canEmitInvoice` continua igual; a barra passa a derivar `serviceBatchOrders` / `productBatchOrders` a partir de `is_service_sale` e escolher qual diálogo abrir; `batchOrders` enviados ao diálogo de NF-e passam a excluir vendas de serviço.
- Nenhuma mudança de schema; a emissão continua pela Edge Function de NFS-e existente. A emissão real depende da API Key Spedy configurada na empresa.
