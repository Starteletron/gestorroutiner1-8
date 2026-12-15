# Corrigir SNs do Controle por componente do kit

A pesquisa de SN do componente deve listar os registros disponíveis do **Controle de SN**, mesmo quando eles ainda apontam para um cadastro antigo do mesmo produto.

## Diagnóstico confirmado

- O Controle de SN possui registros disponíveis para os itens mostrados: **371 DB800**, **137 C8000** e **115 DRONE T25P**.
- Os componentes do kit usam outros cadastros de produto: “DB800 - BATERIA...”, “CARREGADOR C8000...” e “DRONE DJI AGRAS T25P”.
- Portanto, os SNs existem, mas o vínculo antigo não coincide com o identificador atual usado pelo kit.
- As permissões de leitura do Controle de SN já existem para membros da empresa e usuários internos com acesso; não é necessário abrir os dados publicamente.

## Alterações

### Pesquisa dos SNs
- Centralizar a identificação do produto por nome/modelo normalizado, reconhecendo `DB800`, `C8000` e `T25P` dentro dos nomes completos.
- Usar a empresa de origem de cada item, além do escopo matriz/filial selecionado, para não eliminar SNs válidos por causa da origem do pedido.
- Montar a lista por componente usando, nesta ordem: vínculo atual, vínculo antigo equivalente e registros avulsos.
- Remover duplicidades pelo identificador do SN e manter somente registros realmente disponíveis ou já ligados à expedição que está sendo editada.

### Tela
- Manter os selos **Controle** e **Estoque** em cada resultado.
- Mostrar uma contagem separada das duas origens, facilitando confirmar que o Controle de SN foi carregado.
- Exibir uma mensagem de erro de consulta quando o banco falhar, em vez de informar incorretamente que não existem SNs.

## Validação

- Abrir a mesma expedição mostrada e conferir resultados para DB800, C8000 e DRONE T25P.
- Pesquisar e selecionar SNs vindos do Controle de SN em cada componente.
- Confirmar que a seleção permanece vinculada ao componente e continua aparecendo na movimentação após a baixa.
- Validar também matriz e filial para evitar regressão no filtro por empresa.
