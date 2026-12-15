# Lava-Jato — nova vertical da Plataforma de Sites (Fase 1)

O Lava-Jato entra como mais um tipo de sistema dentro de **Plataforma de Sites**, ao lado de E-commerce, Food e Agendamento. A operação diária acontece no painel do Lava-Jato, mas cliente, venda, pagamento, estoque e financeiro continuam sendo os do Gestor Routiner — nada de financeiro paralelo.

## O que entra na Fase 1

**Cadastros**
- Veículos (placa, marca, modelo, cor, ano, tipo, dono, observações), vinculados ao cliente já existente do PDV.
- Motoristas (nome, CPF, telefone, CNH, categoria, validade, status).
- Serviços do lava-jato (nome, descrição, preço, tempo estimado, ativo).
- Adicionais (nome, descrição, preço, ativo).
- Clientes: reaproveitam o cadastro existente (`pdv_customers`), com busca e criação rápida no próprio PDV — sem duplicar cliente.

**Operação**
- PDV / Nova Lavagem: campo grande de placa. Encontrou → mostra cliente, veículo, última lavagem e observações. Não encontrou → oferece cadastrar cliente e veículo na hora.
- Ordem de lavagem numerada (LAV-000001) com serviço, adicionais, desconto (valor ou %), motorista e observações.
- Entrada do veículo: data/hora, quilometragem, combustível, observações.
- Fila de lavagem em colunas: Aguardando, Em lavagem, Pausada, Aguardando retirada, Finalizada — com cronômetro por card e atualização em tempo real.
- Iniciar / pausar / retomar / finalizar lavagem, com registro de horários e de troca de motorista (histórico, sem apagar o anterior).
- Saída do veículo: tela de resumo e confirmação; bloqueia saída de veículo ainda em fila ou em lavagem.
- Histórico de lavagens com filtros (data, placa, cliente, motorista, serviço, status) e histórico por veículo.
- Dashboard operacional: veículos no pátio, aguardando, em lavagem, aguardando retirada, finalizados hoje, faturamento do dia e ticket médio.

**Integração com o Gestor Routiner**
- Ao finalizar/pagar, cria uma venda em `sales` + `sale_items` com as formas de pagamento já existentes, marcada com origem "lava-jato" e vinculada à ordem.
- Adicionais que forem produtos de estoque seguem a movimentação de estoque padrão.
- Financeiro, contas a receber e relatórios financeiros continuam no módulo central; o Lava-Jato só exibe atalhos/visões filtradas por origem.

## Fora da Fase 1 (fases seguintes)

Contratos e segmentos (Educação/Saúde/Avulsos) com limite e consumo de lavagens, fotos do veículo na entrada, OCR/câmera de placa, relatórios operacionais avançados, auditoria detalhada e permissões finas por perfil (Gerente/Atendente/Operador). A estrutura de dados já nasce preparada para contratos e fotos.

## Detalhes técnicos

- `src/lib/client-modules.ts`: novo item `site_lavajato` em `SITE_SUBMODULES` (implemented: true); registro em `src/components/cliente/site/registry.ts` apontando para um novo `LavaJatoPanel`.
- Novas telas em `src/pages/lavajato/` (Dashboard, PDV, Fila, Cadastros, Histórico) reunidas em um painel com abas, no mesmo padrão visual do projeto (tokens do design system, azul como cor principal).
- Configuração da vertical (nome, slug, horários, cores) via `site_submodule_configs`, hook `useSiteSubmoduleConfig` já existente.
- Migration com tabelas novas, todas com GRANTs e RLS por `can_access_company(company_id)`:
  - `lavajato_vehicles`, `lavajato_drivers`, `lavajato_services`, `lavajato_addons`
  - `lavajato_orders` (número sequencial por empresa, status, horários de entrada/início/fim/saída, desconto, total, `sale_id`, campos reservados para contrato)
  - `lavajato_order_items` (serviço/adicional/produto, preço, quantidade)
  - `lavajato_order_events` (troca de motorista, pausas, mudanças de status — base de auditoria)
- Função de numeração `next_lavajato_order_number` e trigger `updated_at`.
- Realtime habilitado nas tabelas de ordens/eventos para a fila e o dashboard atualizarem sozinhos.
- Venda gerada pelo cliente Supabase reutilizando o fluxo de `sales`/`sale_items`, com campo de origem e `lavajato_orders.sale_id` guardando o vínculo.
