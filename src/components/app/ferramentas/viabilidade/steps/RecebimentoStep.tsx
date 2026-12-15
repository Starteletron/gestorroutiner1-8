import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronRight, ChevronLeft, AlertCircle, Plus, Trash2 } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";

interface RecebimentoStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const RecebimentoStep = ({ data, onNext, onBack }: RecebimentoStepProps) => {
  const [items, setItems] = useState<any[]>(data.receipt_forms || [
    { type: "Dinheiro", percent: 0, delay: 0, tax: 0 },
    { type: "Pix", percent: 0, delay: 0, tax: 0 },
    { type: "Cartão Débito", percent: 0, delay: 1, tax: 1.5 },
    { type: "Cartão Crédito (1x)", percent: 0, delay: 30, tax: 3.5 },
    { type: "Boleto", percent: 0, delay: 30, tax: 2.5 }
  ]);

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  };

  const addItem = () => {
    setItems([...items, { type: "", percent: 0, delay: 0, tax: 0 }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const totalPercent = items.reduce((acc, item) => acc + (Number(item.percent) || 0), 0);
  const isValid = Math.abs(totalPercent - 100) < 0.01;

  return (
    <div className="space-y-8">
      <div className={`p-4 rounded-xl border flex items-center justify-between ${isValid ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border-destructive/20 text-destructive'}`}>
        <div className="flex items-center gap-3">
          {!isValid && <AlertCircle className="h-5 w-5" />}
          <span className="text-sm font-medium">
            {isValid ? "Distribuição correta (100%)" : `A soma dos percentuais deve ser 100% (Atual: ${totalPercent}%)`}
          </span>
        </div>
        {!isValid && (
          <span className="text-xs font-bold">
            {totalPercent < 100 ? `Faltam ${100 - totalPercent}%` : `Excedem ${totalPercent - 100}%`}
          </span>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Formas de Recebimento</h3>
          <Button type="button" variant="outline" size="sm" onClick={addItem} className="h-8 gap-1">
            <Plus className="h-4 w-4" />
            Adicionar Forma
          </Button>
        </div>
        
        <div className="border border-border/40 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border/40">
              <tr>
                <th className="p-3 font-medium">Meio de Pagamento</th>
                <th className="p-3 font-medium w-32">% das Vendas</th>
                <th className="p-3 font-medium w-32">Prazo (Dias)</th>
                <th className="p-3 font-medium w-32">Taxa (%)</th>
                <th className="p-3 font-medium w-12 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {items.map((item, index) => (
                <tr key={index} className="hover:bg-muted/30 transition-colors">
                  <td className="p-3 font-medium">
                    <Input
                      value={item.type}
                      onChange={(e) => updateItem(index, "type", e.target.value)}
                      placeholder="Ex: Dinheiro, Pix..."
                      className="h-8 text-xs bg-transparent border-transparent hover:border-border focus:border-border focus:bg-background transition-all"
                    />
                  </td>
                  <td className="p-3">
                    <Input
                      type="number"
                      value={item.percent}
                      onChange={(e) => updateItem(index, "percent", Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </td>
                  <td className="p-3">
                    <Input
                      type="number"
                      value={item.delay}
                      onChange={(e) => updateItem(index, "delay", Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </td>
                  <td className="p-3">
                    <Input
                      type="number"
                      step="0.1"
                      value={item.tax}
                      onChange={(e) => updateItem(index, "tax", Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </td>
                  <td className="p-3 text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(index)}
                      className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-between pt-6 border-t border-border/40">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </Button>
        <Button 
          onClick={() => onNext({ receipt_forms: items })} 
          disabled={!isValid}
          className="gap-2 px-8"
        >
          Continuar para Tributação
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default RecebimentoStep;