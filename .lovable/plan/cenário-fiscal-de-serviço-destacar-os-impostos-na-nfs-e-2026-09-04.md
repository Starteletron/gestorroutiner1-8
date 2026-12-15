# Cenário fiscal de serviço: destacar os impostos na NFS-e

## O que foi verificado

- Hoje a emissão (`emit-spedy-service-invoice`) monta os tributos a partir do que vem da tela / do serviço: `irRate`, `pisRate`, `cofinsRate`, `csllRate`, `inssRate` e as flags de retenção. Quando essas alíquotas ficam zeradas, a nota sai exatamente como na imagem "Não informado / 0,00".
- A base de PIS/COFINS não existe como campo: o valor é sempre `valor da nota × alíquota`. Não há campo para "Base de cálculo PIS/COFINS" nem para a descrição das contribuições sociais retidas.
- Não existe nenhum bloco IBS/CBS no payload enviado à Spedy.
- O catálogo (`service_catalog`) já tem alíquotas soltas por serviço (`iss_rate`, `pis_rate`, `cofins_rate`, `csll_rate`, `ir_rate`, `inss_rate`, `cst_pis_cofins`), mas nada de regime tributário, base, retenções condicionadas ou IBS/CBS — e cada serviço precisa ser preenchido manualmente.
- Os cenários fiscais existentes (`fiscal_scenarios` + `fiscal_rules`) são de **produto** (NCM/UF/CFOP/ICMS/IPI) e não servem para serviço.

## O que será feito

### 1. Novo cadastro: Cenário Fiscal de Serviço

Nova aba **Serviços** dentro de Empresa › Configuração de Impostos, ao lado dos cenários de produto. Cada cenário tem:

- **Identificação**: nome, descrição, regime tributário a que se aplica (Simples Nacional, Lucro Presumido, Lucro Real, MEI), ativo, cenário padrão da empresa.
- **ISS**: tipo de tributação, local de tributação, alíquota, retido (sim/não/conforme tomador), deduções padrão.
- **PIS/COFINS**: CST (ex.: 1 - Operação Tributável com Alíquota Básica), forma da base de cálculo (valor total do serviço, valor líquido, ou percentual do serviço), alíquotas de PIS e COFINS.
- **Retenções federais**: IRRF, CSLL, PIS, COFINS e INSS — alíquota, se retém, e as regras: reter apenas para tomador PJ, valor mínimo do serviço, valor mínimo do imposto, e a descrição das contribuições sociais retidas (0/1/2/3/4).
- **IBS/CBS**: CST, código de classificação tributária (cClassTrib), NBS, código indicador da operação, alíquotas CBS / IBS estadual / IBS municipal, percentuais de redução e base (valor total ou base própria), valores de reembolso/repasse.

Cada bloco mostra a prévia do cálculo com um valor de exemplo, para conferir antes de emitir.

### 2. Serviço aponta para o cenário

No cadastro de serviços (catálogo fiscal, área da contabilidade) entra o campo **Cenário fiscal de serviço**. Ao escolher, o serviço herda toda a tributação do cenário; os campos de alíquota do serviço passam a ser exibidos como somente-leitura herdados, com opção explícita de "sobrescrever neste serviço" para casos pontuais.

Serviço sem cenário e sem alíquotas próprias passa a ser sinalizado como "tributação pendente" na listagem.

### 3. Emissão aplica o cenário e destaca tudo

No momento da emissão (avulsa, em lote, Lava-Jato, pedidos):

- Resolve o cenário do serviço (ou o cenário padrão da empresa quando o serviço não tem), calcula base e valores conforme as regras — inclusive as condicionais de retenção, usando o tipo de tomador (PF/PJ) e o valor da nota.
- Envia à Spedy, além do que já vai hoje: CST PIS/COFINS, base de cálculo de PIS/COFINS, valores de PIS e COFINS, IRRF, contribuições sociais retidas, contribuição previdenciária retida, descrição das contribuições retidas e o bloco IBS/CBS completo.
- A tela de emissão mostra o resumo dos tributos calculados antes de confirmar, e bloqueia com aviso claro quando o cenário exigir dado que está faltando (ex.: CST ou cClassTrib do IBS/CBS ausentes).
- O que foi apurado fica gravado na nota, para conferência e para a reemissão.

### 4. Cenários prontos por regime

Ao criar o primeiro cenário, oferecer modelos pré-preenchidos: Simples Nacional (PIS/COFINS por CST 49/sem destaque, ISS pela alíquota do anexo), Lucro Presumido e Lucro Real (PIS/COFINS 0,65/3,00 ou 1,65/7,60, IRRF 1,5%, CSLL/PIS/COFINS retidos 4,65% acima do mínimo legal), MEI.

## Detalhes técnicos

- Migração: nova tabela `public.service_fiscal_scenarios` (company_id, nome, descricao, regime, ativo, is_default, blocos `iss`, `pis_cofins`, `retencoes`, `ibs_cbs` em `jsonb`, created/updated_by, timestamps) com GRANT para `authenticated`/`service_role`, RLS por `can_access_company(company_id)` e trigger de `updated_at`. Coluna nova `service_catalog.service_fiscal_scenario_id UUID REFERENCES service_fiscal_scenarios(id) ON DELETE SET NULL` e `tax_overrides jsonb`.
- Novo `src/lib/fiscal/serviceScenario.ts`: resolução do cenário + cálculo determinístico (base ISS, base PIS/COFINS, valores, retenções condicionais, IBS/CBS), reutilizado no cliente e espelhado na edge function.
- Novo hook `src/hooks/useServiceFiscalScenarios.ts` e componentes `ServiceFiscalScenarioList/Editor` em `src/components/app/empresas/fiscal/`, plugados em `ConfiguracaoImpostosTab.tsx` como abas Produtos/Serviços.
- `ServiceCatalogManager.tsx`: seletor de cenário na aba Tributos (modo contabilidade) + estado herdado/sobrescrito.
- `emit-spedy-service-invoice/index.ts`: carregar o cenário pelo `service_catalog_id`/padrão, calcular e enviar `cstPisCofins`, `pisCofinsBaseTax`, `pisAmount`/`cofinsAmount`, `irAmount`, `socialContributionsWithheldDescription`, `inssAmount` e o objeto `ibsCbs`; persistir os valores apurados em `fiscal_invoices`.
- `EmitServiceInvoiceDialog.tsx` / `BatchEmitServiceInvoiceDialog.tsx` / `NotaFiscalDialog.tsx`: painel de resumo dos tributos e validação prévia.
- Validação: typecheck, `deno check` da função e conferência do payload gravado em `spedy_integration_logs` após uma emissão de teste em homologação.

## Fora do escopo

- Não altera a emissão de NF-e de produtos nem os cenários de produto existentes.
- Não recalcula notas já emitidas.
