# Roadmap

- [x] Controle de SN: exibir em coluna própria a nota fiscal que expediu cada número de série
- [x] Controle de SN: manter Avaria e Para uso interno e adicionar a situação Indisponível, fora do estoque disponível
- [x] Competência correta das guias (impostos e parcelamentos): campo `competencia_ref`, sugestão pelo vencimento, exibição no cliente
- [ ] Corrigir o botão de fechar do visualizador de documentos (aguardando detalhe do usuário: em qual tela/diálogo)
- [x] Corrigir autorização ao sincronizar somente as configurações de NFS-e com a Spedy
- [x] NFS-e: enviar `environmentType` no bloco serviceInvoice (corrige rejeição "Ambiente 0" em São Luís) e não avisar chave própria divergente quando o CNPJ confere

- [x] NFS-e: corrigir nDPS=0 (positiveInt, incremento do RPS, explainRejection) — deploy emit-spedy-service-invoice (2026-09-04)
- [x] NFS-e: cTribMun inválido — explainRejection + pré-validação 6 dígitos (annfs) + avisos nas telas (2026-09-04)
- [x] NFS-e: separar cTribNac (6 dígitos) de cTribMun (3 dígitos), reler o catálogo no servidor e remover normalização inventada (2026-09-04)
- [ ] Cenário fiscal de serviço (ISS, PIS/COFINS, retenções, IBS/CBS) + vínculo no catálogo de serviços + destaque na emissão da NFS-e (2026-09-04)
- [ ] Cenário fiscal (produtos): selecionar múltiplos estados e aplicar a mesma regra geral a todos de uma vez (2026-09-04)
- [x] NFS-e: avisar suporte IBS/CBS do município/provedor e diagnosticar presença no XML (2026-09-04)
- [x] NF-e: corrigir rejeição SPD003/178 em pedidos com itens de matriz e filial
- [x] Expedição: listar SNs do Controle de SN nos componentes de kits por modelo equivalente (DB800, C8000 e T25P)
- [x] Expedição: restaurar componentes dos itens importados de matriz/filial
- [x] Expedição: corrigir consulta de SNs que usava campo inexistente no estoque serializado
- [x] Kits: respeitar “Baixar estoque” na montagem, desmontagem, expedição e devolução
- [x] Expedição: corrigir baixa duplicada de estoque (baixa por saldo + ajuste automático) e reparar histórico
- [x] Ferramenta de redução de base ICMS: origem 0–8, importação configurável, dois modos de redução, comparação e memória de cálculo
- [x] Unificar status dos parcelamentos entre Fiscal e Cliente e reparar parcelas divergentes
- [x] Fazer parcelas explicitamente reabertas prevalecerem sobre o contador e eliminar guias duplicadas
- [x] Exibir todos os impostos no Fiscal, incluindo FGTS/INSS/TVI, comprovantes e baixa sincronizada com o Cliente
- [x] Corrigir filtro dos TVIs e compartilhar o vencimento real entre Fiscal e Cliente
- [x] Melhorar formulário de impostos e adicionar pesquisa com filtros na área Fiscal
- [x] Permitir selecionar múltiplos status por checkbox no filtro fiscal
- [x] Permitir edição completa de registros manuais, impostos, parcelamentos e parcelas
- [x] Importar serviços por planilha com modelo, validação, criação e atualização por empresa
- [x] Cadastro completo de cliente e veículo pelo app do Lava-Jato, com preferências sugeridas
- [x] Lava-Jato: permitir cadastrar cliente sem informar CEP
- [x] Lava-Jato: permitir que operadores autorizados cadastrem clientes sem violar as regras de acesso
- [x] Lava-Jato: adicionar acesso à Área do cliente na navegação inferior do aplicativo
- [x] Lava-Jato administrativo: reorganizar indicadores, navegação, fila e configurações para uso nativo no celular
- [x] Lava-Jato: permitir excluir clientes da lista preservando o histórico de lavagens
- [x] Primeira etapa mobile nativa: listas e formulários compactos em Serviços e Clientes
- [x] Serviços no celular: remover o contêiner único e exibir cada serviço em um cartão separado
- [x] Lava-Jato: preencher o valor padrão ao selecionar o serviço no cadastro do cliente
- [x] Clientes no celular: lista livre premium, busca e ações compactas, cartões individuais e cadastro flutuante
- [x] Serviços no celular: aplicar o mesmo padrão premium de Clientes, com filtro compacto e cadastro flutuante
- [x] Serviços no celular: remover o contêiner estrutural que limitava os cartões da lista
- [x] Modo claro: suavizar fundo, cartões, campos e bordas com cinza frio menos brilhante
- [x] Lava-Jato: permitir alternar entre modo claro e escuro com preferência salva no aparelho
- [x] Lava-Jato: refinar o modo claro com fundo azul-gelo, cartões claros e contraste reforçado
- [x] Lava-Jato: simplificar edição de cliente para preferências e organizar seleção móvel de serviços com pesquisa
- [x] Lava-Jato: aplicar serviço padrão automaticamente e mostrar outros serviços somente por pesquisa

