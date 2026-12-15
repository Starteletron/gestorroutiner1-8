# Fiado: venda a receber, entrada parcial e baixas em Contas a Receber

Hoje, ao escolher "Fiado" no aplicativo do Lava-Jato, a ordem é marcada como paga (aparece "pago" verde no histórico) e não existe nenhum lugar para controlar o recebimento. Contas a Receber lista apenas notas de expedição do armazém, então vendas fiadas não aparecem.

## O que muda

### 1. No aplicativo (tela de pagamento)
- Ao selecionar Fiado:
  - continua obrigatório informar a data prevista de pagamento;
  - nova opção "Recebeu parte agora?" com campo de valor da entrada, forma de pagamento da entrada (dinheiro, PIX, cartão etc.) e comprovante opcional (foto ou anexo);
  - validação: entrada não pode ser maior que o total; se a entrada cobrir o total, a venda é tratada como quitada.
- Após confirmar, a ordem fica com situação **Fiado — a receber** ou **Fiado — parcial (R$ X de R$ Y)**, nunca "pago", enquanto houver saldo.

### 2. Histórico e fila do Lava-Jato
- A coluna Total deixa de mostrar "pago" para fiado em aberto: mostra "a receber" (âmbar) ou "parcial" com o valor já recebido, e só mostra "pago" quando quitado.

### 3. Financeiro
- Venda fiada gera um lançamento de receita **pendente** com vencimento na data prevista, categoria automática (Receita de Serviço/Venda) e código de lançamento, como já ocorre hoje.
- A entrada recebida no ato gera um lançamento **pago** separado, com data de hoje, forma de pagamento e comprovante, e o lançamento pendente passa a refletir apenas o saldo em aberto.
- Cada baixa posterior repete a mesma regra: novo lançamento pago pelo valor recebido e redução do saldo pendente. Quando o saldo zera, o lançamento pendente é encerrado como pago.

### 4. Contas a Receber
- A aba passa a ter duas origens: notas de expedição (atual) e **vendas fiadas** (Lava-Jato/PDV).
- Cada venda fiada mostra cliente, ordem/venda, vencimento, total, recebido, saldo e alerta de vencido.
- Botão **Registrar baixa** por venda: valor recebido (padrão = saldo), data, forma de pagamento e comprovante opcional. Baixas parciais são aceitas e o histórico de baixas fica visível na linha expandida.
- Os cartões do topo (total a receber, clientes devedores, em aberto, recebidas parcialmente) passam a somar também as vendas fiadas.

## Detalhes técnicos

Migração:
- `sales`: `due_date` (date), `amount_paid` (numeric default 0), `payment_status` (`pendente` | `parcial` | `pago`).
- Nova tabela `sale_receivable_payments` (`company_id`, `sale_id`, `valor`, `data_pagamento`, `forma_pagamento`, `comprovante_url`, `observacao`, timestamps) com GRANTs para `authenticated`/`service_role`, RLS via `public.can_access_company(company_id)`.
- Trigger que recalcula `sales.amount_paid` e `payment_status` a cada baixa.
- `lavajato_orders`: `valor_pago` (numeric default 0) e `pagamento_status`; ordens fiadas em aberto passam a ter `pago = false`.
- Backfill: ordens fiadas existentes voltam para status pendente/parcial conforme os lançamentos já existentes.

Código:
- `src/lib/sales-to-financeiro.ts`: nova função `registerSalePayment` (cria o lançamento pago da baixa, atualiza o pendente e mantém idempotência por `reference_type: "sale_payment"` + `reference_id` da baixa).
- `src/hooks/useLavaJato.ts`: `registrarPagamento` aceita `entradaValor`/`entradaForma`, deixa de marcar `pago: true` em fiado com saldo, grava a baixa inicial e ajusta o lançamento pendente.
- `src/components/lavajato/LavaJatoPaymentForm.tsx`: campos de entrada parcial para fiado.
- `src/components/lavajato/LavaJatoApp.tsx` e a listagem de histórico: rótulos de fiado/parcial.
- `src/components/app/financeiro/ContasAReceberTab.tsx`: nova seção de vendas fiadas + diálogo de baixa (novo `ReceivablePaymentDialog.tsx`), reutilizando as formas de pagamento configuradas.
- Novo hook `src/hooks/useSaleReceivables.ts` para listar vendas fiadas com saldo e registrar baixas.
