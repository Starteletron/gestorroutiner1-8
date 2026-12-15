# Corrigir certificado na emissão de NFS-e

## Diagnóstico confirmado

A recusa não está sendo causada pela validade do arquivo A1 da empresa exibida na tela.

- A emissão foi iniciada para **SKYLINK LTDA**, CNPJ **62.100.089/0001-15**.
- No banco, essa empresa está com certificado **válido**, no ambiente de **Homologação**, válido até **11/12/2026**.
- Porém, a resposta da Spedy mostra que a nota foi enviada como **STARTC TECNOLOGIAS / 65.706.260/0001-22**.
- Portanto, a emissão está usando uma **chave própria da Spedy vinculada a outra empresa**. O município procura o certificado no emitente errado e devolve “O emitente não possui um certificado digital válido”.

## Implementação

1. **Validar a identidade do emitente antes da emissão**
   - Carregar o CNPJ da empresa local junto com o contexto Spedy.
   - Consultar a identidade correspondente à chave própria usada para emitir.
   - Comparar o CNPJ retornado pela Spedy com o CNPJ selecionado no sistema.
   - Nunca enviar a NFS-e quando os CNPJs forem diferentes.

2. **Corrigir automaticamente a chave trocada quando possível**
   - Reconsultar a empresa pelo `spedy_company_id` usando a chave da conta.
   - Substituir no armazenamento seguro a chave própria somente quando a Spedy retornar uma chave completa e o CNPJ conferido for o mesmo.
   - Repetir a emissão uma única vez com a chave corrigida.
   - Se a Spedy devolver a chave mascarada ou não permitir recuperá-la, limpar a associação inválida e informar exatamente que a chave própria da SKYLINK precisa ser vinculada novamente, sem criar outra nota.

3. **Fazer uma verificação real do certificado**
   - Parar de considerar apenas o status local como prova suficiente.
   - Antes de emitir, confirmar na conta e no ambiente corretos da Spedy que o certificado pertence ao mesmo CNPJ, está presente e não está vencido.
   - Diferenciar claramente: chave de outra empresa, certificado ausente, certificado de outro CNPJ, ambiente divergente e certificado vencido.

4. **Evitar novas recusas e melhorar a mensagem**
   - Bloquear a emissão antes do envio quando a identidade da chave, empresa e certificado não coincidirem.
   - Mostrar no diálogo os dois CNPJs quando houver divergência, com orientação objetiva para corrigir em Empresa → Configurações → Finanças.
   - Registrar no log fiscal a origem da chave utilizada, o CNPJ esperado e o CNPJ identificado, sem registrar a chave secreta.

5. **Validar o fluxo completo**
   - Testar a função com empresa/chave compatíveis e incompatíveis.
   - Confirmar que uma chave da STARTC não consegue mais emitir uma nota da SKYLINK.
   - Verificar que a emissão correta utiliza o CNPJ **62.100.089/0001-15** e só então segue para autorização municipal.

## Arquivos principais

- `supabase/functions/emit-spedy-service-invoice/index.ts`
- `supabase/functions/_shared/spedy-key.ts`
- `supabase/functions/spedy-company-config/index.ts`
- `src/components/cliente/NotaFiscalDialog.tsx`
