# Busca por nome do cliente no app do Lava-Jato

## Objetivo
No aplicativo mobile `/lj/:slug`, além da leitura/digitação de placa, permitir identificar o atendimento **pelo nome do cliente** — necessário quando o veículo não tem placa ou o operador já conhece o cliente.

## Mudanças

### 1. Tela inicial (`PlacaScreen` em `LavaJatoApp.tsx`)
- Novo painel abaixo da entrada de placa: **"Buscar por cliente"**.
- Campo de texto com busca instantânea por nome ou telefone usando o hook já existente `useLavaJatoCustomers` (que lista `pdv_customers` da empresa).
- Lista de resultados tocáveis mostrando nome, telefone e veículos vinculados (cruzando com `lavajato_vehicles` por `customer_id`).

### 2. Fluxo após selecionar o cliente
- **Cliente com veículos cadastrados:** mostra os veículos dele (placa, marca/modelo, cor) para o operador escolher; selecionar um veículo segue para a tela de identificação/serviços exatamente como o fluxo por placa.
- **Cliente sem veículo (ou veículo sem placa):** opção "Continuar sem placa" — segue para os serviços com o cliente já vinculado ao pedido e `placa` vazia. Opcionalmente permite cadastrar um novo veículo para o cliente na mesma tela.

### 3. Tela de identificação/serviços
- Quando não houver placa, o painel de destaque exibe o **nome do cliente** em vez da placa (sem quebrar o layout atual).
- Ao criar o pedido sem placa: `placa = null`, `customer_id` e `cliente_nome` preenchidos; na fila, o card mostra o nome do cliente quando não houver placa.

### 4. Sem impacto
- Nenhuma alteração no banco (colunas `placa`, `customer_id`, `cliente_nome` já existem e são opcionais).
- Fluxo por placa/OCR permanece idêntico.

## Arquivos
- `src/pages/lavajato/app/LavaJatoApp.tsx` — nova busca por cliente na tela inicial, seleção de veículo do cliente, suporte a atendimento sem placa.
- `src/hooks/useLavaJato.ts` — reutilizar `useLavaJatoCustomers` (sem mudança esperada).

## Verificação
- Typecheck e teste visual no preview do app: buscar cliente existente, selecionar veículo, e criar pedido sem placa confirmando que aparece na fila com o nome do cliente.
