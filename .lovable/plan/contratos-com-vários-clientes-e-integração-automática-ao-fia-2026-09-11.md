# Contratos com vários clientes e integração automática ao fiado

## Objetivo

Permitir que um contrato de venda ou convênio seja relacionado a vários clientes. Ao vender fiado para um desses clientes, o operador poderá selecionar o contrato correspondente e o sistema aplicará automaticamente suas regras, sem dividir uma mesma venda entre vários clientes.

## 1. Vários clientes no mesmo contrato

- Substituir o vínculo único atual por uma lista de clientes associados ao contrato.
- No cadastro e na edição, incluir pesquisa, seleção múltipla e remoção de clientes, com uma apresentação confortável no celular.
- Manter cada venda vinculada a apenas um cliente: os vários clientes são usuários elegíveis do mesmo contrato, não rateadores do valor.
- Migrar o cliente já vinculado nos contratos existentes para a nova lista, sem perder dados.
- Mostrar na listagem e no detalhe os clientes relacionados e a quantidade total.

## 2. Configuração financeira do contrato

- Manter no contrato o prazo para pagamento, a forma prevista e as demais condições já cadastradas.
- Incluir uma configuração clara sobre como a venda será tratada quando o contrato for usado.
- Quando houver data prevista de recebimento, a venda ficará em **Contas a Receber**, com vencimento, cliente, contrato, total, recebido e saldo.
- Quando não houver data prevista e nenhum contrato for escolhido, a venda continuará como **receita pendente no Financeiro**, sem aparecer como uma conta com vencimento.
- O contrato poderá calcular a data automaticamente pelo prazo configurado, com possibilidade de ajuste antes da confirmação.

## 3. Seleção do contrato na venda fiada

- Ao escolher **Fiado**, identificar o cliente da venda e consultar somente contratos ativos de venda/convênio relacionados a ele e à empresa atual.
- Exibir um seletor compacto de contrato quando houver opções; não mostrar contratos de outros clientes, empresas, vencidos, suspensos ou encerrados.
- Ao selecionar o contrato, preencher automaticamente prazo/data prevista, forma e condição de pagamento, mantendo editáveis apenas os campos permitidos.
- Permitir concluir sem contrato; nesse caso, aplicar a regra definida acima conforme a presença ou ausência da data prevista.
- Gravar na venda e na ordem o contrato selecionado para aparecer no histórico e nas consultas financeiras.

## 4. Execução e saldo do contrato

- Registrar a venda fiada como uma execução do contrato para o cliente daquela venda.
- Vincular os itens vendidos aos itens do contrato quando houver correspondência de produto ou serviço.
- Atualizar as quantidades e valores executados do contrato uma única vez por venda.
- Impedir uso acima do saldo contratado e informar claramente quando um item não pertence ao contrato ou não possui saldo.
- Exibir no detalhe do contrato qual cliente realizou cada atendimento/venda, a cobrança gerada e seu estado de pagamento.

## 5. Segurança e consistência

- Criar uma tabela de associação contrato–cliente com `GRANT` para `authenticated`/`service_role`, RLS por empresa e unicidade por contrato e cliente.
- Adicionar o cliente à execução do contrato e preservar os vínculos existentes em `sales.contract_id` e `sales.contract_execution_id`.
- Validar no banco que o contrato pertence à empresa, está ativo e contém o cliente informado.
- Tornar a criação da venda, execução, itens e vínculo com a ordem atômica e idempotente, evitando cobranças duplicadas em repetição de clique, falha de rede ou nova tentativa.
- Reutilizar o fluxo atual de baixas, pagamentos parciais e comprovantes; não criar um segundo controle financeiro.

## 6. Ajustes complementares no PDV

- Aplicar a mesma regra de fiado tanto no Lava-Jato quanto no PDV de vendas.
- Garantir que a venda on-line grave `customer_id`, `due_date`, `payment_status` e `amount_paid` corretamente.
- Corrigir a situação em que uma venda fiada do PDV pode herdar o estado padrão de paga e deixar de aparecer nos recebíveis.

## 7. Validação final

- Testar um contrato com vários clientes e confirmar que cada cliente enxerga somente os contratos aos quais está relacionado.
- Testar venda fiada com contrato e data calculada, confirmando a presença em Contas a Receber e no Financeiro.
- Testar venda sem contrato e sem data, confirmando apenas a receita pendente no Financeiro.
- Testar entrada parcial, baixa posterior, quitação, comprovante e atualização do saldo.
- Testar contrato sem saldo, inativo, vencido e de outra empresa.
- Repetir o envio e simular falha intermediária para confirmar que não são criadas vendas nem cobranças duplicadas.
- Validar o fluxo no celular e no computador.

## Detalhes técnicos

- Banco: nova associação entre `company_commercial_contracts` e `pdv_customers`, com backfill do `customer_id` legado; adicionar `customer_id` em `company_contract_executions` e os índices necessários.
- Função transacional: ampliar o registro de execução para receber cliente, contrato opcional, origem da venda e chave idempotente; retornar a venda já criada quando houver repetição.
- Contratos: atualizar `ClienteContratos` para seleção múltipla, escolha do cliente ao registrar atendimento e histórico por cliente.
- Lava-Jato: atualizar `LavaJatoPaymentForm` e `useLavaJato` para buscar contratos elegíveis, aplicar regras e registrar tudo pela operação transacional.
- PDV: atualizar o fechamento fiado para usar as mesmas regras e preencher corretamente os campos de recebimento.
- Financeiro: manter `sales` como origem de Contas a Receber e `company_financial_transactions` como lançamento financeiro, usando chaves idempotentes para conservar ambos sincronizados.
