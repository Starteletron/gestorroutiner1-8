# Implementação da Ferramenta de Cálculo de Rescisão na Área Contábil

A ferramenta de "Cálculo de Rescisão" já foi implementada para o cliente, mas agora será integrada à área do escritório (Contabilidade) para que os contadores também possam utilizá-la em suas ferramentas e rotinas.

## Alterações Propostas

### 1. Área de Ferramentas (`/app/ferramentas`)
- Adicionar o card "Cálculo de Rescisão" na listagem de ferramentas contábeis.
- Descrição: "Cálculo detalhado de rescisões trabalhistas (CLT 2024) com demonstrativo em PDF."

### 2. Módulo Contábil (`/app/contabil`)
- Adicionar "Cálculo de Rescisão" como uma rotina disponível no módulo contábil.
- Permitir que o contador acesse a ferramenta diretamente ao gerenciar uma empresa.

### 3. Roteamento e Acesso
- Configurar a rota `/app/ferramentas/rescisao` no `App.tsx` apontando para o componente existente.
- Garantir que o componente `RescisaoHome` receba o `companyId` corretamente na área administrativa.

## Detalhes Técnicos
- Utilização do componente `ClienteRescisao` como base para a visualização.
- Atualização do arquivo `src/pages/app/Ferramentas.tsx` para incluir o novo card.
- Atualização do arquivo `src/pages/app/Contabil.tsx` para incluir a nova rotina.
- Mapeamento da rota no `src/App.tsx`.