- [x] Contratos comerciais: compras, vendas e convênios com itens, anexos e contas a receber após execução
- [x] Contratos com vários clientes e seleção automática no fiado do Lava-Jato e PDV, com vencimento e receita pendente
- [x] Contas a Receber: detalhar contrato, execução, cliente, empresa, itens e recebimentos para análise
- [x] Lava-Jato: gerar contas a receber somente após finalizar o serviço e removê-las ao cancelar a ordem
- [x] NF-e rejeitada: impedir número previsto de aparecer como nota emitida em Cotações, Armazém e Logística
- [x] Pedidos financeiros: liberar anexo manual sem validações da Spedy, mantendo a escolha obrigatória da empresa emitente
- [x] Gestão de Armazém: mostrar e separar somente os itens efetivamente faturados na nota fiscal
- [x] Pedidos financeiros: exibir “Emitida” e selo laranja “Parcial” quando somente parte dos produtos estiver faturada
- [x] Pedidos financeiros: listar todas as empresas dos itens da cotação e permitir uma nota por emitente
- [x] Permitir configurar verificação em duas etapas por acesso empresarial, mantendo proteção padrão
- [x] Permitir editar a verificação em duas etapas nos acessos empresariais existentes
- [x] Corrigir login sem código para respeitar vínculos antigos por usuário ou e-mail
- [x] Garantir login direto para todo acesso externo com verificação em duas etapas desmarcada
- [x] Expedição de kits: baixar, cancelar e retornar somente a unidade do kit, sem movimentar componentes
- [x] Expedição de NF: permitir anexar, visualizar e baixar vários termos de autorização
- [x] Expedição de NF: adicionar botão para atualizar os dados exibidos
- [x] Serviços: permitir marcar como adicional e sincronizar com Cadastros > Adicionais
- [x] Dashboard contábil: ignorar obrigações e impostos de módulos desabilitados por empresa
- [x] Analisador de extrato: enviar lançamentos pagos para a Produção e atualizar reimportações sem duplicar
- [x] Regras do analisador de extrato: permitir editar a prioridade na criação e edição
- [x] Analisador de extrato: exibir progresso durante o salvamento dos lançamentos no Financeiro
- [x] Financeiro: adaptar a faixa de seleção ao modo escuro e paginar lançamentos em blocos de 25
- [x] Financeiro: impedir lançamentos importados do extrato de aparecerem em Contas a Pagar

- [x] Impostos: permitir vincular um lançamento financeiro existente ao informar o pagamento
- [x] Financeiro: permitir preencher e exibir horário opcional em coluna própria nos lançamentos
- [x] Analisador de extrato: capturar o horário disponível, mostrá-lo ao lado da data na prévia e enviá-lo ao lançamento financeiro
- [x] Financeiro: ordenar a listagem e o saldo acumulado por data e hora do lançamento
- [x] Financeiro: permitir marcar e desmarcar lançamentos como revisados nas ações
- [x] Lava-Jato: impedir tela em branco durante atualizações e oferecer atualização segura do aplicativo
- [x] Financeiro: permitir incluir na listagem os lançamentos feitos na tela inicial do aplicativo
- [x] Despesas do aplicativo: lançamento financeiro automático ou manual, sem duplicidade
- [x] Despesas do aplicativo: sincronizar edições com o lançamento financeiro já vinculado
- [x] Financeiro: atualizar a despesa de origem e o lançamento vinculado ao editar pela Produção

