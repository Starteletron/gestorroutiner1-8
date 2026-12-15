# Endereços do Recebimento: reaproveitar os endereços já cadastrados

## Situação atual (verificada)

- A tabela nova de endereços (`stock_locations`) está **vazia** (0 registros).
- A empresa já possui **98 opções de endereço cadastradas** em Estoque → Endereçamento (`stock_location_options`): 16 zonas, 10 corredores, 20 prateleiras/racks, 10 níveis e 42 blocos.
- Existem **1.527 produtos já endereçados** (zona / corredor / prateleira / nível / lado preenchidos no cadastro).

Ou seja, hoje a aba Endereços pede para cadastrar tudo de novo, ignorando o que já existe.

## O que será feito

1. **Importar os endereços existentes**
   - Botão “Importar endereços já usados”, que varre os produtos da empresa, monta as combinações distintas (zona + corredor + prateleira + nível + lado), gera o código padrão e cria os registros faltantes em `stock_locations` — sem duplicar o que já existir.
   - A importação roda também automaticamente na primeira abertura da aba quando ainda não há nenhum endereço cadastrado, para a lista já nascer preenchida.
   - Cada endereço importado mostra quantos produtos estão nele.

2. **Cadastro manual passa a usar as opções já registradas**
   - Os campos Zona, Corredor, Prateleira, Nível e Bloco/Lado deixam de ser texto livre e viram listas de seleção alimentadas por `stock_location_options` (o mesmo cadastro usado no Estoque), com opção de digitar um valor novo quando necessário.
   - A geração em massa também escolhe zona/corredor/prateleira/nível a partir dessas listas, em vez de intervalos numéricos soltos.

3. **Bipagem e vínculo**
   - Nada muda no fluxo Receber/Armazenar: ele continua lendo `stock_locations`, que agora já vem preenchida com os endereços reais.
   - Impressão das etiquetas de posição continua disponível para os endereços importados.

## Detalhes técnicos

- Arquivos: `src/components/cliente/armazem/recebimento/StockLocationsTab.tsx`, `labels.ts` (reuso de `buildLocationCode`), e o formulário de endereço em `LabelGenerateTab.tsx` (mesmas listas de seleção).
- Fonte das opções: `stock_location_options` (tipo = zona | corredor | prateleira | nivel | bloco), filtradas por `company_id`.
- Importação: consulta agregada em `products` (campos `zona`, `corredor`, `prateleira`, `nivel_prateleira`, `lado`, `warehouse_id`) → `insert` em `stock_locations` apenas das combinações ainda inexistentes (comparação pelo `codigo`).
- Nenhuma alteração de schema é necessária; sem migração.

Validação: typecheck e conferência da aba Endereços com os dados reais da empresa.
