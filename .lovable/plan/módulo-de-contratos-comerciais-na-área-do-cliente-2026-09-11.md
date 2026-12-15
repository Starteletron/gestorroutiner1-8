# Módulo de Contratos comerciais na área do cliente

O item **Contratos** já existe nas permissões, mas não aparece porque ainda não foi ligado ao menu, às rotas ou a uma página funcional. A entrega corrigirá essa ausência e criará um módulo completo para contratos de compra, venda e convênios.

## 1. Acesso e navegação

- Adicionar **Contratos** ao menu da área do cliente quando o usuário tiver essa permissão habilitada.
- Criar a página `/cliente/contratos` e incluir a rota na proteção de acesso existente.
- Manter o controle por empresa: cada usuário vê e altera somente contratos das empresas às quais possui acesso.

## 2. Visão geral dos contratos

- Exibir uma listagem confortável no celular e no computador, sem um grande card envolvendo toda a tela.
- Cada contrato mostrará número, contraparte, tipo, vigência, valor contratado, saldo, próxima cobrança e situação.
- Incluir pesquisa por número, cliente/fornecedor e descrição.
- Incluir filtros combináveis por tipo (**Compra**, **Venda** e **Convênio**), situação, vigência e cobrança.
- Disponibilizar ações para visualizar, editar, suspender, encerrar e acessar o histórico.

## 3. Cadastro e edição

O formulário será dividido em etapas curtas:

1. **Identificação**: tipo, número, título, empresa, cliente ou fornecedor e responsáveis.
2. **Vigência**: início, fim, renovação, situação e observações.
3. **Itens**: adicionar serviços e produtos já cadastrados, com quantidade, valor padrão, desconto ou acréscimo editável e valor final.
4. **Cobrança**: prazo para pagamento após a prestação/venda, forma prevista, condição e possibilidade de parcelamento.
5. **Documento**: anexar PDF ou imagem do contrato assinado, substituir o arquivo e consultar versões anteriores.

- Convênio será tratado como uma modalidade de contrato de venda.
- Um contrato poderá misturar serviços e produtos.
- Totais serão recalculados e validados antes de salvar; desconto não poderá tornar o item negativo.

## 4. Prestação, venda e contas a receber

- O contrato assinado não criará uma cobrança imediatamente.
- Dentro do contrato haverá a ação **Registrar atendimento/venda** para escolher os itens efetivamente prestados ou vendidos, quantidades, data e valores finais.
- O vencimento será calculado a partir da data do atendimento/venda e do prazo configurado no contrato, com opção de ajuste antes da confirmação.
- A confirmação criará a venda/prestação e sua conta a receber usando o fluxo financeiro já existente.
- A conta aparecerá em **Financeiro > Contas a Receber**, com origem e número do contrato, cliente, vencimento, saldo e histórico de pagamentos.
- Pagamentos parciais, quitação e comprovantes continuarão usando o processo atual de baixa, evitando um segundo controle financeiro paralelo.
- Cada atendimento/venda terá uma chave única para impedir cobranças duplicadas em cliques repetidos ou reprocessamentos.
- Contratos de compra serão cadastrados e acompanhados no módulo; esta entrega não criará contas a pagar automaticamente, pois a automação financeira solicitada foi para recebimentos após prestação ou venda.

## 5. Histórico e acompanhamento

- Detalhe do contrato com abas de resumo, itens, atendimentos/vendas, cobranças, documentos e histórico.
- Mostrar contratado, já executado, já recebido e saldo restante por item e no total.
- Registrar alterações importantes: criação, edição de valores, troca de situação, inclusão/substituição de documento e geração de cobrança.
- Alertas visuais para contratos próximos do fim, encerrados, com saldo esgotado ou com recebimentos vencidos.

## 6. Estrutura e segurança

- Criar estruturas próprias para contratos, itens, execuções e histórico, relacionadas à empresa e aos catálogos existentes de produtos e serviços.
- Relacionar vendas/contas a receber à execução e ao contrato de origem, sem duplicar lançamentos financeiros.
- Guardar documentos em espaço privado, com acesso somente a membros autorizados da empresa.
- Aplicar permissões no banco para leitura e gestão por empresa, com acesso administrativo interno conforme as regras atuais.
- Validar todos os campos no formulário e no banco, incluindo valores, datas, quantidades, tipo de item e vínculos com a empresa.
- Criar índices para empresa, situação, contraparte, vigência e vencimento, mantendo a listagem rápida.

## 7. Validação final

- Verificar que o módulo aparece apenas para quem possui a permissão **Contratos**.
- Testar criação e edição dos três tipos de contrato com serviço, produto, desconto e acréscimo.
- Testar anexos, pesquisa, filtros e uso no celular.
- Confirmar que o contrato não gera cobrança na assinatura e que o atendimento/venda gera uma única conta a receber com vencimento correto.
- Confirmar pagamento parcial e total, comprovante, atualização do saldo do contrato e isolamento entre empresas.

## Detalhes técnicos

- Frontend: integrar `contratos` ao menu/guard de `ClientLayout`, registrar a página em `App.tsx` e criar componentes compactos para lista, formulário, detalhe e registro de atendimento.
- Banco: criar tabelas de contratos comerciais, itens, execuções e auditoria com `GRANT`, RLS, timestamps e relacionamentos; adicionar referência de contrato/execução à venda para rastreabilidade.
- Financeiro: reutilizar `sales`, `sale_items`, `sale_receivable_payments`, `useSaleReceivables` e o padrão idempotente de `sales-to-financeiro.ts`.
- Catálogo: selecionar itens existentes de `service_catalog` e `products`, preservando uma cópia do nome e preço aplicados no contrato para que alterações futuras no catálogo não mudem contratos antigos.
