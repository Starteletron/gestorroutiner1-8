# Ajustes nas tarefas do DP e integração com Impostos do cliente

## Renomear tarefas

No catálogo de obrigações/impostos (afeta todas as empresas que usam esses itens):

| Hoje | Passa a ser |
| --- | --- |
| Encargos Sociais (INSS/FGTS) — DP002 | Relatório FGTS |
| eSocial - Eventos Periódicos — DP003 | Relatório INSS |
| INSS Patronal — TAX009 | INSS |

Na tela de Rotinas do DP:

- A tarefa fixa "Funcionários" passa a se chamar "Folha de Pagamento" (mantém a expansão por colaborador, com Folha e Recibo de cada um).
- Nova tarefa fixa "Recibos", com anexo próprio, no mesmo padrão das demais.

## Impostos na área do cliente

Hoje o anexo feito no DP fica só na rotina interna, e a área de Impostos do cliente só enxerga esses arquivos de forma indireta. Passa a funcionar assim:

- Ao anexar a guia de INSS, FGTS ou IRRF Folha em uma competência no DP, o sistema registra também o documento de imposto daquela empresa/competência, com o arquivo vinculado — exatamente como o Fiscal já faz. Assim a guia aparece na área do cliente em Impostos, com vencimento, status e possibilidade de informar pagamento.
- Remover o anexo no DP também remove o vínculo do imposto correspondente.
- Requisito: o imposto precisa estar habilitado no cadastro da empresa (Impostos da empresa). Se não estiver, o sistema avisa em vez de falhar silenciosamente.

## Botão "Sem imposto"

- Em cada tarefa de imposto do DP (INSS, FGTS, IRRF Folha), além de "Anexar", um botão "Sem imposto".
- Ao clicar, pede uma confirmação rápida, marca a tarefa como concluída (sem arquivo) e registra o imposto da competência como "sem imposto" para o cliente — aparecendo como em dia, sem cobrança de guia.
- É possível desfazer, voltando a tarefa para pendente.

## Detalhes técnicos

- Migração de dados (UPDATE) em `obligation_catalog` (DP002, DP003) e `tax_catalog` (TAX009). Nenhuma mudança de estrutura.
- `src/pages/app/DP.tsx`:
  - `DP_TASKS_BASE`: renomear `folha` para "Folha de Pagamento" e adicionar item `recibos`.
  - Nas tarefas geradas a partir de `companyFolhaTaxes`, guardar o `tax_id` no objeto da tarefa para permitir o espelhamento.
  - No `uploadFile`/remoção: além de gravar `competence_tasks.observacao`, fazer upsert/limpeza em `company_tax_documents` (`company_id`, `tax_id`, `competence_id`, `guia_url` = caminho no bucket `dp-documents`, `guia_nome`).
  - Novo handler `handleSemImposto(taskId, taxId)` gravando `sem_imposto: true` em `company_tax_documents` e concluindo a `competence_task`.
- `src/components/app/dp/FileAttachmentButton.tsx`: prop opcional `onNoTax` renderizando o botão "Sem imposto" ao lado de "Anexar", e indicador quando a tarefa estiver marcada como sem imposto.
- `src/components/cliente/ClientTaxesView.tsx`: já assina URLs do bucket `dp-documents`; ajustar a deduplicação para não repetir o registro sintético da rotina do DP quando existir o registro real em `company_tax_documents`.
