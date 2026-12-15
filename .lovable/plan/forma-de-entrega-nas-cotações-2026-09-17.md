# Forma de entrega nas cotações

## O que será feito

1. Adicionar às cotações um campo específico **Forma de entrega**, separado de prazo, local e valor do frete.
2. Disponibilizar opções objetivas para indicar quem é responsável pela entrega:
   - **Por conta do vendedor (CIF)**
   - **Por conta do comprador (FOB)**
   - **Retirada pelo comprador**
   - **A combinar**
3. Salvar a escolha na cotação e recuperá-la ao editar ou duplicar.
4. Mostrar a forma de entrega nos detalhes da cotação e no PDF, dentro das condições comerciais, próximo ao prazo e local de entrega.
5. Incluir a mesma informação na exportação em planilha para manter os documentos consistentes.

## Detalhes técnicos

- Criar a coluna opcional `delivery_method` em `quotes`, preservando todas as cotações existentes.
- Atualizar o formulário, o rascunho usado pelo PDV e os fluxos de edição/duplicação.
- Atualizar os geradores de PDF e planilha.
- Validar salvamento, reabertura e apresentação do campo.
