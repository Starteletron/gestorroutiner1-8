# Módulo central de Cadastro de Serviços

## Objetivo
Ter um único lugar para cadastrar serviços, com todos os dados fiscais exigidos pela NFS-e (Spedy / Portal Nacional), e poder puxar esses serviços em qualquer área do sistema — inclusive no Lava-Jato, Vendas, Cotações, Financeiro e Área do Cliente.

## Situação atual
- Já existe a tabela `service_catalog` (por empresa) com os campos fiscais de NFS-e: código federal, código municipal, CNAE, NBS, tipo de tributação, local de tributação, alíquotas e retenções de ISS/IR/PIS/COFINS/CSLL/INSS, valor sugerido e status ativo.
- Esse catálogo hoje só aparece dentro de Financeiro > Emitir Nota (componente de gestão do catálogo) e é usado na emissão de NFS-e.
- O Lava-Jato usa uma tabela separada (`lavajato_services`) com nome, preço, tempo estimado e descrição — sem nenhum dado fiscal e sem ligação com o catálogo.

## O que será feito

### 1. Módulo "Serviços" próprio
Nova página de cadastro de serviços (menu de Cadastros), com listagem, busca, filtro por categoria/status e formulário completo dividido em abas:
- **Geral**: nome, código interno, categoria, descrição padrão, unidade, preço padrão, tempo estimado (min), ativo.
- **Fiscal (NFS-e)**: item da lista federal (LC 116), código municipal do serviço, CNAE, NBS, código de tributação nacional, tipo de tributação, local de tributação, CST PIS/COFINS.
- **Tributos**: alíquotas e retenções de ISS, IR, PIS, COFINS, CSLL e INSS.
- **Disponibilidade**: em quais módulos o serviço aparece (Lava-Jato, Vendas/PDV, Cotações, Financeiro/Avulsa, Área do Cliente).

Validação: ao marcar o serviço como "emite NFS-e", os campos obrigatórios para o Spedy (código federal/municipal, tributação, local e alíquota de ISS) passam a ser exigidos, com aviso claro do que falta.

### 2. Serviços do Lava-Jato puxando do catálogo
- Na aba Serviços da configuração do Lava-Jato, o cadastro passa a apontar para o catálogo central: escolher um serviço existente ou criar um novo já gravando no catálogo.
- Cada serviço do Lava-Jato guarda o vínculo com o serviço central, mantendo preço e tempo específicos da operação quando necessário.
- Os serviços atuais do Lava-Jato são migrados automaticamente para o catálogo (mesmo nome, preço e descrição), sem perda de dados e sem quebrar pedidos já existentes.
- Ao emitir NFS-e de um atendimento do Lava-Jato, os dados fiscais vêm prontos do catálogo.

### 3. Seletor reutilizável
Um componente único de seleção de serviço (busca por nome/código, mostra preço e dados fiscais) usado em: Lava-Jato, emissão de nota avulsa, cotações e vendas de serviço. Assim qualquer área futura consome a mesma fonte.

## Detalhes técnicos
- Migração: novas colunas em `service_catalog` (`category`, `unit`, `estimated_minutes`, `default_price`, `emits_nfse`, `modules text[]`), índice por módulo, mantendo GRANTs e RLS por empresa já existentes (`can_access_company`).
- Migração: `lavajato_services.service_catalog_id UUID REFERENCES service_catalog(id) ON DELETE SET NULL` + backfill dos registros atuais para o catálogo.
- Hooks: expandir `useServiceInvoices.ts` (`useServiceCatalog`) com filtro por módulo; novo `ServicePicker` compartilhado; `ServiceCatalogManager` refatorado para o formulário em abas e reaproveitado na nova página.
- Nenhuma alteração na Edge Function `emit-spedy-service-invoice` além de continuar lendo os campos do catálogo (já compatível).

## Fora do escopo
- Não altera o fluxo de emissão de NF-e de produtos.
- Não altera preços/pedidos já lançados.
