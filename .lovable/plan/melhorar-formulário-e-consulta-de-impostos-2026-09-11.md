# Melhorar formulário e consulta de impostos

## Objetivo
Tornar o cadastro e a edição de impostos mais claros e rápidos, além de facilitar a localização de pendências na área Fiscal.

## Alterações planejadas

### 1. Reorganizar o formulário
- Ampliar a janela no computador e manter uma versão confortável no celular.
- Dividir os campos em blocos: identificação, valores e situação, informações da nota e arquivo/observações.
- Usar duas colunas em telas largas e uma coluna no celular, reduzindo a rolagem excessiva atual.
- Manter Fiscal/Financeiro em destaque e preservar os campos específicos de TVI.
- Deixar cabeçalho e botões de cancelar/salvar fixos enquanto o conteúdo interno rola.
- Melhorar rótulos, alinhamento, contraste, mensagens de campo obrigatório e estado durante o salvamento.
- Organizar o envio do comprovante para evitar que link, ícones e botão fiquem comprimidos.

### 2. Adicionar pesquisa e filtros
- Incluir uma barra de pesquisa acima da tabela.
- Pesquisar por tributo, órgão/credor, competência, descrição/observação, número da nota e origem.
- Manter os filtros existentes de ano e situação.
- Adicionar filtros de órgão/credor, tributo e origem do registro (manual, imposto ou parcelamento).
- Incluir ação “Limpar filtros” e contador dos resultados encontrados.
- Manter pesquisa e filtros durante a navegação da sessão, separados por empresa.

### 3. Integrar filtros às visualizações
- Aplicar a consulta nas abas Fiscal, Financeiro e Todas.
- Fazer os totais e a tabela refletirem os filtros ativos, sem alterar os dados salvos.
- Exibir uma mensagem clara quando não houver resultados.
- Preservar agrupamento e expansão dos parcelamentos.

### 4. Validação
- Conferir criação e edição de TVI e dos demais impostos.
- Testar pesquisa combinada com ano, situação, órgão, tributo e origem.
- Validar o formulário e a tabela em computador e celular.
- Executar as verificações do projeto para evitar regressões.

## Detalhes técnicos
- A alteração ficará concentrada na tela de pendências fiscais existente.
- A busca será aplicada à lista unificada já usada pela página, que reúne registros manuais, impostos e parcelas.
- Não será necessária alteração no banco de dados.
