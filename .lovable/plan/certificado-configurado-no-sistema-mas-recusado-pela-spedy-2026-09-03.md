# Certificado "configurado" no sistema, mas recusado pela Spedy

## O que está acontecendo

Na tela Fiscal, os indicadores "Certificado enviado" e "Certificado válido" vêm apenas de colunas locais da tabela `companies` (`certificate_status`, `certificate_uploaded_at`), preenchidas no momento do upload. Eles **não** consultam a Spedy.

Para a SKYLINK, esses campos foram gravados em 03/08, quando a integração ainda estava em Homologação; a conexão de Produção só passou a validar hoje (03/09, conforme os logs de `validate_connection`). Como Homologação e Produção são contas separadas na Spedy, o certificado enviado naquela data provavelmente ficou apenas no ambiente de Homologação — por isso a Produção responde "O certificado digital é obrigatório para as notas fiscais recebidas", mesmo com o painel mostrando tudo verde.

Essa é a hipótese mais provável, mas ainda não foi confirmada consultando a Spedy. Por isso o primeiro passo do plano é justamente verificar o certificado direto na API do ambiente ativo.

## O que será feito

1. **Verificação real do certificado na Spedy**
   - Nova ação `check_certificate` na função `spedy-company-config`: consulta o cadastro/certificado da empresa na Spedy usando a chave do ambiente ativo e devolve se existe certificado, titular, documento e validade.
   - Se a Spedy não tiver certificado, o status local é rebaixado (não fica mais "válido" indevidamente).

2. **Status por ambiente**
   - Passar a registrar em qual ambiente (Homologação/Produção) o certificado foi enviado, para o painel deixar de mostrar como válido um certificado que existe só no outro ambiente.
   - O card do Certificado passa a exibir: ambiente do envio, status confirmado pela Spedy e data da última verificação, com botão "Verificar na Spedy".

3. **Reenvio guiado**
   - Quando a verificação apontar ausência no ambiente ativo, o card mostra um aviso direto ("Certificado não encontrado em Produção — reenvie o arquivo .pfx e a senha") com o formulário de upload já em foco.

4. **Mensagem na aba Notas Recebidas**
   - O aviso atual passa a citar o ambiente ativo e a apontar exatamente para o reenvio do certificado naquele ambiente, em vez de sugerir que basta ter certificado cadastrado.

## Detalhes técnicos

- `supabase/functions/spedy-company-config/index.ts`: ação `check_certificate` (GET em `/companies/{spedyId}/certificate`, com fallback para `/companies/{spedyId}/certificates` e `/companies/{spedyId}`), gravando `certificate_status`, `certificate_message`, `certificate_last_validation_at` e o novo campo de ambiente; registro em `company_fiscal_logs`.
- Migração: adicionar `certificate_environment` (text) em `companies` e backfill com o `spedy_environment` vigente no envio; sem alteração de RLS.
- `src/components/app/empresas/FiscalEmissaoTab.tsx`: botão "Verificar na Spedy", exibição do ambiente do certificado e alerta de reenvio; `computeReady` passa a exigir certificado confirmado no ambiente ativo.
- `src/components/cliente/compras/NotasRecebidasTab.tsx`: ajuste apenas do texto do aviso de certificado (o tratamento de erro já implementado permanece).
