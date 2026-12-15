# Clicar na empresa deve abrir as Rotinas Contábeis

## Problema

Na aba **Contábil → Empresas**, clicar no cartão de uma empresa leva direto para a tela "Análise de Extrato" (workflow do extrato bancário), pulando o menu de rotinas.

## Comportamento desejado

Clicar na empresa abre a tela com o cabeçalho da empresa e a lista **Rotinas Contábeis** (Análise de Extrato, Categorias, Cálculo de Rescisão, Plano de Contas). A partir dali o usuário escolhe a rotina; "Análise de Extrato" continua abrindo o fluxo atual do extrato.

## Alteração técnica

- `src/pages/app/Contabil.tsx`, no clique do cartão da empresa (linha ~489): remover `setSelectedRoutine("extrato")`, mantendo apenas `setSelectedCompany(company)` (e garantir `setSelectedRoutine(null)`).

Nenhuma outra tela, consulta ou permissão é alterada.
