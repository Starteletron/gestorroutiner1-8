# Correção: número do endereço do destinatário inválido na NF-e

## O que os dados mostram

O erro da Spedy é claro: `Receiver.Address.Number: The field Number must be a string with a maximum length of 10.`

Consultando `pdv_customers`, o campo `endereco_numero` de vários clientes **contém o telefone**, não o número:

```text
DS TECH BRASIL LTDA      | endereco_numero: (99) 8401-9898   | telefone: (vazio)
AGRO J DRONES IMPORTACAO | endereco_numero: (81) 99474-6178  | telefone: (vazio)
INTEGRACAO RURAL         | endereco_numero: (99) 98187-1515  | telefone: (vazio)
```

O padrão se repete: `telefone` está nulo e o telefone foi gravado em `endereco_numero` — deslocamento de coluna em uma importação de clientes. Como esses textos têm 14-15 caracteres, a Spedy recusa o campo (limite de 10).

## Correção

### 1. Sanitizar o endereço antes de enviar à Spedy (correção imediata)

Na função de emissão, ao montar `receiver.address`:
- Se `endereco_numero` tiver formato de telefone (padrão `(dd) ...` ou 10+ dígitos), **não usar como número**: enviar `"S/N"` e, se o cliente não tiver telefone cadastrado, aproveitar esse valor como telefone do destinatário.
- Caso contrário, limpar e truncar em 10 caracteres.
- Aplicar o mesmo tratamento de limites aos demais campos com tamanho máximo (rua, bairro, complemento) para não trocar um erro por outro.
- Mesma sanitização no endereço do emitente (cadastro da empresa na Spedy), que hoje envia `endereco_numero` cru.

### 2. Corrigir os dados dos clientes

Migração de limpeza em `pdv_customers`: onde `endereco_numero` tem cara de telefone, mover o valor para `telefone` (quando vazio) e deixar `endereco_numero` como `S/N`. Assim as próximas emissões e o cadastro do cliente ficam corretos.

### 3. Evitar reincidência no cadastro/importação

- Validar `endereco_numero` no formulário de cliente e no importador de clientes: máximo 10 caracteres e rejeitar valores com formato de telefone.

### 4. Validar

- Reenviar a nota rejeitada e confirmar em `spedy_integration_logs` que o payload sai com número válido e que a resposta da Spedy é autorização (ou, se rejeitar, um motivo diferente da SEFAZ).

## Detalhes técnicos

- `supabase/functions/emit-spedy-product-invoice/index.ts` — bloco `receiverBase.address` (~linha 1008) e payload da empresa (~linha 329).
- Helper de sanitização compartilhado em `supabase/functions/_shared/` para uso nas duas montagens.
- Migração de dados em `pdv_customers` (apenas linhas cujo `endereco_numero` casa com padrão de telefone).
