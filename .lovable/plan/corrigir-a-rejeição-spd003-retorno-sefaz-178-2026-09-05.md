# Corrigir a rejeição SPD003 / retorno SEFAZ 178

## Diagnóstico confirmado

A tentativa mais recente da NF-e nº 45 foi enviada em homologação e retornou da Spedy como `rejected`, com código Spedy `SPD003` e mensagem `Mensagem de retorno da Sefaz não reconhecida. Cód: 178`.

O registro técnico mostra que, apesar da seleção por empresa, os quatro produtos do pedido foram enviados juntos. Três pertencem à filial e apenas um à empresa emitente escolhida. O mesmo envio também repetiu bases e valores de PIS/COFINS de um produto em outro item, e enviou `NCM 00000000` para um produto sem NCM. Portanto, o código 178 está ocultando uma rejeição causada por um documento fiscal inconsistente; apenas traduzir a mensagem não resolveria.

## Implementação

1. **Garantir o recorte correto por empresa e itens**
   - Carregar a empresa de origem em todas as consultas de itens usadas pela emissão.
   - Exigir a seleção de escopo quando o pedido tiver itens de mais de uma empresa.
   - No servidor, aceitar somente itens pertencentes à empresa emitente escolhida e bloquear uma emissão sem escopo quando houver mistura de matriz/filial.
   - Validar IDs, quantidades pendentes e impedir seleção vazia ou quantidade acima do saldo.

2. **Impedir impostos de um item em outro**
   - Vincular cada configuração fiscal exclusivamente pelo ID do item do pedido.
   - Remover o fallback por posição quando os itens possuem IDs, evitando que ICMS, PIS e COFINS calculados para um produto sejam reutilizados em outro.
   - Recalcular bases, descontos e totais somente sobre os itens efetivamente selecionados.

3. **Adicionar validação fiscal antes do envio**
   - Recusar NCM ausente ou `00000000` em vez de enviá-lo à SEFAZ.
   - Conferir CFOP, CST/CSOSN, bases e somatórios por item antes de chamar a Spedy.
   - Retornar uma mensagem clara indicando o produto e o campo que precisa ser corrigido.

4. **Melhorar o diagnóstico do retorno 178**
   - Salvar a resposta final completa da Spedy também nas rejeições que chegam durante a consulta de processamento.
   - Exibir `SPD003 / retorno 178` com orientação baseada nas inconsistências detectadas, sem atribuir ao código uma descrição oficial que a própria Spedy não forneceu.

5. **Validar a correção**
   - Criar testes para pedido misto, seleção por empresa, associação de impostos pelo ID e bloqueio de NCM inválido.
   - Repetir a emissão em homologação somente com o item da empresa escolhida e confirmar que o payload contém apenas esse item, com totais fiscais coerentes.

## Resultado esperado

Ao escolher a empresa emitente, somente os produtos daquela empresa entrarão na NF-e. Produtos de outra filial, NCM inválido ou impostos associados ao item errado serão barrados antes do envio, eliminando a causa observada nas três tentativas rejeitadas da nota 45.
