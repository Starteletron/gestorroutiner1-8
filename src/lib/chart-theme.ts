/* Estilos de gráfico (recharts) compatíveis com dark mode via tokens do tema */
export const AXIS_TICK = { fill: "hsl(var(--muted-foreground))" } as const;
export const AXIS_LINE = "hsl(var(--border))";
export const GRID_STROKE = "hsl(var(--border))";
export const LABEL_FILL = "hsl(var(--foreground))";
export const TOOLTIP_PROPS = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--popover-foreground))",
    fontSize: 12,
  },
  labelStyle: { color: "hsl(var(--popover-foreground))" },
  itemStyle: { color: "hsl(var(--popover-foreground))" },
  cursor: { fill: "hsl(var(--muted) / 0.4)" },
} as const;
export const LEGEND_STYLE = { color: "hsl(var(--muted-foreground))", fontSize: 12 } as const;
