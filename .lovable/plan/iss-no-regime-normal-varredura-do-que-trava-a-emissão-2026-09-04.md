# ISS no regime normal + varredura do que trava a emissão

## O que foi verificado agora

- A emissão já omite a alíquota de ISS quando o prestador não é optante do Simples no Ambiente Nacional: em `emit-spedy-service-invoice`, `omitIssRate = issueType === "annfs" && !simples_nacional_optante` e nesse caso `issRate`/`issAmount` não vão no payload.
- Nos dados reais isso está funcionando: a última emissão (04/09 12:29) saiu **autorizada** com `iss_rate = 0`; a rejeição de "não é permitido informar alíquota" foi a tentativa anterior (12:22), antes do ajuste.
- A configuração da empresa hoje: `issue_type = annfs`, `simples_nacional_optante = false`, `default_iss_rate = 5`, `default_national_taxation_code = 080201`, `rps_series = 1`, `rps_next_number = 8`.
- O ponto que você levantou é real na tela: o cenário fiscal de serviço mostra e salva **Alíquota ISS 5%** mesmo com regime "Lucro Real" (é o que aparece no seu print), e o gate da emissão olha só a flag `simples_nacional_optante` das configurações de NFS-e — não o regime do cenário. Se as duas informações divergirem, a alíquota volta a ser enviada e a rejeição volta.

## O que será feito

### 1. Cenário fiscal de serviço coerente com o regime

- Ao escolher um regime que não é Simples/MEI, o campo **Alíquota ISS (%)** fica desabilitado e zerado, com aviso: "No Ambiente Nacional a alíquota de ISS é aplicada pelo município; ela não pode ser informada para prestador não optante do Simples".
- A prévia de cálculo passa a mostrar "ISS: apurado pelo município" em vez de um valor calculado nesses regimes.
- A listagem de cenários mostra "—" na coluna ISS quando a alíquota não é informada.
- Os modelos por regime (`scenarioTemplate`) deixam de sugerir 5% para Lucro Presumido/Real.

### 2. Uma única fonte de verdade para "optante do Simples"

- A emissão passa a considerar não optante quando **qualquer** uma das fontes indicar isso: `service_invoice_settings.simples_nacional_optante`, o regime do cenário fiscal do serviço e `companies.regime_tributario`. Assim, uma configuração desatualizada não reintroduz a rejeição.
- Nas Configurações de NFS-e, um aviso aparece quando a flag do Simples conflita com o regime cadastrado na empresa, com botão para alinhar.

### 3. Validação prévia (preflight) antes de enviar à Spedy

Antes do POST, a emissão bloqueia com mensagem clara — em vez de rejeição técnica — quando:

- o código de tributação nacional não tem 6 dígitos ou está vazio;
- série vazia ou número de DPS menor que 1;
- alíquota de ISS informada com prestador não optante em `annfs`;
- IBS/CBS habilitado sem CST ou sem cClassTrib;
- CST de PIS/COFINS vazio quando há alíquota de PIS/COFINS destacada, ou CST tributado (1/2) com alíquota zero;
- tomador PJ sem CNPJ válido, ou retenção configurada como "reter quando PJ" sem documento do tomador.

### 4. Checklist do que hoje ainda pode derrubar a emissão

Estes itens serão revisados no mesmo passo:

- **Numeração DPS**: hoje o próximo número só avança em erro de duplicidade; passará a avançar também ao autorizar, evitando repetir série+número.
- **Sincronismo com a Spedy**: `issueType` e `environmentType` são conferidos e reenviados; a mensagem de divergência será mantida e o preflight vai abortar antes de gastar número de DPS.
- **Códigos do serviço**: nacional (6 dígitos) e municipal continuam separados, sem conversão automática.
- **Retenções x destaque**: PIS/COFINS destacados e PIS/COFINS retidos passam a ser campos distintos no cenário, para não somar duas vezes na nota.
- **Chave da Spedy**: diagnóstico atual de credencial recusada é mantido.

## Detalhes técnicos

- `src/lib/fiscal/serviceScenario.ts`: `scenarioTemplate` sem ISS para lucro presumido/real; helper `issRateAllowed(regime)`; `computeScenarioTaxes` retorna `iss.informed = false` nesses casos.
- `src/components/app/empresas/fiscal/ServiceFiscalScenariosTab.tsx`: campo ISS desabilitado + aviso, prévia e coluna ajustadas.
- `supabase/functions/emit-spedy-service-invoice/index.ts`: `isSimplesOptante` derivado de settings + cenário + `companies.regime_tributario`; bloco `preflight()` com as validações acima retornando 400 com mensagem em português; `rps_next_number` incrementado após autorização.
- `src/components/fiscal/ServiceInvoiceSettingsCard.tsx`: alerta de divergência de regime.
- Validação: `npx tsgo --noEmit -p tsconfig.json`, `deno check` da função, redeploy e uma emissão de teste conferindo em `fiscal_invoices` que `iss_rate` fica 0 e o status volta autorizado.

## Fora do escopo

- Não altera notas já emitidas nem cenários de produto.
