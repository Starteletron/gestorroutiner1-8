# Módulo de Cenários Fiscais (Configurações de Impostos)

Novo módulo por empresa para criar Cenários Fiscais e configurar regras de impostos (CFOP, ICMS, ICMS-ST, IPI, PIS, COFINS, DIFAL, FCP, IBS/CBS, IBPT), com hierarquia Produto > NCM > Regra Geral, auditoria e um motor de resolução para uso futuro na emissão de NF-e.

## O que já existe (verificado no banco)

- `products` tem `id`, `company_id`, `sku`, `name`, `ncm` (texto). Hoje: 701 produtos com NCM, 39 NCMs distintos em 3 empresas — essa é a fonte oficial dos NCMs.
- `companies` tem `razao_social`, `nome_fantasia`, `cnpj`, `regime_tributario`, `endereco_cidade`, `endereco_uf`, `tenant_id` — o cabeçalho do cenário usará esses dados reais.
- Permissões já existem: `can_access_company` (leitura) e `can_manage_company_fiscal` (escrita) — serão reutilizadas nas políticas, sem criar regras novas de acesso.
- A aba de configuração da empresa é montada em `config-catalog.tsx`; o novo item **Configuração de Impostos** entra na categoria **Principais**.

## Estrutura de banco (nova)

1. `fiscal_scenarios` — `company_id`, `nome`, `descricao`, `tipos_atividade` (text[]: industria, comercio_varejista, comercio_atacadista, servico, construcao_civil), `ativo`, `created_by`, `updated_by`, timestamps.
2. `fiscal_rules` — campos estruturados para localizar a regra: `scenario_id`, `tax_type` (cfop, icms, icms_st, ipi, pis, cofins, difal, fcp, ibs_cbs, ibpt), `ncm` (nullable), `product_id` (nullable), `uf` (nullable, inclui 'EX'), `is_general_rule`, `priority` (calculada pela especificidade), `ativo`, `params` JSONB com os campos próprios de cada imposto, auditoria (`created_by`/`updated_by`).
   - Índice único parcial sobre (scenario_id, tax_type, coalesce(product_id), coalesce(ncm), coalesce(uf), is_general_rule) para impedir duplicidade; a UI oferece "substituir configuração existente".
3. `fiscal_rule_audit` — histórico: regra, usuário, data/hora, `params` anterior e novo, ação.
4. Nenhuma tabela de NCM é criada: os NCMs vêm de `SELECT DISTINCT ncm FROM products WHERE company_id = ...`. Regras já configuradas permanecem mesmo se o NCM sair do estoque (aparecem marcadas como "fora do estoque atual").
5. GRANTs para `authenticated`/`service_role` + RLS: leitura via `can_access_company`, escrita via `can_manage_company_fiscal`, sempre pela empresa dona do cenário.

## Interface (fiel aos prints enviados)

- Novo item na aba **Principais** do cadastro da empresa: **Configuração de Impostos**.
- **Print 1 — Lista "Cenário de Impostos"**: tabela densa com Situação (Ativo/Inativo), Nome do Cenário, Tipos de Atividade, Inclusão, Alteração, Incluído por, Alterado por; busca, filtro por coluna, ordenação, paginação e painel de ações à direita (Novo, Editar, Ativar/Inativar, Excluir com confirmação). Destaque laranja/dourado como cor de ação.
- **Print 2 — Edição do cenário**: campo Nome, checkboxes de Tipos de Atividade (Indústria, Comércio Varejista, Comércio Atacadista, Serviço, Construção Civil), bloco "Sua Empresa" com dados reais da empresa (razão social, CNPJ, regime tributário, município/UF) e a grade de cartões de impostos com contorno laranja: CFOP, ICMS, ICMS-ST, IPI, PIS, COFINS, DIFAL, FCP, IBS/CBS, IBPT. Cada cartão mostra quantas configurações já existem.
- **Print 3 — Drawer do imposto (lista de NCMs)**: NCMs derivados de `products` da empresa (cada NCM uma vez, com produtos vinculados), coluna Observações com status "Nenhum estado configurado" / "Configurado" / "Utiliza regra geral"; links para configurar outro NCM fora da lista, configurar Regra Geral e criar exceção por produto.
- **Print 4 — Lista de UFs**: as 27 UFs + EX (exterior) em colunas, cada uma com o rótulo "Não preenchido" ou o resumo da configuração; clique abre o formulário daquela UF.
- **Print 5 — Formulário de CFOP por UF**: CFOP de Venda/Revenda e CFOP de Consumo Final, opções de movimentação (baixa de estoque, gera contas a receber), "Remover esta configuração" e botão Confirmar.
- **Print 6 — Formulário de ICMS por UF**: colunas Venda/Revenda, Consumidor Final Contribuinte e Consumidor Final Não Contribuinte, com CST/CSOSN, modalidade de base de cálculo, redução de base, alíquota, desoneração e código de benefício fiscal; links de origem estrangeira e Simples Nacional.
- **Print 7 — Formulário de PIS (e COFINS)**: seleção de CST a partir de lista estruturada com código + descrição oficial, alíquota e base.
- Drawers empilhados: Imposto → NCM → UF → formulário; voltar preserva o contexto de cada nível.
- Estilo ERP conforme os prints: fundo branco/cinza claro, laranja/dourado como cor de destaque via tokens do design system, tabelas densas com cabeçalho e filtros, cantos discretos.


## Motor de resolução

`resolveFiscalRule({ scenarioId, taxType, productId, ncm, origem, ufOrigem, ufDestino, tipoCliente, tipoOperacao })` em `src/lib/fiscal/` retorna os parâmetros aplicáveis **e** a origem da regra (nível + prioridade), seguindo:

```text
1. Produto + UF
2. NCM + UF
3. Produto
4. NCM
5. Regra geral + UF
6. Regra geral
7. Não configurado
```

Nenhuma regra tributária fica no React: componentes só exibem/editam; CSTs, CFOPs, modalidades e demais códigos ficam em catálogos de dados em `src/lib/fiscal/catalogs/`.

## Ordem de implementação

1. Migração do banco (tabelas, índices, GRANTs, RLS, gatilho de auditoria).
2. Hooks de dados + tela de cenários (CRUD completo).
3. Tela do cenário com cartões e drawers encadeados; lista de NCMs derivada de `products`.
4. Formulários por imposto, começando por CFOP e ICMS (com blocos de origem estrangeira e Simples Nacional), depois ICMS-ST, PIS, COFINS, IPI, DIFAL, FCP, IBS/CBS, IBPT — todos usando o mesmo componente genérico dirigido por definição de campos.
5. Regra Geral e exceções por produto.
6. Motor `resolveFiscalRule` + tela de teste/simulação mostrando a origem da regra.

Nada existente é alterado ou removido; o módulo é aditivo.
