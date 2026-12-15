# Módulo "Serviços" na área do cliente

Criar um novo item no menu lateral da área do cliente chamado **Serviços**, onde o cliente cadastra e gerencia seu catálogo de serviços (com todos os dados fiscais que a Spedy exige para emitir a NFS-e no Portal Nacional).

## O que será feito

1. **Novo módulo "Serviços"**
   - Adicionado à lista de módulos do cliente, aparecendo automaticamente na tela de módulos ao cadastrar/editar um usuário (Criar Acesso e Sócio/Colaborador) e no detalhe da empresa.
   - Cargos com acesso total (Sócio/Administrador) passam a incluir o módulo por padrão.

2. **Nova página `/cliente/servicos`**
   - Reaproveita o gerenciador de catálogo de serviços já existente (hoje visível apenas dentro de Financeiro > Emitir Nota).
   - Lista com busca, filtro por módulo e cadastro em abas: Geral, Fiscal (NFS-e), Tributos e Disponibilidade.
   - Os serviços cadastrados continuam sendo consumidos por Lava-Jato, Vendas/PDV, Cotações e emissão de NFS-e (o seletor de catálogo já existente passa a ler deste mesmo cadastro).
   - Item no menu lateral com ícone próprio, exibido apenas para quem tem o módulo liberado.

3. **Habilitação para o cliente de teste**
   - O módulo será ativado somente para a empresa **65.706.260 NEYLLON CHARLIS PEREIRA DIAS** (usuário Charlis Dias), acrescentando a permissão à lista de módulos desse acesso.
   - Nenhum outro cliente recebe o módulo — permanecem desabilitados até liberação manual.

## Detalhes técnicos

- `src/lib/client-modules.ts`: nova entrada `{ key: "servicos", label: "Serviços" }` em `CLIENT_MODULES` (entra automaticamente em `ALL_CLIENT_MODULE_KEYS` e nos cargos de acesso total).
- `src/pages/cliente/ClienteServicos.tsx`: nova página usando `ServiceCatalogManager` com `companyId` da empresa selecionada.
- `src/App.tsx`: rota `servicos` dentro do grupo `/cliente`.
- `src/components/cliente/ClientLayout.tsx`: item de menu `Serviços` protegido por `canAccess("servicos")` e regra correspondente em `currentRouteAllowed`.
- Habilitação do cliente de teste: `UPDATE company_members SET modulos_cliente = array_append(modulos_cliente, 'servicos')` para o membro da empresa `a9a1abcf-…` que ainda não possui a chave (executado como operação de dados, não migração de schema).
- Sem alteração de schema: `service_catalog` já possui os campos gerais e fiscais necessários.
