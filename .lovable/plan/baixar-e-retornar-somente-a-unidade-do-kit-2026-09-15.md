# Baixar e retornar somente a unidade do kit

## Regra de negócio

Todo produto identificado como kit será controlado como uma unidade de estoque própria, mesmo que possua vários produtos em sua composição.

- Ao expedir 1 kit, baixar somente **1 unidade do produto-kit**.
- Não baixar baterias, carregadores, peças ou outros componentes agregados ao kit.
- Ao retornar 1 kit, devolver somente **1 unidade do produto-kit**.
- Não devolver individualmente os componentes da composição.
- No cancelamento da expedição, estornar somente a quantidade do produto-kit anteriormente baixada.
- A composição continuará disponível para consulta, conferência e rastreabilidade, mas não produzirá movimentações de estoque.

## Alterações

1. **Baixa da expedição**
   - Ajustar a regra central de movimentação para reconhecer como kit todo item que possua uma composição cadastrada ou uma composição registrada na expedição.
   - Gerar saída apenas para o `product_id` principal e para a quantidade de kits expedida.
   - Remover a dependência da descrição da unidade (`kit`, `kt`, `conjunto` ou `cj`) para decidir se os componentes serão baixados.
   - Manter a proteção contra baixa repetida: salvar ou editar novamente a mesma expedição não poderá gerar uma segunda saída.

2. **Retorno de mercadoria**
   - Ajustar o processamento do retorno para lançar entrada somente do produto-kit.
   - Não criar entradas para os produtos presentes na composição.
   - Manter a trava que impede retornar uma quantidade superior à expedida.
   - Em retorno parcial, permitir apenas o saldo de unidades de kit ainda não retornadas.

3. **Cancelamento e estorno**
   - Garantir que o cancelamento reverta somente as movimentações efetivamente feitas para o produto-kit.
   - Não criar movimentações compensatórias para componentes que não foram debitados.

4. **Números de série**
   - Movimentar o estado apenas dos números de série associados à unidade do kit expedida ou retornada.
   - Os números de série dos componentes continuarão registrados na composição para rastreabilidade, sem serem marcados como vendidos ou devolvidos individualmente nesse fluxo.

5. **Telas de confirmação**
   - Antes da baixa, mostrar claramente que será debitada somente a quantidade do kit.
   - Não exigir saldo nem seleção de números de série dos componentes para concluir a baixa do kit.
   - No retorno, mostrar somente o produto-kit, a quantidade expedida, o que já retornou e o saldo retornável.

## Verificação

- Expedir 1 kit composto por 3 unidades de A e 2 de B: o estoque do kit diminui em 1; A e B permanecem inalterados.
- Retornar esse kit: o estoque do kit aumenta em 1; A e B permanecem inalterados.
- Cancelar uma expedição baixada: somente a unidade do kit retorna.
- Repetir o salvamento ou a baixa da mesma expedição: nenhuma saída adicional é criada.
- Testar retorno parcial e tentativa de retorno acima do saldo.
- Conferir as movimentações, os números de série e os saldos em matriz e filial.

## Histórico

As movimentações antigas não serão alteradas automaticamente nesta etapa. A nova regra será aplicada às próximas baixas, retornos e cancelamentos; eventuais correções históricas serão levantadas separadamente para evitar ajustes indevidos.