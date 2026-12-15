import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, ChevronRight, ChevronLeft } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";

interface CustosFixosStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const CustosFixosStep = ({ data, onNext, onBack }: CustosFixosStepProps) => {
  const [items, setItems] = useState<any[]>(data.fixed_costs || []);

  const categories = [
    "Aluguel", "Condomínio", "Salários", "Encargos", "Benefícios", "Pró-labore",
    "Energia", "Água", "Internet", "Telefone", "Contabilidade", "Sistemas",
    "Marketing", "Segurança", "Limpeza", "Manutenção", "Seguros", "Financiamentos",
    "Licenças", "Serviços Terceirizados", "Outros"
  ];

  const periodicities = [
    { label: "Mensal", value: "mensal", divisor: 1 },
    { label: "Bimestral", value: "bimestral", divisor: 2 },
    { label: "Trimestral", value: "trimestral", divisor: 3 },
    { label: "Semestral", value: "semestral", divisor: 6 },
    { label: "Anual", value: "anual", divisor: 12 },
    { label: "Eventual", value: "eventual", divisor: 12 }
  ];

  const addItem = () => {
    setItems([...items, {
      description: "",
      category: "Outros",
      value: 0,
      periodicity: "mensal",
      monthly_equivalent: 0
    }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index][field] = value;

    if (field === "value" || field === "periodicity") {
      const p = periodicities.find(p => p.value === newItems[index].periodicity);
      newItems[index].monthly_equivalent = (Number(newItems[index].value) || 0) / (p?.divisor || 1);
    }

    setItems(newItems);
  };

  const totalMonthly = items.reduce((acc, item) => acc + (Number(item.monthly_equivalent) || 0), 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-primary/5 rounded-xl border border-primary/10">
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Total Mensal Estimado</p>
          <p className="text-xl font-bold">R$ {totalMonthly.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Total Anual</p>
          <p className="text-xl font-bold">R$ {(totalMonthly * 12).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Custos Fixos Operacionais</h3>
          <Button onClick={addItem} variant="outline" size="sm" className="gap-2">
            <Plus className="h-4 w-4" />
            Adicionar Custo
          </Button>
        </div>

        <div className="border border-border/40 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border/40">
              <tr>
                <th className="p-3 font-medium">Descrição</th>
                <th className="p-3 font-medium">Categoria</th>
                <th className="p-3 font-medium">Valor</th>
                <th className="p-3 font-medium">Periodicidade</th>
                <th className="p-3 font-medium">Média Mensal</th>
                <th className="p-3 font-medium w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground italic">
                    Nenhum custo fixo cadastrado.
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
                        placeholder="Ex: Aluguel da Sede"
                      />
                    </td>
                    <td className="p-3">
                      <select
                        value={item.category}
                        onChange={(e) => updateItem(index, "category", e.target.value)}
                        className="h-8 w-full text-xs bg-transparent border-none focus-visible:ring-1 rounded-md"
                      >
                        {categories.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="p-3">
                      <Input
                        type="number"
                        step="0.01"
                        value={item.value}
                        onChange={(e) => updateItem(index, "value", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3">
                      <select
                        value={item.periodicity}
                        onChange={(e) => updateItem(index, "periodicity", e.target.value)}
                        className="h-8 w-full text-xs bg-transparent border-none focus-visible:ring-1 rounded-md"
                      >
                        {periodicities.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </select>
                    </td>
                    <td className="p-3 font-medium">
                      R$ {Number(item.monthly_equivalent || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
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
        <Button onClick={() => onNext({ fixed_costs: items })} className="gap-2 px-8">
          Continuar para Produtos & Serviços
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default CustosFixosStep;