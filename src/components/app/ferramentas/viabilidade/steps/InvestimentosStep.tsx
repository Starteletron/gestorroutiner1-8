import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, ChevronRight, ChevronLeft } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";
import { toast } from "sonner";

interface InvestimentosStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const InvestimentosStep = ({ data, onNext, onBack }: InvestimentosStepProps) => {
  const [items, setItems] = useState<any[]>(data.investments || []);

  const categories = [
    "Reforma", "Máquinas", "Equipamentos", "Móveis", "Computadores", "Sistemas", 
    "Veículos", "Estoque Inicial", "Abertura da Empresa", "Licenças", "Alvarás", 
    "Marketing Inicial", "Treinamento", "Contratação Inicial", "Caução de Aluguel", 
    "Capital de Giro", "Reserva Financeira", "Outros"
  ];

  const addItem = () => {
    setItems([...items, { 
      description: "", 
      category: "Outros", 
      quantity: 1, 
      unit_value: 0, 
      total: 0,
      payment_method: "vista",
      entry_value: 0,
      installments: 1
    }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index][field] = value;
    
    if (field === "quantity" || field === "unit_value") {
      newItems[index].total = newItems[index].quantity * newItems[index].unit_value;
    }
    
    setItems(newItems);
  };

  const totalInvestment = items.reduce((acc, item) => acc + (Number(item.total) || 0), 0);
  const capitalDiff = (data.available_capital || 0) - totalInvestment;
  const coveragePercent = totalInvestment > 0 ? (Math.min(data.available_capital / totalInvestment, 1) * 100) : 0;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-primary/5 rounded-xl border border-primary/10">
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Investimento Total</p>
          <p className="text-xl font-bold">R$ {totalInvestment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Capital Disponível</p>
          <p className="text-xl font-bold">R$ {Number(data.available_capital || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Diferença</p>
          <p className={`text-xl font-bold ${capitalDiff < 0 ? 'text-destructive' : 'text-emerald-600'}`}>
            R$ {capitalDiff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Cobertura</p>
          <p className="text-xl font-bold">{Math.round(coveragePercent)}%</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Lista de Investimentos</h3>
          <Button onClick={addItem} variant="outline" size="sm" className="gap-2">
            <Plus className="h-4 w-4" />
            Adicionar Item
          </Button>
        </div>

        <div className="border border-border/40 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border/40">
              <tr>
                <th className="p-3 font-medium">Descrição</th>
                <th className="p-3 font-medium">Categoria</th>
                <th className="p-3 font-medium w-20">Qtd</th>
                <th className="p-3 font-medium">Vlr. Unitário</th>
                <th className="p-3 font-medium">Total</th>
                <th className="p-3 font-medium w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground italic">
                    Nenhum investimento cadastrado.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={index} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3">
                      <Input 
                        value={item.description} 
                        onChange={(e) => updateItem(index, "description", e.target.value)}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                        placeholder="Ex: Pintura e Piso"
                      />
                    </td>
                    <td className="p-3">
                      <select 
                        value={item.category} 
                        onChange={(e) => updateItem(index, "category", e.target.value)}
                        className="h-8 w-full text-xs bg-background border border-input focus-visible:ring-1 rounded-md px-2"
                      >
                        {categories.map(c => <option key={c} value={c} className="bg-background text-foreground">{c}</option>)}
                      </select>
                    </td>
                    <td className="p-3">
                      <Input 
                        type="number" 
                        value={item.quantity} 
                        onChange={(e) => updateItem(index, "quantity", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3">
                      <Input 
                        type="number" 
                        step="0.01"
                        value={item.unit_value} 
                        onChange={(e) => updateItem(index, "unit_value", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3 font-medium">
                      R$ {Number(item.total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => removeItem(index)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-between pt-6 border-t border-border/40">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </Button>
        <Button onClick={() => onNext({ investments: items })} className="gap-2 px-8">
          Continuar para Custos Fixos
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default InvestimentosStep;