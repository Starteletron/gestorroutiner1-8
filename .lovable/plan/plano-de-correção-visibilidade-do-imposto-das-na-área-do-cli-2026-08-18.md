# Plano de Correção: Visibilidade do Imposto DAS na Área do Cliente

O usuário relatou que o imposto "DAS" (Documento de Arrecadação do Simples Nacional) não está aparecendo na área do cliente. A análise técnica identificou que a lógica de filtragem em `ClienteTaxesView.tsx` pode ser muito restritiva e que há inconsistências entre a contagem de badges e a exibição real dos documentos.

## Alterações Propostas

### 1. Componente `ClientTaxesView.tsx`
- **Expandir Filtros Legados:** Atualizar o caso `pgdas` no filtro de documentos para aceitar variações comuns do nome do imposto (como "DAS", "PGDAS", "Simples Nacional").
- **Melhorar Associação de Documentos:** Aprimorar a função `matchTaxForTask` para garantir que documentos anexados via tarefas de departamento (DP/Fiscal) com o nome "DAS" sejam corretamente associados ao imposto no catálogo.
- **Corrigir Isolamento de Empresa:** Garantir que o filtro por `company_id` e `tax_id` seja aplicado corretamente antes da exibição para evitar que impostos de outras empresas ou filiais interfiram na visão atual.

### 2. Página `ClienteImpostos.tsx`
- **Ajustar Abas Dinâmicas:** Garantir que a aba do imposto "DAS" seja exibida se estiver habilitada no `company_taxes`, independentemente de haver documentos no mês atual.

### 3. Hook `useModulePendingCounts.ts`
- **Alinhar Contagem de Pendências:** Sincronizar a lógica de contagem do badge lateral com a lógica de exibição do componente principal, garantindo que se o badge indica "1", o documento esteja visível na tela.

### 4. Hook `useOverdueTaxes.ts`
- **Incluir DAS em Atraso:** Validar se a busca de impostos atrasados está capturando corretamente o DAS quando ele possui uma guia anexada mas não foi marcado como pago.

## Considerações Técnicas
- As alterações manterão as políticas de RLS e o isolamento de dados entre empresas.
- O modo escuro (Dark Mode) será preservado seguindo o padrão Apple-like minimalista do projeto.