- [x] Analisador de extrato: permitir vincular pela lista de Movimentações, com troca e remoção do vínculo
- [x] Financeiro interno: unificar o modo escuro com o botão lateral, remover o alternador do topo e corrigir o contraste
- [x] Cotações: incluir forma de entrega e INCOTERM/local no cadastro, detalhes, PDF e planilha
- [x] PDF da cotação: valores unitário e final com desconto; totais próprios por matriz/filial, sem total combinado quando separadas (testes, downloads e inspeção visual)
- [x] Despesas do aplicativo: exigir forma de pagamento e levá-la ao lançamento financeiro
- [x] Financeiro: impedir lançamentos vinculados de serem gravados em empresa diferente da origem
- [x] Expedição de NF: separar e permitir atualizar a data da expedição e a data de emissão da nota
- [x] Contabilidade: remover notificações de lançamentos financeiros de clientes, preservando solicitações e avisos fiscais
- [x] Lava-Jato: permitir excluir vendas do histórico com confirmação e remoção segura dos vínculos financeiros
- [x] Lava-Jato: melhorar contraste, expandir cartões da fila e gerenciar adicionais na própria lavagem
- [x] Lava-Jato: classificar formas de pagamento que geram receita e manter serviços de fidelidade no histórico sem entrada no caixa
- [x] Financeiro: separar saldo inicial bancário com nome do banco, dinheiro inicial e saldo final de caixa em espécie
- [x] Fiscal: manter guias anexadas após salvar, atualizar a visualização imediatamente e evitar falso sucesso no upload
- [x] Fiscal: vincular guia de parcela atrasada ao mês exibido sem confundir com a competência fiscal

- [x] Lava-Jato: reestruturar a área administrativa com navegação lateral, indicadores, operação e financeiro conforme a referência
- [x] Lava-Jato: permitir pagamento dividido entre duas ou mais formas com baixa financeira separada

## WhatsApp (UAZAPI) MVP
- [x] Tabelas, RLS, Edge Functions whatsapp-api / whatsapp-webhook, cartões em Configurações (escritório) e Lava-Jato (empresa)
- [ ] Testes funcionais TENANT/COMPANY e 403 reais — aguardando UAZAPI_BASE_URL e UAZAPI_ADMIN_TOKEN

## Recuperação das novidades do Lava-Jato
- [x] Restaurar forma de pagamento prevista nas duas telas de entrada.
- [x] Restaurar início com lavador, responsáveis pelos adicionais e execução por etapas.
- [x] Restaurar consulta de comissões e vigências com as funções existentes.
- [x] Disponibilizar checklist e fotos antes/depois preservando arquivos privados.
- [x] Validar pagamentos divididos e impedir A Prazo em lavagens abertas à vista.
- [x] Testar regras e telas com dados simulados no computador e celular; salvar no Git.
- [ ] Conferir operação real autenticada (pagamentos, fotos e vigências) — sessão não disponível para testes deste projeto externo.
- [x] Restaurar a escolha do contrato na abertura da lavagem (app e entrada administrativa), com A Prazo, valores e desconto do contrato.
- [x] Lava-Jato app: escolher o contrato na etapa Cliente em card grande, com "Prosseguir sem contrato", e listar só os serviços do contrato.

## RH: comissão e diária
- [x] Cadastro do funcionário: comissão, diária e benefícios em R$.
- [x] Salários: puxar comissões do Lava-Jato, coluna de diárias e total com diárias.
- [x] Regra da diária confirmada: todo dia com lavagem ou adicional (modo atividade) ou dias informados à mão.
- [ ] Diária pelo ponto: depende do app de ponto que o usuário ainda vai pedir.
- [ ] Mesmo bloco de comissão/diária no cadastro de funcionário da área do escritório (não solicitado ainda).

## RH: pagamentos por funcionário
- [x] Acrescentar filtro diário para histórico de pagamentos e lavagens, mantendo o saldo completo da folha; validado no computador e celular com dados simulados.
- [x] Listar serviços executados e detalhes completos das lavagens na aba lateral; período, responsáveis, vistoria e pagamentos validados com dados simulados no computador e celular.
- [x] Restaurar aba lateral em Salários, período, histórico, saldo e baixa usando o controle financeiro existente.
- [x] Validar filtros e pagamentos parciais na prévia e nos testes (dados simulados).

