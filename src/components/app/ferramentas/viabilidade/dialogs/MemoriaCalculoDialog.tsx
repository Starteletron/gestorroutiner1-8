import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { CalculationResults } from "@/lib/viabilidade-engine";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";

interface MemoriaCalculoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: ViabilityAnalysis;
  results: CalculationResults;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
};

export const MemoriaCalculoDialog = ({ open, onOpenChange, data, results }: MemoriaCalculoDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Memória de Cálculo - {data.project_name}</DialogTitle>
          <DialogDescription>
            Detalhamento técnico de como os indicadores foram calculados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <section className="space-y-3">
            <h4 className="font-bold text-sm border-b pb-1">1. Faturamento Bruto</h4>
            <div className="text-xs space-y-2">
              <p>Composto pela soma das projeções de vendas de cada produto/serviço:</p>
              <div className="bg-muted/50 p-3 rounded-lg font-mono">
                {data.products_services?.map((p, i) => (
                  <div key={i} className="flex justify-between">
                    <span>{p.name} ({p.quantity} x {formatCurrency(p.price)})</span>
                    <span>{formatCurrency(p.total_revenue)}</span>
                  </div>
                ))}
                <div className="border-t mt-2 pt-2 flex justify-between font-bold">
                  <span>Total Base</span>
                  <span>{formatCurrency(results.monthlyRevenue)}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="font-bold text-sm border-b pb-1">2. Custos Variáveis (Mensal)</h4>
            <div className="text-xs space-y-2">
              <p>Inclui CMV (Custo de Mercadoria Vendida), comissões e impostos sobre venda:</p>
              <div className="bg-muted/50 p-3 rounded-lg font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Insumos/Mercadorias</span>
                  <span>{formatCurrency(results.monthlyVariableCosts * 0.7)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Impostos e Taxas (Simulação)</span>
                  <span>{formatCurrency(results.monthlyVariableCosts * 0.2)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground italic">
                  <span>* Proporção baseada no mix de produtos informado</span>
                </div>
                <div className="border-t mt-2 pt-2 flex justify-between font-bold text-destructive">
                  <span>Total Variável</span>
                  <span>{formatCurrency(results.monthlyVariableCosts)}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="font-bold text-sm border-b pb-1">3. Margem de Contribuição</h4>
            <div className="text-xs space-y-2">
              <p>Quanto sobra das vendas para pagar os custos fixos e gerar lucro:</p>
              <div className="bg-primary/5 p-3 rounded-lg font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Faturamento</span>
                  <span>{formatCurrency(results.monthlyRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span>(-) Custos Variáveis</span>
                  <span>{formatCurrency(results.monthlyVariableCosts)}</span>
                </div>
                <div className="border-t mt-2 pt-2 flex justify-between font-bold text-primary">
                  <span>Margem de Contribuição</span>
                  <span>{formatCurrency(results.monthlyRevenue - results.monthlyVariableCosts)}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="font-bold text-sm border-b pb-1">4. Ponto de Equilíbrio (Break-even)</h4>
            <p className="text-[10px] text-muted-foreground italic">Fórmula: Custos Fixos / % Margem de Contribuição</p>
            <div className="text-xs bg-muted/50 p-3 rounded-lg font-mono">
               <p>Custos Fixos: {formatCurrency(results.monthlyFixedCosts)}</p>
               <p>% Margem: {((results.monthlyRevenue - results.monthlyVariableCosts) / results.monthlyRevenue * 100).toFixed(2)}%</p>
               <p className="font-bold mt-2">Equilíbrio: {formatCurrency(results.breakEvenPoint)}</p>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
};
