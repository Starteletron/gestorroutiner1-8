import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, ChevronRight, ChevronLeft, AlertCircle } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";

interface ProdutosServicosStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const ProdutosServicosStep = ({ data, onNext, onBack }: ProdutosServicosStepProps) => {
  const [items, setItems] = useState<any[]>(data.products_services || []);

  const addItem = () => {
    setItems([...items, {
      description: "",
      type: "produto",
      cost: 0,
      price: 0,
      quantity: 0,
      commission: 0,
      tax_rate: 0,
      margin: 0,
      margin_percent: 0,
      total_revenue: 0
    }]);
  };

  const calculateItem = (item: any) => {
    const revenue = (Number(item.price) || 0) * (Number(item.quantity) || 0);
    const variableCosts = (Number(item.cost) || 0) * (Number(item.quantity) || 0);
    const commissions = revenue * ((Number(item.commission) || 0) / 100);
    const taxes = revenue * ((Number(item.tax_rate) || 0) / 100);
    
    const marginTotal = revenue - variableCosts - commissions - taxes;
    const marginUnit = item.quantity > 0 ? marginTotal / item.quantity : 0;
    const marginPercent = item.price > 0 ? (marginUnit / item.price) * 100 : 0;

    return {
      ...item,
      total_revenue: revenue,
      margin: marginTotal,
      margin_percent: marginPercent
    };
  };

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index][field] = value;
    newItems[index] = calculateItem(newItems[index]);
    setItems(newItems);
  };

  const totalRevenue = items.reduce((acc, item) => acc + (Number(item.total_revenue) || 0), 0);
  const totalMargin = items.reduce((acc, item) => acc + (Number(item.margin) || 0), 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-primary/5 rounded-xl border border-primary/10">
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Faturamento Mensal Estimado</p>
          <p className="text-xl font-bold">R$ {totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground uppercase font-medium">Margem de Contribuição Total</p>
          <p className="text-xl font-bold">R$ {totalMargin.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Mix de Produtos e Serviços</h3>
          <Button onClick={addItem} variant="outline" size="sm" className="gap-2">
            <Plus className="h-4 w-4" />
            Adicionar Item
          </Button>
        </div>

        <div className="border border-border/40 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[800px]">
            <thead className="bg-muted/50 border-b border-border/40">
              <tr>
                <th className="p-3 font-medium">Descrição</th>
                <th className="p-3 font-medium w-24">Custo Unit.</th>
                <th className="p-3 font-medium w-24">Preço Venda</th>
                <th className="p-3 font-medium w-20">Qtd/mês</th>
                <th className="p-3 font-medium w-20">Comissão%</th>
                <th className="p-3 font-medium w-20">Imposto%</th>
                <th className="p-3 font-medium">Margem %</th>
                <th className="p-3 font-medium w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground italic">
                    Nenhum item cadastrado.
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
                        placeholder="Nome do produto/serviço"
                      />
                    </td>
                    <td className="p-3">
                      <Input
                        type="number"
                        step="0.01"
                        value={item.cost}
                        onChange={(e) => updateItem(index, "cost", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3">
                      <Input
                        type="number"
                        step="0.01"
                        value={item.price}
                        onChange={(e) => updateItem(index, "price", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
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
                        step="0.1"
                        value={item.commission}
                        onChange={(e) => updateItem(index, "commission", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3">
                      <Input
                        type="number"
                        step="0.1"
                        value={item.tax_rate}
                        onChange={(e) => updateItem(index, "tax_rate", Number(e.target.value))}
                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-1"
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${item.margin_percent < 10 ? 'text-destructive' : 'text-emerald-600'}`}>
                          {Math.round(item.margin_percent)}%
                        </span>
                        {item.margin_percent < 0 && <AlertCircle className="h-3 w-3 text-destructive" />}
                      </div>
                    </td>
                    <td className="p-3">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setItems(items.filter((_, i) => i !== index))}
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
        <Button onClick={() => onNext({ products_services: items })} className="gap-2 px-8">
          Continuar para Recebimentos
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default ProdutosServicosStep;