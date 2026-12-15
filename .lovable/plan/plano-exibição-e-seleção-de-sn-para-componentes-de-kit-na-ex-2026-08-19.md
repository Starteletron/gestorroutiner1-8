# Plano: Exibição e Seleção de SN para Componentes de Kit na Expedição

O objetivo deste plano é permitir que, ao realizar a expedição de um item que é um Kit ou Conjunto, o usuário possa visualizar os componentes que o formam e selecionar Números de Série (SN) para cada um desses componentes individualmente.

## Alterações Propostas

### 1. Backend e Modelagem
- Nenhuma alteração de esquema é necessária, pois a estrutura de `product_kits` e `product_kit_items` já existe.
- Utilizaremos as funções existentes em `src/components/cliente/KitComponentsEditor.tsx` (como `loadKitComponentsForProduct`) para buscar a composição do kit.

### 2. Interface do Formulário de Expedição (`ExpeditionFormDialog.tsx`)
- Modificar a interface de cada item na lista de expedição para detectar se o produto possui composição (kit/conjunto).
- Adicionar uma seção expansível abaixo do item principal que lista seus componentes.
- Integrar a seleção de SN para cada componente, permitindo buscar tanto no estoque quanto no "Controle de SN".
- Garantir que a lógica de validação de saída considere os SNs vinculados aos componentes.

### 3. Diálogo de Confirmação de SN (`ExpeditionSnConfirmDialog.tsx`)
- Atualizar o diálogo de confirmação em massa para também exibir e solicitar SNs para componentes de kits, caso o item principal não tenha sido completamente preenchido.

### 4. Lógica de Persistência
- Ajustar o salvamento da expedição para registrar os SNs vinculados aos componentes.
- A baixa de estoque (quando acionada) deve processar a saída dos SNs dos componentes conforme selecionado.

## Detalhes Técnicos
- Utilizar `useQuery` para carregar a composição do kit de forma reativa quando o item é expandido ou adicionado.
- Adaptar o estado `items` no `ExpeditionFormDialog` para suportar uma estrutura aninhada de `component_serial_numbers`.
- Reutilizar os componentes de UI (`Popover`, `Command`, `Badge`) já padronizados no sistema para manter a consistência visual.
