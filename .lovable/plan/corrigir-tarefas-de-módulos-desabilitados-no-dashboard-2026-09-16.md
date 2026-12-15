# Corrigir tarefas de módulos desabilitados no dashboard

## Alterações

1. Fazer o resumo de obrigações considerar a configuração de módulos de cada empresa.
2. Excluir do cálculo e da lista de pendências as obrigações fiscais quando `fiscal_habilitado` estiver desativado.
3. Aplicar a mesma regra aos impostos: tributos de folha seguem o módulo DP; os demais seguem o módulo Fiscal.
4. Impedir que novas competências gerem tarefas de departamentos desabilitados, sem apagar o histórico já concluído.
5. Validar os totais, empresas pendentes e a compilação do projeto.

## Detalhes técnicos

- Usar `companies.configuracoes` como fonte da habilitação por empresa, mantendo o comportamento legado de considerar habilitado quando a chave ainda não existir.
- Filtrar os dados antes de montar os contadores do dashboard.
- Filtrar a geração de `competence_tasks` pelo departamento da obrigação.
