# Nota Fiscal de Serviço na área do cliente: catálogo de serviços + emissão própria

## Situação atual (verificada)

- `src/components/cliente/NotaFiscalDialog.tsx` (a tela da imagem) monta um texto e grava em `client_requests` com `category: "nota_fiscal_servico"`. Ou seja: hoje o cliente apenas **pede** a nota para a contabilidade, não emite.
- A descrição e o valor do serviço são digitados à mão; não há nenhuma busca no catálogo de serviços.
- Já existe o caminho completo de emissão própria: `useServiceInvoices` (catálogo, configurações e emissão), `EmitServiceInvoiceDialog` e a edge function `emit-spedy-service-invoice`, além do `ServicePicker` reutilizável.

## O que será feito

### 1. Buscar serviços cadastrados
- Novo bloco "Serviço" com busca no catálogo (`service_catalog`, módulo `cliente`/`financeiro`): pesquisa por nome, código ou categoria.
- Ao escolher o serviço, preenche automaticamente descrição, valor sugerido, código LC 116, código municipal, CNAE/NBS, alíquota de ISS e tipo de tributação — todos ainda editáveis.
- Permite adicionar **vários serviços** (quantidade × valor unitário), com total calculado. Continua sendo possível "serviço avulso" sem catálogo.
- Serviço com dados fiscais incompletos aparece marcado, com aviso do que falta para emitir.

### 2. Dois caminhos claros no mesmo diálogo
No topo, uma escolha explícita:
- **Emitir agora (NFS-e)** — usa a integração já existente e devolve número, PDF e XML. Só fica habilitado quando a empresa tem configuração de NFS-e e chave Spedy; caso contrário aparece explicando o que falta.
- **Solicitar à contabilidade** — mantém exatamente o comportamento atual (protocolo em Solicitações), como alternativa/fallback.

### 3. Layout mais lógico
Reorganização em passos, no lugar do formulário corrido de hoje:
1. Tomador (seleção do cliente cadastrado ou novo)
2. Serviços (busca no catálogo + itens)
3. Tributação (ISS, retenções, tipo de tributação, local de apuração) — recolhido por padrão, já preenchido pelos padrões da empresa
4. Resumo fixo no rodapé: base, ISS, retenções e total líquido, com o botão da ação escolhida

Campos fiscais avançados deixam de ficar soltos no meio do formulário; passam para a seção recolhível "Tributação". Ajustes de contraste no modo escuro dos campos e rótulos que hoje aparecem apagados.

### 4. Depois de emitir
- Confirmação com número/lote da nota e botões de PDF/XML quando disponíveis.
- Erros da Spedy exibidos em português com a causa (dado obrigatório faltando, credencial, município não suportado).

## Detalhes técnicos
- Reaproveitar `useServiceCatalog`, `useServiceInvoiceSettings` e `useServiceInvoiceEmission`; nenhuma nova edge function.
- `ServicePicker` como base da busca, adaptado para lista de itens com quantidade.
- Nenhuma mudança de banco prevista; `client_requests` segue igual no modo solicitação.
