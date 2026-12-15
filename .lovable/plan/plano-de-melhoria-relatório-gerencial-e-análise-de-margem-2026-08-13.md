# Plano de Melhoria: Relatório Gerencial e Análise de Margem

Este plano detalha a otimização da interface do Relatório Gerencial (Curva ABC), a finalização da integração da Análise de Margem no diálogo de exportação e ajustes de consistência visual no modo escuro.

## Alterações Propostas

### Frontend e UI

- **Melhoria da Interface do Relatório Gerencial**:
    - Ajustar o layout do container principal para garantir que o fundo permaneça consistente com o tema (evitando áreas brancas no modo escuro).
    - Refinar a organização das abas e filtros para melhor usabilidade.
- **Configuração de Exportação**:
    - Adicionar a opção "Análise de Margem" ao diálogo de configuração de exportação (`ExpeditionAbcReportDialog.tsx`), permitindo que o usuário escolha incluir ou não esta seção no PDF gerado.
- **Análise de Margem**:
    - Garantir que os cálculos de margem (impostos de entrada e saída) estejam visíveis e acessíveis através da nova aba dedicada.
- **Consistência Visual**:
    - Revisar cores de texto e badges no modo escuro para garantir legibilidade (ex: contrastes em tabelas e KPIs).

### Technical Details

- Modificar o estado `reportConfig` e o mapeamento de opções no diálogo de exportação em `src/components/cliente/armazem/ExpeditionAbcReportDialog.tsx`.
- Aplicar classes utilitárias do Tailwind CSS baseadas em tokens semânticos (`bg-background`, `text-foreground`, `border-border`) para garantir suporte total ao dark mode.
- Validar a lógica de cálculo de margem (ICMS 18%, PIS/COFINS 9.25%) e sua representação no PDF gerado via `jspdf` e `jspdf-autotable`.

---

**Nota**: As melhorias de filtragem por categoria baseada na empresa selecionada já foram implementadas na etapa anterior e serão validadas durante este processo.
