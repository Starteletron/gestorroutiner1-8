# Corrigir a exibição de IBS/CBS na NFS-e

## Diagnóstico confirmado

A nota nº 7 foi autorizada, mas o PDF e o XML deixaram o bloco **Tributação IBS/CBS** vazio.

O sistema enviou corretamente à Spedy:

- CST `000` e classificação `000001` (representados pela API como `0` e `1`);
- código da operação `030101` e NBS `122051900`;
- base IBS/CBS de R$ 90,75;
- CBS 0,90% = R$ 0,82;
- IBS Estadual 0,10% = R$ 0,09;
- IBS Municipal 0,00% = R$ 0,00.

A Spedy aceitou e devolveu esses dados na consulta da nota. Porém, o XML autorizado não contém o grupo IBS/CBS: contém somente PIS/COFINS e os totais aproximados federal/estadual/municipal. A consulta oficial de municípios da própria Spedy informa para São Luís/MA:

- provedor: DSF;
- `supportsTaxReform: false`;
- `useNationalLayout: false`;
- Ambiente Nacional disponível somente para `simplesNacional`, enquanto a empresa está em Lucro Real.

Portanto, o problema não é mais o cálculo nem a montagem do payload: é a capacidade informada pela Spedy para esse município/provedor. A Spedy guarda os campos recebidos, mas não os transforma no grupo IBS/CBS do XML.

## O que será alterado

### 1. Validar a capacidade do município antes da emissão

- Consultar os recursos do município configurado antes de montar a nota.
- Quando o cenário tiver IBS/CBS habilitado e a Spedy retornar `supportsTaxReform: false`, mostrar um aviso claro antes de emitir.
- O aviso explicará que os valores podem aparecer apenas como tributos aproximados, mas não no quadro IBS/CBS do XML/PDF enquanto a integração da Spedy para o município não suportar a reforma tributária.

### 2. Evitar falsa confirmação na tela

- Na prévia de tributos, separar:
  - **calculado pelo cenário**;
  - **suportado para envio pelo município/provedor**.
- Exibir o provedor identificado, o tipo de leiaute e o suporte à reforma tributária.
- Não apresentar “será destacado na nota” quando a API do município declarar que não suporta IBS/CBS.

### 3. Reforçar a conferência após a autorização

- No painel “Conferir tributos”, comparar automaticamente:
  - valores calculados;
  - payload enviado;
  - resposta da Spedy;
  - presença real do grupo IBS/CBS no XML.
- Se a Spedy devolver os valores, mas o XML omitir o grupo, mostrar o diagnóstico “Spedy/provedor não gerou IBS/CBS no XML”, sem indicar erro no cenário.

### 4. Manter o envio preparado para ativação da Spedy

- Preservar o bloco IBS/CBS já enviado, pois ele segue o contrato atual da API e a Spedy o devolve corretamente.
- Assim que `supportsTaxReform` passar a `true` para São Luís, a emissão poderá destacar IBS/CBS sem recadastrar o cenário.
- Não alterar os cálculos de ISS, PIS, COFINS, retenções ou valores aproximados.

## Validação

- Conferir a nota nº 7 e detectar que o payload contém IBS/CBS, mas o XML não.
- Confirmar na interface a indicação `São Luís / DSF — IBS/CBS ainda não suportado pela Spedy`.
- Garantir que PIS/COFINS e totais aproximados continuem sendo enviados normalmente.
- Testar um município com `supportsTaxReform: true`, quando disponível, para confirmar que o bloqueio/aviso depende da capacidade retornada pela API.

## Limite externo

Nenhuma alteração no sistema consegue inserir IBS/CBS no XML autorizado quando a integração da Spedy para o município declara `supportsTaxReform: false` e remove esse grupo. A correção deixa isso transparente, evita emissões com expectativa incorreta e mantém o sistema pronto para quando a Spedy habilitar o recurso.
