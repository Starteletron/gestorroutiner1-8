import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

export interface ViabilityAnalysis {
  id?: string;
  project_name: string;
  client_name?: string;
  client_document?: string;
  business_name?: string;
  activity_type?: string;
  segment?: string;
  description?: string;
  city?: string;
  state?: string;
  estimated_start_date?: string;
  tax_regime?: string;
  available_capital: number;
  resource_origin?: string;
  needs_financing: boolean;
  financing_amount: number;
  current_step: number;
  progress: number;
  investments: any[];
  fixed_costs: any[];
  products_services: any[];
  receipt_forms: any[];
  tax_simulations: any[];
  scenarios: any;
  results_summary: any;
  status: "rascunho" | "aguardando_cliente" | "em_preenchimento" | "em_analise" | "em_revisao" | "concluida" | "apresentada" | "arquivada";
}

export const useViabilidade = (id?: string) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [analysis, setAnalysis] = useState<ViabilityAnalysis>({
    project_name: "",
    tax_regime: "simples_nacional",
    available_capital: 0,
    needs_financing: false,
    financing_amount: 0,
    current_step: 1,
    progress: 0,
    investments: [],
    fixed_costs: [],
    products_services: [],
    receipt_forms: [
      { type: "dinheiro", percentage: 100, delay: 0, tax: 0 }
    ],
    tax_simulations: [],
    scenarios: {
      conservador: { sales_var: -20, price_var: -5, cost_var: 10, loss_var: 5 },
      provavel: { sales_var: 0, price_var: 0, cost_var: 0, loss_var: 0 },
      otimista: { sales_var: 20, price_var: 5, cost_var: -5, loss_var: -2 }
    },
    results_summary: {},
    status: "rascunho"
  });

  useEffect(() => {
    if (id) {
      loadAnalysis(id);
    }
  }, [id]);

  const loadAnalysis = async (analysisId: string) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("viability_analyses")
        .select("*")
        .eq("id", analysisId)
        .single();

      if (error) throw error;
      if (data) {
        setAnalysis(data as any);
      }
    } catch (error: any) {
      console.error("Error loading analysis:", error);
      toast.error("Erro ao carregar análise");
    } finally {
      setLoading(false);
    }
  };

  const saveAnalysis = async (updatedData?: Partial<ViabilityAnalysis>, silent = false) => {
    try {
      setSaving(true);
      const dataToSave = { ...analysis, ...updatedData };
      
      // Calculate progress based on steps
      // Simple logic: each step contributes to progress if it has data
      const completedSteps = calculateCompletedSteps(dataToSave);
      dataToSave.progress = (completedSteps / 8) * 100;

      let result;
      if (dataToSave.id) {
        result = await supabase
          .from("viability_analyses")
          .update({
            ...dataToSave,
            updated_at: new Date().toISOString(),
            last_modified_by: user?.id
          })
          .eq("id", dataToSave.id)
          .select()
          .single();
      } else {
        // Get tenant_id from company if associated, or from some other source
        // For now, let's try to find any company the user has access to
        const { data: companies } = await supabase
          .from("companies")
          .select("tenant_id")
          .limit(1)
          .maybeSingle();

        result = await supabase
          .from("viability_analyses")
          .insert([{
            ...dataToSave,
            tenant_id: companies?.tenant_id,
            created_by: user?.id
          }])
          .select()
          .single();
      }

      if (result.error) throw result.error;
      
      setAnalysis(result.data as any);
      if (!silent) toast.success("Rascunho salvo com sucesso");
      return result.data;
    } catch (error: any) {
      console.error("Error saving analysis:", error);
      if (!silent) toast.error("Erro ao salvar rascunho");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const calculateCompletedSteps = (data: ViabilityAnalysis) => {
    let count = 0;
    if (data.project_name) count++;
    if (data.investments.length > 0) count++;
    if (data.fixed_costs.length > 0) count++;
    if (data.products_services.length > 0) count++;
    if (data.receipt_forms.length > 0) count++;
    if (data.tax_simulations.length > 0) count++;
    if (Object.keys(data.scenarios).length > 0) count++;
    if (Object.keys(data.results_summary).length > 0) count++;
    return count;
  };

  const updateField = (field: keyof ViabilityAnalysis, value: any) => {
    setAnalysis(prev => ({ ...prev, [field]: value }));
  };

  return {
    analysis,
    setAnalysis,
    loading,
    saving,
    saveAnalysis,
    updateField
  };
};
