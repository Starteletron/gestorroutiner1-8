# Separar o que é do cliente e o que é da contabilidade no cadastro de serviços

Hoje o cadastro de serviços (`Serviços` na área do cliente) mostra as abas **Geral, Fiscal, Tributos e Disponibilidade** para todo mundo — o cliente precisa preencher LC 116, código municipal, CNAE, NBS, tributação, local do ISS e alíquotas de ISS/IR/PIS/COFINS/CSLL/INSS. Esses dados são responsabilidade da contabilidade e variam por serviço, e hoje também aparecem duplicados como "padrões" na Configuração de NFS-e.

## Como fica a divisão

**Cliente (área do cliente → Serviços)** cadastra apenas o lado comercial:
- Nome, código interno, categoria, unidade
- Preço padrão e duração estimada
- Descrição padrão do serviço (a que sai na nota)
- Módulos onde o serviço aparece (Lava-Jato, Vendas, Cotações, etc.) e ativo/inativo

As abas **Fiscal** e **Tributos** somem da tela do cliente. No lugar, cada serviço mostra um selo de situação fiscal:
- "Fiscal configurado" quando a contabilidade já preencheu LC 116, código municipal e ISS;
- "Aguardando contabilidade" quando falta algo — com aviso de que a NFS-e desse serviço só será emitida depois que a contabilidade concluir.

Ao criar um serviço novo, o cliente vê uma nota curta: "Os dados fiscais deste serviço serão preenchidos pela contabilidade."

**Contabilidade (Empresa → Configurações → Finanças)** ganha um item novo, **"Catálogo de Serviços (fiscal)"**, com o mesmo cadastro completo: todas as abas, incluindo Fiscal e Tributos, e um filtro rápido "Somente pendentes de configuração fiscal" para achar o que os clientes criaram e ainda não foi tributado.

## Configuração de NFS-e (o que fica lá e o que sai)

Os campos LC 116, código municipal, CNAE, tributação, local do ISS e alíquota que estão na Configuração de NFS-e continuam existindo, mas passam a ser explicitamente **fallback**: são usados só quando o serviço emitido não tiver esses dados próprios. A seção passa a se chamar "Padrões usados quando o serviço não tem configuração fiscal" e ganha um aviso apontando para o catálogo de serviços como lugar correto de configurar caso a caso. Nada é removido do banco, para não quebrar emissões já existentes.

## Detalhes técnicos

- `src/components/fiscal/ServiceCatalogManager.tsx`: nova prop `mode: "client" | "accounting"` (padrão `accounting`). Em `client`, as abas Fiscal/Tributos não são renderizadas, os campos fiscais mantêm os valores atuais do registro no `save` (nada é zerado), a coluna LC 116/ISS da tabela vira uma coluna "Situação fiscal", e o filtro de pendências só aparece em `accounting`.
- `src/pages/cliente/ClienteServicos.tsx`: passa `mode="client"` e ajusta o texto do cabeçalho.
- `src/components/app/empresas/config/config-catalog.tsx`: novo item na categoria "Finanças" renderizando `ServiceCatalogManager` com `mode="accounting"`.
- `src/components/fiscal/ServiceInvoiceSettingsCard.tsx`: renomear/rotular a seção de padrões tributários como fallback e adicionar o aviso.
- Sem alterações de banco de dados nem de lógica de emissão.
