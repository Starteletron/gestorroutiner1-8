# Pagamento dividido no Lava-Jato

## Objetivo
Permitir receber uma lavagem usando duas ou mais formas de pagamento, por exemplo R$ 20 em dinheiro e R$ 30 no cartão de crédito.

## Alterações
- Adicionar a opção “Dividir pagamento” na tela de recebimento do aplicativo e da área do cliente.
- Permitir incluir, alterar e remover parcelas por forma de pagamento, mostrando o total recebido e o valor restante em tempo real.
- Impedir a confirmação quando a soma for diferente do total do serviço ou houver valor inválido.
- Registrar cada parte separadamente no financeiro, preservando sua forma e sua classificação de receita.
- Manter o pagamento simples e o fluxo de fiado já existentes.
- Exibir o resumo das formas usadas no histórico e nos indicadores financeiros.

## Dados e segurança
- Salvar no pedido e na venda uma fotografia do rateio para que relatórios antigos não mudem quando as configurações forem alteradas.
- Validar no banco a empresa, o total, cada valor e cada forma antes de aceitar o rateio.
- Manter as regras de acesso já usadas pelo Lava-Jato.

## Validação
- Testar uma lavagem de R$ 50 com R$ 20 em dinheiro e R$ 30 no crédito.
- Confirmar a venda quitada, os dois recebimentos financeiros e somente R$ 20 no caixa físico.
- Conferir o mesmo fluxo no aplicativo móvel e na área do cliente.
