# Selecionar tomador cadastrado na emissão de NFS-e (área da contabilidade)

## Situação atual (verificada)

- Na aba Fiscal → Notas Fiscais da contabilidade, a emissão usa `src/components/fiscal/EmitServiceInvoiceDialog.tsx`: a aba "Tomador" é 100% manual (nome, CPF/CNPJ, e-mail, telefone, endereço digitados um a um).
- A área do cliente (`NotaFiscalDialog.tsx`) já tem essa seleção: um combobox busca em `tomadores` e preenche tudo automaticamente, com opção "Digitar manualmente" e botão de cadastrar novo.
- A tabela `tomadores` já permite leitura/escrita por usuários internos (políticas "Internos podem ver/inserir/atualizar/deletar tomadores"), então **nenhuma mudança de banco** é necessária.
- O `TomadorFormDialog` (cadastro de tomador) depende do `ClientContext` (`selectedCompany`), que não existe na área interna — por isso hoje ele não pode ser reutilizado direto pela contabilidade.

## O que será feito

### 1. Seleção de tomador no `EmitServiceInvoiceDialog`
- No topo da aba "Tomador", um campo de busca (combobox) listando os tomadores da empresa (`tomadores` filtrado por `company_id`, busca por nome ou CPF/CNPJ).
- Opção "Digitar manualmente" mantém o comportamento atual.
- Ao escolher um tomador, preenche automaticamente (tudo ainda editável):
  - Nome, CPF/CNPJ, e-mail, telefone;
  - Endereço completo (rua, número, complemento, bairro, CEP, cidade, código IBGE, UF);
  - Inscrição municipal, quando existir.
- Se o tomador tiver descrição/valor de serviço padrão e os campos da nota estiverem vazios, sugere esses valores também.
- O `id` do tomador é enviado como `customer_id` na emissão (vínculo já suportado pelo backend).

### 2. Cadastrar novo tomador sem sair da emissão
- Botão "Novo tomador" ao lado da busca.
- `TomadorFormDialog` passa a aceitar uma prop opcional `companyId` (quando informada, usa ela em vez do `ClientContext`), permitindo reutilizá-lo na área da contabilidade sem quebrar a área do cliente.
- Após salvar, o novo tomador já entra selecionado no diálogo de emissão.

### 3. Mesma melhoria onde o diálogo é usado
Como o `EmitServiceInvoiceDialog` é compartilhado, a seleção de tomador passa a valer também nas emissões avulsas e na pré-carga de solicitações do cliente (a solicitação continua preenchendo os dados; o combobox fica disponível para trocar/corrigir o tomador).

## Detalhes técnicos
- Arquivos: `src/components/fiscal/EmitServiceInvoiceDialog.tsx`, `src/components/cliente/TomadorFormDialog.tsx` (prop opcional `companyId`).
- Query `["tomadores", companyId]` no diálogo de emissão, reutilizando o cache já existente da área do cliente.
- Nenhuma migração de banco: RLS de `tomadores` já cobre usuários internos.
- Validação existente mantida: nome + CPF/CNPJ obrigatórios para emitir.
