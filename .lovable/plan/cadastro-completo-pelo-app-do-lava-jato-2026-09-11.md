# Cadastro completo pelo app do Lava-Jato

## Objetivo

Transformar a leitura da placa no início de um cadastro completo: quando a placa não existir, o operador cadastra o cliente, o veículo e suas preferências de atendimento sem sair do app. Nas visitas seguintes, essas preferências aparecem como sugestão, sem impedir alterações.

## Fluxo no aplicativo

1. **Ler ou digitar a placa** como já acontece hoje.
2. Se a placa existir, mostrar o resumo do cliente e do veículo, com opção de editar os dados antes de continuar.
3. Se a placa for nova, abrir um cadastro mobile dividido em blocos curtos:
   - **Cliente:** nome, celular, CPF/CNPJ e e-mail.
   - **Endereço:** CEP, rua, número, complemento, bairro, cidade e estado.
   - **Veículo:** placa já preenchida, marca, modelo, cor, ano e tipo.
   - **Preferências do lava-jato:** serviço padrão, valor padrão, condutor padrão e observações.
   - **Uso interno:** observações internas, visíveis somente aos operadores autorizados.
4. O condutor virá inicialmente como **“o próprio cliente”**; o operador poderá informar outro nome e telefone quando necessário.
5. Após salvar, seguir diretamente para a escolha dos serviços e abertura da lavagem.

## Comportamento nas próximas lavagens

- Ao ler novamente a placa, mostrar cliente, veículo, histórico e preferências salvas.
- Serviço e valor padrão aparecerão destacados como **sugestão**.
- O operador deverá confirmar a aplicação da sugestão; poderá trocar o serviço ou alterar o valor para aquela lavagem.
- A alteração pontual da lavagem não substituirá o padrão salvo sem uma ação explícita de edição.
- O condutor sugerido será o cliente, ou o condutor alternativo salvo no veículo.

## Persistência e segurança

- Manter `pdv_customers` como cadastro único do cliente, evitando duplicidade com o PDV.
- Manter os dados do automóvel em `lavajato_vehicles`, vinculados ao cliente e à empresa.
- Acrescentar ao veículo os dados operacionais que hoje não existem: serviço padrão, valor padrão, indicador de que o cliente é o condutor, nome/telefone do condutor alternativo e observação interna separada.
- Relacionar o serviço padrão ao catálogo de serviços do próprio lava-jato e impedir vínculos entre empresas diferentes.
- Aplicar GRANTs e RLS compatíveis com as regras atuais: somente membros autorizados da empresa podem consultar ou alterar os dados.
- Validar no app e no banco: placa brasileira, CPF/CNPJ quando preenchido, e-mail, celular, CEP, ano, valor não negativo e campos com limites de tamanho.
- Evitar placa duplicada e, antes de criar um cliente, procurar correspondência por CPF/CNPJ e celular dentro da mesma empresa para oferecer o vínculo ao cadastro existente.

## Integração com as telas existentes

- Atualizar o formulário do app `/lj/<slug>` para criar e editar o cadastro completo.
- Centralizar a gravação do cliente, veículo e preferências para que o app mobile e o painel do Lava-Jato usem as mesmas regras.
- Atualizar a busca de veículos para carregar também as preferências e os dados completos necessários do cliente.
- Preencher a tela de serviços com a sugestão salva, sem seleção automática definitiva.
- Após salvar ou editar, atualizar imediatamente as listas de clientes e veículos no app e no painel.

## Verificação

- Testar placa nova, placa existente, cliente existente com carro novo e tentativa de placa duplicada.
- Confirmar que serviço e valor aparecem apenas como sugestão e continuam editáveis na lavagem.
- Confirmar que os dados aparecem tanto no app quanto no cadastro central de clientes, sem registros duplicados.
- Conferir permissões entre empresas e o uso em tela de celular.
- Executar validação de tipos e testes direcionados do fluxo de cadastro.