## Financeiro: Contas a Receber
- [x] Unir vendas a prazo e títulos de contrato/planilha na mesma lista, com resumo (total, vencido, a vencer, recebido), filtros por situação, datas, contrato e pesquisa.
- [x] Baixa total ou parcial dos títulos de contrato e lista de Recebidos com estorno; validado com dados simulados no computador e celular.
- [x] Clique no cliente abre aba lateral com os movimentos; cliente de contrato mostra só o contrato e, dentro dele, as lavagens para baixa (validado com dados simulados).
- [x] Lista mostra só o nome do contrato (lavagens de vários clientes juntas); clique abre a lateral com as lavagens efetuadas (validado com dados simulados).
- [ ] Conferir com a conta real (sessão autenticada não disponível nos testes).
- [ ] Ainda não reconstruído: criar título à mão, importar títulos por planilha, receber com adiantamento do cliente e anexar comprovante em título de contrato — aguardando o usuário confirmar o que usava.
- [x] Unificar recebíveis sem contrato apenas quando os serviços usados pertencem inequivocamente a um contrato; preservar avulsas (testes e prévia com dados simulados).
- [x] Aplicar a confirmação: “Lavagem Geral Sec. Saúde” pertence à Secretaria; unificar sua exibição sem alterar valores ou levar avulsas junto (computador, celular e recebimentos testados).

- [x] Contas a Receber: organizar a lateral em colunas, com detalhes visíveis sem expansão e ações de baixa e estorno preservadas; validado com dados simulados no computador e celular.
- [x] Contratos: criar PROJETA com os serviços "(Projeta)", renomear a Secretaria para Saúde, incluir "Lavagem Geral Sec. Saúde" e vincular os clientes; conferido por consulta aos dados reais.
- [x] Correção: Geovane pertence ao MAX FROTA (11 lavagens "Sec. Saúde" dele vinculadas ao MAX FROTA) e "Lavagem Americana I.V G" incluída no Instituto Viver.
- [x] Lavagens de moto e quadriciclo do Geovane (3, R$ 107,20) vinculadas ao MAX FROTA por confirmação do usuário.

## Área do cliente mobile
- [x] Adaptar início, financeiro, despesas e navegação inferior ao modelo enviado, preservando dados e acesso.
- [x] Conferir telas e ações no celular e verificar que o computador mantém a apresentação atual (dados simulados).
- [x] Notas Fiscais, Impostos e Gestão de Armazém no celular seguindo as referências enviadas; conferido com dados simulados.
- [ ] Botão “Novo Imposto” na tela de Impostos: aguardando o usuário dizer o que ele deve fazer (por enquanto não aparece).

## Abertura da lavagem: pagamento
- [x] Forma de pagamento em destaque no começo da abertura; seleção, validação e gravação conferidas no celular e computador com dados simulados.

## Recuperação: centrais do escritório
- [x] Central SEFAZ: notas capturadas com filtros, detalhe, itens e download do XML; consultas, empresas monitoradas e arquivos importados (testado com dados simulados no computador e celular).
- [x] Central de Mensagens: histórico de WhatsApp com reenvio e nova mensagem por modelo, e-mails enviados, avisos diários aos clientes e modelos de mensagem (testado com dados simulados).
- [ ] Central SEFAZ: botão "Consultar notas" (empresa, mês, entrada/saída, NF-e/NFC-e) feito e testado só com robô simulado; o formato do pedido foi deduzido — aguarda o dono testar com a conta real e dizer a resposta do robô. Ligar/desligar a consulta automática continua sem tela.
- [ ] Conferir as duas centrais com a conta real do escritório (sessão autenticada não disponível nos testes).
- [ ] Ainda não reconstruído: apuração do Simples Nacional, adiantamentos de clientes e assinaturas/planos (tabelas existem no banco).

## Fiscal: tela da empresa
- [x] Aba “Mensagens ao Cliente” ao lado de Notas Fiscais (avisos diários até concluir) e aviso de movimentação de notas no topo, com quantidade por tipo; testado com dados simulados no computador e celular.
- [ ] Conferir com a conta real do escritório se as quantidades batem com as notas de uma empresa conhecida.

## PDV de vendas: busca de clientes
- [x] Busca sem diferença de acento/maiúscula/pontuação, por palavras em qualquer ordem; lista completa (sem corte de 1000) e cadastros de nota de serviço incluídos; testado com dados simulados.
- [x] D S PEREIRA LTDA: os 442 clientes desativados em 14/10 ficam desativados (removidos de propósito, confirmado pelo usuário).
