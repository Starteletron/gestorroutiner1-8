# Aba Veículos + modernização do app mobile do Lava-Jato

## O que muda

### 1. Aba "Veículos" (Configuração do Lava-Jato → Cadastros)
Hoje a lista já existe, mas mostra tudo em uma linha só de texto cinza, com o nome do cliente misturado ao final ("marca • modelo • cor · cliente"). A informação do dono do carro fica pouco visível.

Nova apresentação de cada veículo:
- Placa em destaque (fonte monoespaçada, formatada) + selo do tipo (carro, moto, etc.).
- Linha do veículo: marca, modelo, cor e ano.
- Bloco próprio do cliente: nome do cliente vinculado, telefone e um selo "Sem cliente vinculado" (em tom de alerta) quando o carro não estiver associado a nenhum cliente.
- Contador de lavagens já realizadas por aquele veículo.
- Busca ampliada: passa a filtrar também por nome do cliente e telefone, além de placa/marca/modelo.
- Contagem de veículos exibida no cabeçalho da aba.
- Ações de editar/excluir permanecem iguais.

Nenhuma mudança de banco: os dados de cliente já vêm de `pdv_customers` e o vínculo já existe em `lavajato_vehicles.customer_id`.

### 2. App mobile (`/lj/:slug`) — interface mais moderna e interativa
O print enviado mostra o problema principal: os cards do app usam o componente padrão do sistema (fundo/tipografia claros) dentro de uma tela escura, então textos como a placa lida e o modelo do carro ficam quase invisíveis.

Correções e melhorias:
- Substituir os cards padrão por superfícies próprias do app (vidro escuro, borda sutil, cantos arredondados), garantindo contraste correto em todos os textos.
- Cabeçalho com contadores rápidos (na fila / em lavagem / finalizadas hoje) em vez de só "0 lavagem(ns) em aberto".
- Indicador de etapas (Placa → Identificação → Serviços) no topo do fluxo de nova lavagem.
- Tela da placa: área de câmera com destaque visual, estado de leitura animado, e placa digitada em campo grande estilo placa.
- Tela de identificação: placa em destaque legível, ficha do cliente com avatar/inicial, telefone, histórico de lavagens e ticket médio; botão "Continuar" fixo e mais fácil de tocar.
- Tela de serviços: itens selecionáveis em formato de chips/cards com marcação visível, resumo de total fixo no rodapé.
- Tela de fila: cards com barra de status colorida, tempo decorrido da lavagem, e ações grandes; formas de pagamento em folha deslizante.
- Feedback tátil/animação leve nos toques (escala ao pressionar) e transições entre etapas.
- Navegação inferior com destaque de item ativo e badge com o número de itens na fila.

Sem mudança de regra de negócio: mesmos hooks, mesmas mutações, mesmo fluxo de OCR e pagamento.

## Detalhes técnicos
- Arquivos editados: `src/pages/lavajato/LavaJatoCadastros.tsx` (VeiculosTab) e `src/pages/lavajato/app/LavaJatoApp.tsx`.
- No app mobile, trocar `Card` do shadcn por um wrapper local `Panel` com classes escuras fixas (o app roda fora do tema do cliente e o token `bg-card` resolve claro por não haver classe `dark` no HTML).
- `VeiculosTab` passa a cruzar `useLavaJatoVehicles`, `useLavaJatoCustomers` e `useLavaJatoOrders` para exibir cliente e contagem de lavagens.
- Nenhuma migração de banco necessária.
