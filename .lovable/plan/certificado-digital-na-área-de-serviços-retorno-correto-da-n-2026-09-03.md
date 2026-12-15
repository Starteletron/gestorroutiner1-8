# Certificado digital na área de Serviços + retorno correto da NFS-e

## Problema

1. A NFS-e foi recusada ("O emitente não possui um certificado digital válido"), mas a tela mostrou ícone verde e o título "NFS-e enviada ao município" — parece sucesso.
2. O certificado digital A1 só pode ser enviado hoje na área de emissão de nota de comércio (Empresa → Fiscal → Emissão). Quem trabalha em Serviços não tem onde configurar.

## O que será feito

### 1. Resultado da emissão coerente com o status

Na tela de emissão de NFS-e:
- Status recusado/erro passa a exibir ícone e cores de erro, título "NFS-e recusada pelo município" e o motivo em destaque.
- Status autorizado continua verde; em processamento fica neutro/azul.
- Quando o motivo citar certificado, aparece um atalho direto para a configuração do certificado.

### 2. Bloco de Certificado Digital na área de Serviços

Um card de certificado será exibido na configuração de NFS-e (área contábil, Empresa → Configurações → Finanças), reaproveitando exatamente o mesmo mecanismo já usado na emissão de comércio (mesmo envio para a Spedy, mesma empresa, mesmo ambiente). Comportamento:

- Se o certificado já estiver enviado e válido no ambiente ativo: mostra apenas a situação (status, validade, titular, CNPJ, data de envio) e o botão "Verificar na Spedy". Nenhum formulário de reenvio é exibido — não se configura duas vezes.
- Se não houver certificado, se ele estiver vencido ou se tiver sido enviado em outro ambiente (Homologação x Produção): mostra o aviso e o formulário de envio do arquivo .PFX/.P12 + senha.
- O certificado é único por empresa: enviar pela área de Serviços vale também para NF-e/NFC-e e vice-versa.

### 3. Aviso de pendência antes de emitir

No diálogo de NFS-e, se a empresa não tiver certificado válido, aparece um alerta antes do botão de emitir, evitando a tentativa que retorna recusada.

## Detalhes técnicos

- Extrair o bloco "Certificado Digital A1" de `src/components/app/empresas/FiscalEmissaoTab.tsx` para um componente reutilizável `src/components/fiscal/CertificateCard.tsx`, mantendo as ações `upload_certificate` e `validate_certificate` da Edge Function `spedy-company-config` (sem mudança de contrato).
- O componente lê de `companies`: `certificate_status`, `certificate_environment`, `certificate_valid_until`, `certificate_holder_name`, `certificate_document`, `certificate_uploaded_at`, `certificate_last_validation_at`, `certificate_message`, `spedy_environment`, e aplica a mesma regra de "ambiente compatível" já existente.
- `FiscalEmissaoTab.tsx` passa a usar o componente extraído (sem duplicar lógica).
- `ServiceInvoiceSettingsCard.tsx` renderiza o componente em modo compacto no topo da configuração de NFS-e.
- `NotaFiscalDialog.tsx`: estado de resultado por status (`authorized` / `rejected` / demais) e alerta prévio de certificado ausente.
- Sem migração de banco e sem alteração nas Edge Functions.
