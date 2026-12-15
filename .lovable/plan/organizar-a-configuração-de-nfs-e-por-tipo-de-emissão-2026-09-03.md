# Organizar a Configuração de NFS-e por tipo de emissão

Hoje o card mostra todos os campos ao mesmo tempo, mesmo quando o tipo de emissão escolhido não usa aquele dado (ex.: usuário/senha da prefeitura no Ambiente Nacional). A mudança é só de tela: nenhum campo é apagado do banco e nenhuma lógica de emissão muda.

## O que muda

1. **Campos exibidos conforme o "Tipo de emissão"**

   - **Ambiente Nacional da NFS-e (annfs)** — emissão pelo padrão nacional, autenticada pelo certificado digital A1 já enviado à Spedy. Mostra apenas: município de prestação, padrões tributários (LC 116, código municipal, CNAE, tributação, local do ISS, alíquota) e envio de e-mail ao tomador. Um aviso curto explica que as credenciais são substituídas pelo certificado digital.
   - **Sistema próprio da prefeitura (website)** — mostra provedor/prefeitura, usuário, senha, série do RPS, próximo RPS, nº de autorização e nº do lote, além de município e padrões tributários.
   - **Ambiente alternativo do provedor (alt)** — mostra provedor, usuário, senha e município/padrões; RPS e nº de autorização ficam em um bloco "Campos opcionais do provedor" recolhível, porque nem todo provedor exige.

   Campos escondidos mantêm o valor já salvo — nada é limpo ao trocar o tipo.

2. **Botões de ajuda (ícone "?") em cada campo**, abrindo um balão curto com onde obter a informação:
   - Tipo de emissão: como a Spedy classifica o provedor do município.
   - Provedor / prefeitura: nome do sistema da prefeitura (retornado ao consultar o município na Spedy).
   - Usuário / senha: login usado no portal da prefeitura para emitir nota.
   - Série do RPS / Próximo RPS: fornecidos pela prefeitura ao habilitar a emissão eletrônica; devem continuar a sequência já usada.
   - Nº de autorização / Nº do lote: exigidos por alguns municípios, informados no credenciamento.
   - Município de prestação: buscado na base da Spedy; preenche cidade, código IBGE e UF.
   - LC 116 / Código municipal / CNAE: item da Lei Complementar 116, o código equivalente na tabela da prefeitura e o CNAE do serviço no cadastro da empresa.
   - Tributação, Local do ISS, Alíquota: regra tributária padrão, sobrescrita por serviço no catálogo.

3. **Organização visual em seções nomeadas**: "Como a nota é emitida", "Credenciais da prefeitura" (só quando aplicável), "Numeração (RPS)" (só quando aplicável), "Município de prestação", "Padrões tributários" e "Entrega da nota".

4. **Estado do que falta**: um resumo curto no topo listando apenas os campos obrigatórios do tipo escolhido que ainda estão vazios, para o usuário saber o que resta preencher antes de "Enviar para a Spedy".

## Detalhes técnicos

Alterações apenas em `src/components/fiscal/ServiceInvoiceSettingsCard.tsx`: derivar do `form.issue_type` quais blocos renderizar, agrupar os campos em seções, e adicionar um pequeno componente local de ajuda (Popover do shadcn com ícone `HelpCircle`). O `handleSave` continua enviando o mesmo payload; campos ocultos são enviados com o valor atual do estado.
