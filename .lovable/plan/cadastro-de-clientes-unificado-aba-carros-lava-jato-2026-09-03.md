# Cadastro de clientes unificado + aba Carros (Lava-Jato)

## Situação atual

- Em Clientes (PDV), o botão **Editar** já abre o formulário completo e atualizado (`TomadorFormDialog`), que grava em `tomadores` e sincroniza o cliente do PDV quando recebe `pdvCustomerId`.
- O botão **Novo cliente** ainda abre um formulário antigo, embutido na página, com menos campos e sem os dados fiscais.
- Em Configuração do Lava-Jato > Cadastros, existem as abas Serviços, Adicionais, Veículos e **Motoristas**. Não há listagem de clientes com seus carros.
- Os veículos ficam em `lavajato_vehicles`, com vínculo opcional ao cliente (`customer_id` → `pdv_customers`).

## O que será feito

### 1. Novo cliente usa o mesmo formulário do Editar
- O botão "Novo cliente" passa a abrir o formulário completo, igual ao de edição.
- Ao salvar um cliente novo, o registro é criado tanto na lista de clientes (PDV) quanto no cadastro fiscal, já vinculados entre si — sem duplicidade.
- O formulário antigo embutido na página é removido para não existirem dois cadastros diferentes.

### 2. Aba "Carros" no cadastro do cliente
- Aparece apenas quando o submódulo **Lava-Jato** está ativo para a empresa.
- Permite listar, adicionar, editar e excluir os carros do cliente: placa, marca, modelo, cor, ano e tipo (carro, moto, caminhonete, van, caminhão).
- A placa é normalizada e validada (formato antigo e Mercosul) e não pode repetir na mesma empresa.
- Para um cliente novo, os carros informados são gravados logo após o cliente ser criado.
- Os carros salvos aqui são exatamente os mesmos usados na fila, no PDV do lava-jato e no app do celular (leitura de placa).

### 3. Aba "Clientes" no lugar de "Motoristas"
- Na Configuração do Lava-Jato > Cadastros, a aba **Motoristas** passa a se chamar **Clientes**.
- Ela lista os clientes cadastrados na área de Clientes, com busca por nome/telefone/placa, mostrando os carros de cada cliente (placa e modelo) e o número de lavagens.
- Cada linha permite abrir o cadastro do cliente e adicionar um carro direto dali.
- O cadastro de lavadores/operadores (antigos "motoristas") continua existindo, movido para dentro da aba Serviços/Operação, para não perder o vínculo já usado nas ordens.

## Detalhes técnicos

- `TomadorFormDialog` ganha suporte a criação: quando não houver `pdvCustomerId`, cria primeiro a linha em `pdv_customers` e usa o id retornado para o vínculo, mantendo o fluxo atual de update quando o id existir.
- Nova prop `showCarsTab` (ou detecção via `selectedCompany.configuracoes.site_submodulos` conter a chave do Lava-Jato) para renderizar a aba "Carros".
- Novo componente `src/components/cliente/CustomerVehiclesTab.tsx`, usando `lavajato_vehicles` e as helpers `normalizePlaca`/`formatPlaca` de `useLavaJato.ts`. Carros de cliente novo ficam em estado local até o salvamento.
- `PDVClientes.tsx`: remove o dialog/legacy `formData` e o `saveMutation` correspondente; o botão "Novo cliente" abre `TomadorFormDialog` sem tomador e sem `pdvCustomerId`.
- `LavaJatoCadastros.tsx`: aba `motoristas` vira `clientes` com um novo `ClientesTab` (consulta `pdv_customers` + `lavajato_vehicles` + contagem em `lavajato_orders`); `MotoristasTab` é mantido e realocado.
- Sem alterações de banco de dados — as tabelas e políticas necessárias já existem.
