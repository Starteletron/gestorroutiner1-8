# Corrigir pedidos expedidos que continuam como pendentes

## Objetivo
Garantir que, ao usar **“Já foi expedido”**, o pedido seja salvo como expedido e desapareça imediatamente da listagem padrão, ficando disponível apenas em **“Atendidos (expedidos)”**.

## Alterações
1. **Tornar a conclusão da expedição confiável**
   - Validar explicitamente o retorno da atualização de `warehouse_orders`; hoje um erro nessa etapa pode passar silenciosamente.
   - Só exibir sucesso e fechar o diálogo depois que o vínculo da expedição e o status `entregue` forem confirmados.
   - Atualizar/invalidate as consultas de pedidos e expedições juntas para a tela refletir o banco imediatamente.

2. **Corrigir o filtro da listagem**
   - Manter como concluído todo pedido com status `entregue`/`cancelado` ou com expedição vinculada.
   - Fazer a visualização inicial representar claramente **Pendentes de expedição**, sem misturar pedidos atendidos.
   - Aplicar o mesmo filtro às expedições vindas do site, que atualmente não respeitam o seletor de status.

3. **Eliminar estado incompatível na seção do site**
   - Remover o uso de `retirada_ordem_criada`, campo que não existe em `warehouse_expeditions`.
   - Determinar pendência pelos campos reais de status e vínculo da expedição.

4. **Validar o resultado**
   - Testar o fluxo “Já foi expedido” e confirmar que o registro some de Pendentes sem recarregar a página.
   - Confirmar que ele aparece em Atendidos com identificação verde de **Expedido**.
   - Verificar que pedidos ainda em `em_selecao` continuam corretamente na lista pendente.

## Dados confirmados
- Os pedidos V010, V012, V017 e V018 estão gravados como `entregue` no banco.
- O pedido V014 ainda está gravado como `em_selecao`, portanto permanece pendente até a ação ser concluída para ele.
- O código atual não verifica o erro da atualização final do pedido, podendo informar sucesso mesmo quando essa atualização falhar.
