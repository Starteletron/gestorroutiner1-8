import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, ChevronRight, ChevronLeft, Building2 } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface TributacaoStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const TributacaoStep = ({ data, onNext, onBack }: TributacaoStepProps) => {
  const [regimes, setRegimes] = useState<any[]>([]);
  const [selectedRegimeId, setSelectedRegimeId] = useState<string>("");
  const [simulations, setSimulations] = useState<any[]>(data.tax_simulations || []);

  useEffect(() => {
    loadRegimes();
  }, []);

  const loadRegimes = async () => {
    const { data, error } = await (supabase
      .from("viability_tax_regimes")
      .select("*")
      .eq("is_active", true) as any);
    if (error) {
      toast.error("Erro ao carregar regimes");
    } else {
      setRegimes(data || []);
      if (data && data.length > 0 && !selectedRegimeId) {
        setSelectedRegimeId(data[0].id);
      }
    }
  };

  const addSimulation = () => {
    const regime = regimes.find(r => r.id === selectedRegimeId);
    if (!regime) return;

    if (simulations.find(s => s.regime_id === regime.id)) {
      toast.error("Este regime já foi adicionado à simulação");
      return;
    }

    setSimulations([...simulations, {
      regime_id: regime.id,
      regime_name: regime.name,
      taxes: [], // Will be calculated based on regime configuration later
      total_tax: 0,
      effective_rate: 0
    }]);
  };

  const removeSimulation = (regimeId: string) => {
    setSimulations(simulations.filter(s => s.regime_id !== regimeId));
  };

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Configuração Tributária</h3>
        
        <div className="flex items-end gap-4 p-6 bg-card border border-border/40 rounded-xl">
          <div className="flex-1 space-y-2">
            <label className="text-xs font-medium">Selecionar Regime para Comparação</label>
            <select 
              value={selectedRegimeId} 
              onChange={(e) => setSelectedRegimeId(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-background border border-border/40 text-sm"
            >
              {regimes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <Button onClick={addSimulation} className="gap-2">
            <Plus className="h-4 w-4" />
            Adicionar à Comparação
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Regimes em Comparação</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {simulations.length === 0 ? (
            <div className="col-span-full py-12 text-center border border-dashed border-border/60 rounded-xl text-muted-foreground italic">
              Nenhum regime selecionado para comparação.
            </div>
          ) : (
            simulations.map((sim, index) => (
              <div key={index} className="relative p-6 bg-card border border-border/40 rounded-xl space-y-4 group">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => removeSimulation(sim.regime_id)}
                  className="absolute top-2 right-2 h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
                
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <h4 className="font-bold">{sim.regime_name}</h4>
                </div>
                
                <div className="space-y-2 pt-2 border-t border-border/40">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Base de Cálculo Est.</span>
                    <span className="font-mono">R$ 0,00</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold pt-2 border-t border-border/10">
                    <span>Imposto Total</span>
                    <span>R$ 0,00</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex justify-between pt-6 border-t border-border/40">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </Button>
        <Button onClick={() => onNext({ tax_simulations: simulations })} className="gap-2 px-8">
          Continuar para Cenários
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default TributacaoStep;