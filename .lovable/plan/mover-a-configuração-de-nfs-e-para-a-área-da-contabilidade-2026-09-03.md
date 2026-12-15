# Mover a Configuração de NFS-e para a área da contabilidade

A configuração de NFS-e (credenciais da prefeitura, série de RPS, município e padrões tributários) passa a ser feita apenas pela contabilidade, dentro do cadastro/configurações da empresa. O cliente continua com o Catálogo de serviços.

## O que muda

**Área da contabilidade (Empresa → Configurações → Finanças)**
- Novo item "Configuração de NFS-e", logo abaixo de "Emissão Fiscal", que abre o mesmo painel já existente (provedor, usuário/senha da prefeitura, série e próximo RPS, município/IBGE/UF, LC 116, código municipal, CNAE, tributação e alíquota de ISS padrão), agora referente à empresa aberta.

**Área do cliente (Serviços)**
- A aba "Configuração NFS-e" é removida; a página volta a mostrar somente o Catálogo de serviços (sem abas).
- Nas mensagens de emissão de NFS-e que hoje orientam "Serviços → Configuração NFS-e", o texto passa a orientar o cliente a solicitar a liberação à contabilidade.

Nada muda no banco de dados, nas permissões ou na emissão em si — apenas o local onde a configuração é feita.

## Detalhes técnicos

- `src/components/app/empresas/config/config-catalog.tsx`: adicionar item `nfse-config` na categoria "Finanças" renderizando `ServiceInvoiceSettingsCard` com o `companyId` do contexto (renumerar os itens seguintes).
- `src/pages/cliente/ClienteServicos.tsx`: remover `Tabs`, `ServiceInvoiceSettingsCard` e ícone `Settings2`; renderizar `ServiceCatalogManager` direto.
- `src/components/cliente/NotaFiscalDialog.tsx`: ajustar o texto de aviso que aponta para "Serviços → Configuração NFS-e".
- Rodar `npx tsgo --noEmit` ao final.
