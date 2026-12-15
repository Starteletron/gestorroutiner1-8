# Corrigir a IE do destinatário na emissão Spedy

## Diagnóstico confirmado

Para o CNPJ `13.178.664/0004-30`:

- `tomadores` possui a IE `128677589` e está marcado como contribuinte;
- `pdv_customers` ainda está sem IE e marcado como não contribuinte (`indicador_ie = 9`);
- o payload enviado à Spedy às 20:36 continha `icmsTaxpayer: 9` e não continha `stateTaxNumber`;
- a busca de recuperação existente procura `13178664` com `ILIKE` em uma coluna armazenada como `13.178.664/0004-30`, portanto não encontra o cadastro correto.

A SEFAZ recebe o destinatário como não contribuinte e rejeita a NF-e por ausência de IE.

## Plano de correção

1. **Corrigir a resolução do cadastro fiscal do destinatário**
   - Consultar primeiro o CNPJ completo e exato, aceitando tanto formato pontuado quanto somente dígitos.
   - Restringir a busca à empresa da venda para não misturar clientes de outras empresas.
   - Priorizar o cadastro exato em `tomadores`; usar `pdv_customers` como fonte complementar.
   - Não reutilizar IE de matriz ou de outra filial pela raiz do CNPJ, porque a inscrição estadual é específica de cada estabelecimento.

2. **Montar o payload fiscal de forma coerente**
   - Quando houver IE, enviar `icmsTaxpayer: 1` e `stateTaxNumber: "128677589"`.
   - Quando o cadastro indicar contribuinte mas a IE estiver ausente, bloquear a emissão antes do envio e informar claramente qual cadastro precisa ser corrigido.
   - Impedir que dados antigos do pedido ou sobrescritas do formulário removam a IE encontrada no cadastro fiscal atual.

3. **Sincronizar o cadastro usado pelo PDV**
   - Ao localizar o mesmo CNPJ exato em `tomadores`, usar os dados fiscais atuais na emissão mesmo que o registro de `pdv_customers` esteja desatualizado.
   - Ajustar o fluxo de edição/salvamento para manter IE e indicador de IE consistentes entre o cadastro fiscal e o cliente usado na venda.

4. **Publicar e validar**
   - Republicar `emit-spedy-product-invoice`.
   - Reenviar a NF-e e conferir no log que o destinatário contém `icmsTaxpayer: 1` e `stateTaxNumber: 128677589`.
   - Confirmar que a rejeição 232 não volta a ocorrer e que eventual nova rejeição da SEFAZ seja exibida em português.

## Arquivo principal

- `supabase/functions/emit-spedy-product-invoice/index.ts`
