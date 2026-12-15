# Importação de serviços por planilha

## Objetivo
Adicionar ao cadastro de Serviços uma importação por Excel ou CSV, vinculada à empresa selecionada e compatível com os modos claro e escuro.

## O que será criado
- Botão **Importar planilha** ao lado de **Novo serviço**.
- Download de um modelo `.xlsx` com aba de serviços, listas de valores aceitos e instruções.
- Leitura de `.xlsx`, `.xls` e `.csv` no navegador, sem enviar o arquivo para armazenamento.
- Tela de revisão com totais de linhas válidas, inválidas, novas e atualizações.
- Validação por linha, destacando erros como nome ausente, preço inválido, unidade/módulo desconhecido e códigos fiscais inválidos.
- Importação em lote no Supabase, sempre usando a empresa atualmente selecionada.
- Identificação de serviço existente primeiro pelo código interno e, quando não houver código, pelo nome; registros encontrados serão atualizados e os demais criados.
- No modo Cliente, a planilha aceitará apenas os campos operacionais. Os campos fiscais existentes continuarão protegidos para edição pela contabilidade.
- Resultado final com quantidade criada, atualizada e rejeitada, além da atualização automática da lista.

## Campos do modelo
- Operacionais: nome, código interno, categoria, unidade, preço, duração, descrição, módulos e status.
- Fiscais, somente para a Contabilidade: emissão de NFS-e, LC 116, códigos municipal e nacional, CNAE, NBS, tipo/local de tributação, alíquotas, retenções e cenário fiscal.

## Detalhes técnicos
- Criar um utilitário dedicado para gerar, interpretar e validar a planilha.
- Reutilizar a biblioteca Excel já instalada no projeto.
- Fazer gravação em lotes e preservar campos não informados ao atualizar registros existentes.
- Reutilizar os componentes visuais e as mensagens já adotadas pelo sistema.
- Validar tipos e o fluxo visual final, incluindo o modo escuro.
