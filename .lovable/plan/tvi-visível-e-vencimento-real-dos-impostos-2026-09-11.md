# TVI visível e vencimento real dos impostos

## Objetivo

Exibir todos os TVIs na área Fiscal e permitir que a contabilidade informe a data real de vencimento dos impostos, mostrando a mesma data ao cliente.

## Implementação

### 1. Corrigir a exibição dos TVIs
- Normalizar competências antigas como `jul/26` para o formato usado pelo filtro anual, sem alterar o texto histórico salvo.
- Fazer os TVIs aparecerem corretamente em **Fiscal → Pendências**, inclusive ao selecionar 2026.
- Ajustar a lista de anos para reconhecer tanto competências antigas quanto as novas.
- Manter TVI como registro manual, sem duplicá-lo entre as fontes de impostos.

### 2. Adicionar vencimento aos impostos manuais
- Adicionar `data_vencimento` às pendências fiscais manuais, incluindo TVI.
- No cadastro e na edição de uma pendência fiscal, incluir **Data de vencimento** com calendário.
- Salvar a data informada e usá-la para definir automaticamente **A vencer** ou **Em aberto** quando o imposto não estiver pago.
- Para registros antigos sem vencimento, manter o comportamento atual como fallback, sem inventar ou sobrescrever datas.

### 3. Preservar o vencimento dos impostos oficiais
- Manter o campo de vencimento já existente ao anexar ou editar guias de impostos oficiais.
- Quando uma guia já tiver vencimento salvo, apenas carregar e exibir essa data no formulário, sem recalculá-la ou substituí-la.
- Continuar usando a sugestão pelo dia padrão somente quando ainda não houver uma data salva.

### 4. Mostrar a mesma data ao cliente
- Exibir o vencimento real nas listas de impostos oficiais e de TVI.
- Usar essa data para os estados **A vencer** e **Vencido/Em aberto**.
- Atualizar as consultas das áreas Fiscal e Cliente após cadastro ou edição, para a mudança aparecer imediatamente.

### 5. Validação
- Conferir os TVIs existentes de junho e julho de 2026 com o filtro de 2026.
- Testar criação e edição de TVI com vencimento.
- Confirmar que o mesmo vencimento aparece para o cliente.
- Confirmar que impostos oficiais com vencimento já salvo continuam exibindo a data original.
- Validar filtros, totais e telas de computador e celular.

## Detalhes técnicos

- Migração: adicionar `data_vencimento date` em `public.fiscal_pendencies`; preservar os grants e as políticas atuais.
- Normalizar apenas em leitura as competências legadas `MMM/yy` para comparação e ordenação por ano.
- Usar o Datepicker existente com `pointer-events-auto` no formulário de pendências.
- `company_tax_documents.data_vencimento` já existe e continuará sendo a fonte principal dos impostos oficiais.
