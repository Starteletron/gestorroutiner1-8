# Excluir vendas do histórico do Lava-Jato

## O que será feito
- Adicionar uma ação de lixeira em cada venda do Histórico.
- Exigir confirmação clara antes de excluir.
- Remover também os itens, eventos, recebimentos e lançamentos financeiros ligados à venda, evitando registros órfãos.
- Bloquear a exclusão quando existir NFS-e autorizada; nesse caso, orientar o cancelamento fiscal antes da exclusão.
- Atualizar imediatamente o histórico e as telas financeiras após concluir.

## Segurança
- A exclusão será limitada à empresa selecionada e usará as permissões já existentes.
- A operação será tratada de forma única no banco para não deixar uma exclusão parcial.
