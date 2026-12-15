# Aba "Tributos" do serviço coerente com a NFS-e

Hoje, ao selecionar um cenário fiscal na edição do serviço, a tela mostra um resumo curto (ISS, CST, PIS/COFINS, IRRF sobre R$ 1.000) e, logo abaixo, campos editáveis de retenções federais que **não são usados** na emissão quando há cenário. Isso confunde: os números da tela não são os que vão para a nota.

## O que muda

1. **Resumo do cenário passa a ser a prévia real da nota**
   - Valor de exemplo editável (inicia com o preço/valor sugerido do serviço, ou R$ 1.000 se vazio) e um seletor "Tomador: Pessoa jurídica / Pessoa física", porque as retenções dependem disso.
   - Blocos organizados como na nota:
     - **ISS**: tipo de tributação, local de incidência, alíquota (ou aviso "alíquota definida pelo município — regime não optante do Simples"), base e valor, indicação destacado/retido.
     - **PIS/COFINS destacados**: CST, base (com o modo de base usado), alíquotas e valores.
     - **Retenções do tomador**: IR, CSLL, PIS, COFINS, INSS, ISS — só as efetivamente retidas ficam em destaque; as não retidas aparecem como "não retido" com o motivo (modo nunca reter / abaixo do mínimo). Total retido e valor líquido a receber.
     - **IBS/CBS**: quando habilitado, CST, cClassTrib, NBS, base (com a fórmula aplicada), alíquotas efetivas e valores de CBS, IBS UF e IBS Município; quando desabilitado, "não destacado".
   - Todos os valores vêm do mesmo `computeScenarioTaxes` usado na emissão, para não haver divergência entre tela e nota.

2. **Campos manuais deixam de competir com o cenário**
   - Com cenário selecionado, o bloco "Retenções federais padrão" e a alíquota de ISS da aba Fiscal ficam desabilitados, com o rótulo "definido pelo cenário" e um link/atalho de texto para Empresa › Configuração de Impostos › Serviços.
   - Sem cenário, tudo permanece editável exatamente como hoje.

3. **Coerência visível**
   - Aviso quando o regime do cenário difere do regime tributário da empresa.
   - Aviso quando o cenário informa alíquota de ISS mas o regime não permite informá-la na DPS (não optante do Simples) — mesma regra já aplicada na emissão.

## Escopo técnico

- Arquivo alterado: `src/components/fiscal/ServiceCatalogManager.tsx` (apresentação e estados de edição da aba Tributos).
- Reutiliza `computeScenarioTaxes` e `issRateAllowed` de `src/lib/fiscal/serviceScenario.ts`; nenhuma regra de cálculo é alterada.
- Nenhuma mudança de banco, de edge function ou do payload enviado à Spedy.
