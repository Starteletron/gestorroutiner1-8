# Corrigir anexos de guias no Fiscal

## Problema confirmado

O arquivo é enviado ao armazenamento e o sistema já mostra “Arquivo enviado”, mas esse aviso não significa que a guia foi vinculada ao imposto. O vínculo só é gravado depois, ao clicar em **Salvar**, e esse botão depende também de valor, vencimento e competência. Se a janela for fechada antes disso, o arquivo enviado desaparece da tela porque nunca foi associado ao registro da guia.

## Correção

1. **Salvar o anexo de forma confiável**
   - Manter o arquivo selecionado visível na janela e somente confirmar sucesso quando o vínculo com a guia também estiver gravado.
   - Ao clicar em **Salvar**, confirmar no banco o registro atualizado e usar esse retorno para atualizar a tela imediatamente.

2. **Evitar falso sucesso e perda silenciosa**
   - Trocar o aviso prematuro por uma mensagem de upload concluído aguardando salvamento.
   - Impedir que a janela seja fechada sem aviso quando existir um arquivo novo ainda não salvo.
   - Se o salvamento falhar, mostrar o motivo real e remover o arquivo enviado sem vínculo, evitando arquivos órfãos.

3. **Visualização durável**
   - Guardar o caminho permanente do arquivo, em vez de depender de um link temporário assinado.
   - Gerar um novo acesso seguro ao clicar em **Ver**, garantindo que a guia continue abrindo depois que o link temporário expirar.

4. **Atualização das telas relacionadas**
   - Atualizar as listas, o andamento do Fiscal e a área do cliente após salvar, sem precisar recarregar a página.
   - Preservar valor, vencimento, competência e demais dados já informados.

## Validação

- Anexar uma guia, salvar, fechar e reabrir a tela.
- Confirmar que o botão **Ver** aparece imediatamente e abre o arquivo.
- Recarregar a página e confirmar que a guia permanece vinculada.
- Testar falha de salvamento para garantir mensagem correta e limpeza do arquivo sem vínculo.
