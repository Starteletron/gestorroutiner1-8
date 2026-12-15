# PDV Offline — Sistema instalável no computador

Objetivo: transformar o PDV em uma frente de caixa que continua vendendo mesmo sem internet, com banco de dados local no computador e sincronização automática com o Supabase quando a conexão voltar.

## Como vai funcionar na prática

1. O operador instala o aplicativo no computador (instalador Windows/macOS/Linux).
2. Faz login uma vez com internet. O app baixa e guarda localmente: produtos, estoque, preços, clientes, vendedores, formas de pagamento, configurações da empresa e da filial.
3. A partir daí, mesmo sem internet, o caixa consegue: buscar produto, montar carrinho, cadastrar/editar cliente, registrar venda, devolução, abertura/fechamento de caixa, sangria e suprimento.
4. Toda venda offline imprime **cupom não fiscal**. Nada de nota fiscal offline.
5. Quando a internet volta, tudo o que foi feito offline sobe para a nuvem em fila, na ordem. As notas fiscais pendentes ficam disponíveis para emissão em lote (manual), reaproveitando a tela de emissão em lote já existente.
6. Se o estoque não bater (ex.: dois caixas venderam a mesma peça offline), a venda ainda sobe, mas entra numa **fila de conflitos** para o gestor revisar e decidir.

## Indicadores na tela

- Selo permanente no topo do PDV: Online / Offline / Sincronizando.
- Contador de itens pendentes de envio.
- Data/hora do último catálogo baixado, com aviso quando estiver desatualizado.
- Botão "Sincronizar agora" e tela "Sincronização" com histórico, erros e conflitos.

## Fases de entrega

**Fase 1 — Camada offline (funciona já no navegador)**
- Banco local no dispositivo, cache do catálogo, fila de operações, motor de sincronização, indicadores de status e tela de conflitos.

**Fase 2 — Aplicativo instalável (Electron)**
- Empacotamento do mesmo app como programa instalável, janela própria, atalho, e migração do banco local para arquivo no computador (SQLite), com suporte a impressora de cupom.

**Fase 3 — Fila fiscal**
- Vendas offline marcadas como "NF pendente", emissão em lote assistida quando online.

## Detalhes técnicos

### Armazenamento local
- Fase 1: IndexedDB via Dexie, banco por `company_id` + `branch_id` + usuário.
- Fase 2: mesmo esquema espelhado em SQLite (`better-sqlite3`) no processo principal do Electron, exposto por IPC com `contextIsolation: true`; a camada de acesso a dados fica atrás de uma interface única (`LocalDB`) para não reescrever telas.
- Tabelas locais: `products`, `product_serial_numbers` (subset), `pdv_customers`, `company_salespeople`, `pdv_branches`, `financial/payment config`, `sales_outbox`, `stock_deltas`, `sync_meta`, `conflicts`.

### Sincronização
- **Pull incremental** por `updated_at` (marca d'água em `sync_meta`) para catálogo/clientes; paginação de 1000 em 1000 respeitando o limite do PostgREST.
- **Push (outbox)**: cada operação offline vira um registro com `id` (UUID gerado no cliente), `type`, `payload`, `created_at_local`, `attempts`, `status`. Envio sequencial por caixa, com retry exponencial.
- **Idempotência**: nova coluna `client_operation_id uuid unique` em `sales`, `stock_movements` e `pdv_deliveries`; o servidor ignora reenvios. Migração Supabase necessária (com GRANTs e RLS mantidos).
- **Edge Function `pdv-sync`**: recebe o lote da outbox, valida empresa/filial via JWT do usuário, aplica em transação, devolve por operação `ok | conflict | error`.
- Estoque: o cliente envia **deltas** (`-2` de tal produto), nunca o valor absoluto, evitando sobrescrever vendas de outro caixa.

### Conflitos
- Conflito quando: estoque insuficiente no servidor, produto/cliente removido, preço alterado além da tolerância, ou serial já vendido.
- A venda é gravada mesmo assim e o conflito registrado em nova tabela `pdv_sync_conflicts` (empresa, filial, operação, motivo, payload, status, resolvido_por).
- Nova tela em Configurações do PDV → "Conflitos de sincronização": listar, ver diferença, e resolver com "Aceitar valor da nuvem", "Ajustar estoque" ou "Descartar".

### Vendas offline
- Numeração local provisória `OFF-<caixa>-<sequencial>`; ao sincronizar recebe o número definitivo do servidor e o mapeamento fica guardado para reimpressão.
- Cupom não fiscal impresso via `window.print` (Fase 1) e via impressora do sistema no Electron (Fase 2).
- Vendas offline entram sem `spedy_invoice`, marcadas `nf_pendente = true`.

### Autenticação offline
- Sessão do Supabase persistida localmente; enquanto o refresh token estiver válido o app libera o PDV sem rede.
- PIN local por operador para reabrir o caixa sem internet; expiração configurável (padrão 7 dias sem sincronizar bloqueia novas vendas).

### Empacotamento (Fase 2)
- `base: './'` no `vite.config.ts`, `electron/main.cjs` como processo principal, `@electron/packager` para gerar os pacotes por plataforma.
- Sem dependência de CDN: fontes e assets empacotados.

## Migrações no Supabase
- `client_operation_id` (uuid, unique) em `sales`, `stock_movements`, `pdv_deliveries`, `pdv_customers`.
- `nf_pendente boolean default false` em `sales`.
- Nova tabela `pdv_sync_conflicts` com GRANTs, RLS por empresa e trigger de `updated_at`.
- Índices por `updated_at` nas tabelas usadas no pull incremental.

## Fora do escopo agora
- Emissão fiscal em contingência SEFAZ.
- Sincronização de módulos de contabilidade, fiscal, DP e armazém (permanecem online).
