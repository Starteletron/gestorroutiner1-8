import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Save, FileCheck, Workflow, CalendarCheck, DollarSign, ShoppingCart } from "lucide-react";

// Definição das abas configuráveis do módulo Financeiro
export const FINANCIAL_TABS = [
  { key: "fin_dashboard", label: "Fluxo de Caixa (Resumo)" },
  { key: "fin_transacoes", label: "Lançamentos (Resumo)" },
  { key: "fin_producao", label: "Produção" },
  { key: "fin_pendencias", label: "Pendências" },
  { key: "fin_pedidos_site", label: "Pedidos / Emissão NF" },
  { key: "fin_emissao_nfe", label: "Emitir NF-e" },
  { key: "fin_investimentos", label: "Investimentos" },
  { key: "fin_contas", label: "Contas a Pagar" },
  { key: "fin_despesas_fixas", label: "Despesas Fixas" },
  { key: "fin_pdv_vendas", label: "PDV - Vendas" },
  { key: "fin_pdv_estoque", label: "PDV - Estoque" },
  { key: "fin_categorias", label: "Categorias" },
  { key: "fin_planejamento", label: "Planejamento" },
  { key: "fin_clientes", label: "Clientes" },
] as const;

export const PDV_TABS = [
  { key: "pdv_habilitado_vendas", label: "PDV - Vendas" },
  { key: "pdv_habilitado_clientes", label: "PDV - Clientes" },
  { key: "pdv_habilitado_entregas", label: "PDV - Entregas" },
  { key: "pdv_habilitado_vendedores", label: "PDV - Vendedores" },
  { key: "pdv_habilitado_analytics", label: "PDV - Índices" },
  { key: "pdv_habilitado_historico", label: "PDV - Histórico" },
  { key: "pdv_habilitado_pedidos_site", label: "PDV - Pedidos do Site" },
  { key: "pdv_habilitado_filiais", label: "PDV - Filiais" },
] as const;

export type FinancialTabKey = (typeof FINANCIAL_TABS)[number]["key"];
export type PdvTabKey = (typeof PDV_TABS)[number]["key"];

interface ObrigacoesTabProps {
  companyId: string;
  view?: "obrigacoes" | "rotina";
}

interface Obligation {
  id: string;
  codigo: string;
  nome: string;
  departamento: string;
  periodicidade: string;
  vencimento_padrao: number | null;
  descricao: string | null;
}

interface CompanyObligation {
  id: string;
  company_id: string;
  obligation_id: string;
  habilitada: boolean;
}

interface FiscalStep {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
  ativo: boolean;
}

interface StepConfig {
  id: string;
  step_id: string;
  habilitada: boolean;
}

interface AnnualDeclaration {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  vencimento_padrao: number | null;
}

interface CompanyTax {
  id: string;
  tax_id: string;
  habilitado: boolean;
}

const DEPARTMENT_LABELS: Record<string, string> = {
  fiscal: "Fiscal",
  dp: "Departamento Pessoal",
  contabil: "Contábil",
  financeiro: "Financeiro",
  processual: "Processual",
};

const DEPARTMENT_ORDER = ["fiscal", "dp", "contabil", "financeiro", "processual"];

export function ObrigacoesTab({ companyId, view = "obrigacoes" }: ObrigacoesTabProps) {
  const queryClient = useQueryClient();
  const [selectedObligations, setSelectedObligations] = useState<Set<string>>(new Set());
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Fiscal routine steps state
  const [enabledSteps, setEnabledSteps] = useState<Set<string>>(new Set());
  const [hasStepChanges, setHasStepChanges] = useState(false);
  const [isSavingSteps, setIsSavingSteps] = useState(false);
  
  // Financial tabs state
  const [enabledFinTabs, setEnabledFinTabs] = useState<Set<string>>(new Set());
  const [hasFinTabChanges, setHasFinTabChanges] = useState(false);
  const [isSavingFinTabs, setIsSavingFinTabs] = useState(false);

  // PDV tabs state
  const [enabledPdvTabs, setEnabledPdvTabs] = useState<Set<string>>(new Set());
  const [hasPdvTabChanges, setHasPdvTabChanges] = useState(false);
  const [isSavingPdvTabs, setIsSavingPdvTabs] = useState(false);

  // Annual declarations state
  const [selectedDeclarations, setSelectedDeclarations] = useState<Set<string>>(new Set());
  const [hasDeclarationChanges, setHasDeclarationChanges] = useState(false);
  const [isSavingDeclarations, setIsSavingDeclarations] = useState(false);

  // Fetch company configuracoes for financial tabs
  const { data: companyConfig } = useQuery({
    queryKey: ["company-config-obrigacoes", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data?.configuracoes as Record<string, any> | null;
    },
    enabled: !!companyId,
  });
  const { data: catalog, isLoading: loadingCatalog } = useQuery({
    queryKey: ["obligation-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obligation_catalog")
        .select("*")
        .eq("ativo", true)
        .order("departamento")
        .order("nome");
      
      if (error) throw error;
      return data as Obligation[];
    },
  });

  // Fetch company's current obligations
  const { data: companyObligations, isLoading: loadingCompanyObs } = useQuery({
    queryKey: ["company-obligations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_obligations")
        .select("*")
        .eq("company_id", companyId);
      
      if (error) throw error;
      return data as CompanyObligation[];
    },
    enabled: !!companyId,
  });

  // Fetch all fiscal steps from catalog
  const { data: fiscalSteps, isLoading: loadingSteps } = useQuery({
    queryKey: ["fiscal-routine-steps"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_routine_steps")
        .select("*")
        .eq("ativo", true)
        .order("ordem");
      if (error) throw error;
      return data as FiscalStep[];
    },
  });

  // Fetch company's step configuration
  const { data: stepConfigs } = useQuery({
    queryKey: ["company-fiscal-config", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fiscal_config")
        .select("*")
        .eq("company_id", companyId);
      if (error) throw error;
      return data as StepConfig[];
    },
    enabled: !!companyId,
  });

  // Fetch annual declarations from tax_catalog
  const { data: annualDeclarations, isLoading: loadingDeclarations } = useQuery({
    queryKey: ["annual-declarations-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tax_catalog")
        .select("id, codigo, nome, descricao, vencimento_padrao")
        .eq("ativo", true)
        .eq("is_declaracao", true)
        .order("nome");
      
      if (error) throw error;
      return data as AnnualDeclaration[];
    },
  });

  // Fetch company's enabled taxes (for declarations)
  const { data: companyTaxes, isLoading: loadingCompanyTaxes } = useQuery({
    queryKey: ["company-taxes", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select("id, tax_id, habilitado")
        .eq("company_id", companyId);
      
      if (error) throw error;
      return data as CompanyTax[];
    },
    enabled: !!companyId,
  });

  // Initialize selected obligations when data loads
  useEffect(() => {
    if (companyObligations) {
      const enabled = new Set(
        companyObligations
          .filter(co => co.habilitada)
          .map(co => co.obligation_id)
      );
      setSelectedObligations(enabled);
      setHasChanges(false);
    }
  }, [companyObligations]);

  // Initialize enabled steps from config and ensure all steps have config entries
  // Steps are ONLY enabled if explicitly configured as habilitada = true
  useEffect(() => {
    if (fiscalSteps && fiscalSteps.length > 0) {
      const configs = stepConfigs || [];
      
      const enabled = new Set(
        configs
          .filter(c => c.habilitada === true)
          .map(c => c.step_id)
      );
      setEnabledSteps(enabled);
      
      // Check for missing configs and create them (as disabled by default)
      const configuredStepIds = new Set(configs.map(c => c.step_id));
      const missingSteps = fiscalSteps.filter(step => !configuredStepIds.has(step.id));
      
      if (missingSteps.length > 0) {
        // Create missing configs in background
        const createMissingConfigs = async () => {
          for (const step of missingSteps) {
            const { error } = await supabase
              .from("company_fiscal_config")
              .upsert({
                company_id: companyId,
                step_id: step.id,
                habilitada: false,
              }, {
                onConflict: "company_id,step_id",
                ignoreDuplicates: true,
              });
            
            if (error) {
              console.error("Error creating config for step:", step.codigo, error);
            }
          }
          
          queryClient.invalidateQueries({ queryKey: ["company-fiscal-config", companyId] });
        };
        createMissingConfigs();
      }
    } else if (!stepConfigs) {
      // No configs = no steps enabled by default
      setEnabledSteps(new Set());
    }
  }, [stepConfigs, fiscalSteps, companyId, queryClient]);

  // Initialize selected declarations when data loads
  useEffect(() => {
    if (companyTaxes && annualDeclarations) {
      const declarationIds = new Set(annualDeclarations.map(d => d.id));
      const enabled = new Set(
        companyTaxes
          .filter(ct => ct.habilitado && declarationIds.has(ct.tax_id))
          .map(ct => ct.tax_id)
      );
      setSelectedDeclarations(enabled);
      setHasDeclarationChanges(false);
    }
  }, [companyTaxes, annualDeclarations]);

  // Initialize enabled financial and PDV tabs from company config
  useEffect(() => {
    if (companyConfig) {
      const finEnabled = new Set<string>();
      FINANCIAL_TABS.forEach(tab => {
        // Default to true if key doesn't exist (backward compat)
        if (companyConfig[tab.key] !== false) {
          finEnabled.add(tab.key);
        }
      });
      setEnabledFinTabs(finEnabled);
      setHasFinTabChanges(false);

      const pdvEnabled = new Set<string>();
      PDV_TABS.forEach(tab => {
        // Default to true if key doesn't exist
        if (companyConfig[tab.key] !== false) {
          pdvEnabled.add(tab.key);
        }
      });
      setEnabledPdvTabs(pdvEnabled);
      setHasPdvTabChanges(false);
    }
  }, [companyConfig]);

  const handleToggle = (obligationId: string) => {
    setSelectedObligations(prev => {
      const next = new Set(prev);
      if (next.has(obligationId)) {
        next.delete(obligationId);
      } else {
        next.add(obligationId);
      }
      return next;
    });
    setHasChanges(true);
  };

  const handleToggleStep = (stepId: string) => {
    const newEnabled = new Set(enabledSteps);
    if (newEnabled.has(stepId)) {
      newEnabled.delete(stepId);
    } else {
      newEnabled.add(stepId);
    }
    setEnabledSteps(newEnabled);
    setHasStepChanges(true);
  };

  const handleToggleDeclaration = (declarationId: string) => {
    setSelectedDeclarations(prev => {
      const next = new Set(prev);
      if (next.has(declarationId)) {
        next.delete(declarationId);
      } else {
        next.add(declarationId);
      }
      return next;
    });
    setHasDeclarationChanges(true);
  };

  const handleSaveDeclarations = async () => {
    setIsSavingDeclarations(true);
    try {
      const toInsert: { company_id: string; tax_id: string; habilitado: boolean }[] = [];
      const toUpdate: { id: string; habilitado: boolean }[] = [];
      
      annualDeclarations?.forEach(declaration => {
        const isSelected = selectedDeclarations.has(declaration.id);
        const existing = companyTaxes?.find(ct => ct.tax_id === declaration.id);
        
        if (existing) {
          if (existing.habilitado !== isSelected) {
            toUpdate.push({ id: existing.id, habilitado: isSelected });
          }
        } else if (isSelected) {
          toInsert.push({
            company_id: companyId,
            tax_id: declaration.id,
            habilitado: true,
          });
        }
      });

      if (toInsert.length > 0) {
        const { error } = await supabase.from("company_taxes").insert(toInsert);
        if (error) throw error;
      }

      for (const update of toUpdate) {
        const { error } = await supabase
          .from("company_taxes")
          .update({ habilitado: update.habilitado })
          .eq("id", update.id);
        if (error) throw error;
      }

      toast.success("Declarações anuais salvas com sucesso!");
      setHasDeclarationChanges(false);
      queryClient.invalidateQueries({ queryKey: ["company-taxes", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar declarações");
    } finally {
      setIsSavingDeclarations(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const toInsert: { company_id: string; obligation_id: string; habilitada: boolean }[] = [];
      const toUpdate: { id: string; habilitada: boolean }[] = [];
      
      catalog?.forEach(obligation => {
        const isSelected = selectedObligations.has(obligation.id);
        const existing = companyObligations?.find(co => co.obligation_id === obligation.id);
        
        if (existing) {
          if (existing.habilitada !== isSelected) {
            toUpdate.push({ id: existing.id, habilitada: isSelected });
          }
        } else if (isSelected) {
          toInsert.push({
            company_id: companyId,
            obligation_id: obligation.id,
            habilitada: true,
          });
        }
      });

      if (toInsert.length > 0) {
        const { error } = await supabase.from("company_obligations").insert(toInsert);
        if (error) throw error;
      }

      for (const update of toUpdate) {
        const { error } = await supabase
          .from("company_obligations")
          .update({ habilitada: update.habilitada })
          .eq("id", update.id);
        if (error) throw error;
      }

      toast.success("Obrigações salvas com sucesso!");
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: ["company-obligations", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar obrigações");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSteps = async () => {
    if (!fiscalSteps) return;
    setIsSavingSteps(true);

    try {
      for (const step of fiscalSteps) {
        const habilitada = enabledSteps.has(step.id);
        
        const { error } = await supabase
          .from("company_fiscal_config")
          .upsert({
            company_id: companyId,
            step_id: step.id,
            habilitada,
          }, {
            onConflict: "company_id,step_id",
          });

        if (error) throw error;
      }

      queryClient.invalidateQueries({ queryKey: ["company-fiscal-config", companyId] });
      setHasStepChanges(false);
      toast.success("Configuração de etapas salva com sucesso!");
    } catch (error) {
      console.error("Error saving config:", error);
      toast.error("Erro ao salvar configuração de etapas");
    } finally {
      setIsSavingSteps(false);
    }
  };

  const handleToggleFinTab = (tabKey: string) => {
    setEnabledFinTabs(prev => {
      const next = new Set(prev);
      if (next.has(tabKey)) {
        next.delete(tabKey);
      } else {
        next.add(tabKey);
      }
      return next;
    });
    setHasFinTabChanges(true);
  };

  const handleTogglePdvTab = (tabKey: string) => {
    setEnabledPdvTabs(prev => {
      const next = new Set(prev);
      if (next.has(tabKey)) {
        next.delete(tabKey);
      } else {
        next.add(tabKey);
      }
      return next;
    });
    setHasPdvTabChanges(true);
  };

  const handleSaveFinTabs = async () => {
    setIsSavingFinTabs(true);
    try {
      const updates: Record<string, boolean> = {};
      FINANCIAL_TABS.forEach(tab => {
        updates[tab.key] = enabledFinTabs.has(tab.key);
      });

      const { error } = await supabase
        .from("companies")
        .update({
          configuracoes: {
            ...(companyConfig || {}),
            ...updates,
          },
        })
        .eq("id", companyId);

      if (error) throw error;

      toast.success("Configuração de abas financeiras salva com sucesso!");
      setHasFinTabChanges(false);
      queryClient.invalidateQueries({ queryKey: ["company-config-obrigacoes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["companies-financeiro-list"] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar configuração");
    } finally {
      setIsSavingFinTabs(false);
    }
  };

  const handleSavePdvTabs = async () => {
    setIsSavingPdvTabs(true);
    try {
      const updates: Record<string, boolean> = {};
      PDV_TABS.forEach(tab => {
        updates[tab.key] = enabledPdvTabs.has(tab.key);
      });

      const { error } = await supabase
        .from("companies")
        .update({
          configuracoes: {
            ...(companyConfig || {}),
            ...updates,
          },
        })
        .eq("id", companyId);

      if (error) throw error;

      toast.success("Configuração de abas do PDV salva com sucesso!");
      setHasPdvTabChanges(false);
      queryClient.invalidateQueries({ queryKey: ["company-config-obrigacoes", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar configuração");
    } finally {
      setIsSavingPdvTabs(false);
    }
  };

  const groupedByDepartment = catalog?.reduce((acc, obligation) => {
    if (!acc[obligation.departamento]) {
      acc[obligation.departamento] = [];
    }
    acc[obligation.departamento].push(obligation);
    return acc;
  }, {} as Record<string, Obligation[]>) || {};

  if (loadingCatalog || loadingCompanyObs || loadingSteps || loadingDeclarations || loadingCompanyTaxes) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (view === "rotina") {
    return (
      <Tabs defaultValue="rotina-fiscal" className="space-y-4">
        <TabsList>
          <TabsTrigger value="rotina-fiscal" className="gap-2">
            <Workflow className="h-4 w-4" />
            Rotina Fiscal
          </TabsTrigger>
          <TabsTrigger value="rotina-financeira" className="gap-2">
            <DollarSign className="h-4 w-4" />
            Rotina Financeira
          </TabsTrigger>
        </TabsList>

        {/* Rotina Fiscal */}
        <TabsContent value="rotina-fiscal" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Configuração de Etapas</CardTitle>
                <CardDescription>
                  Selecione quais etapas do fluxo fiscal se aplicam a esta empresa
                </CardDescription>
              </div>
              <Button
                onClick={handleSaveSteps}
                disabled={!hasStepChanges || isSavingSteps}
                className="btn-gold"
              >
                {isSavingSteps ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Salvar Configuração
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {fiscalSteps?.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-start gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <Checkbox
                      id={`step-${step.id}`}
                      checked={enabledSteps.has(step.id)}
                      onCheckedChange={() => handleToggleStep(step.id)}
                    />
                    <div className="flex-1">
                      <label
                        htmlFor={`step-${step.id}`}
                        className="font-medium cursor-pointer flex items-center gap-2"
                      >
                        <span className="text-xs bg-muted px-2 py-0.5 rounded">
                          {step.ordem}
                        </span>
                        {step.nome}
                      </label>
                      {step.descricao && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {step.descricao}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Rotina Financeira */}
        <TabsContent value="rotina-financeira" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Abas do Módulo Financeiro</CardTitle>
                <CardDescription>
                  Selecione quais abas devem aparecer no módulo financeiro desta empresa
                </CardDescription>
              </div>
              <Button
                onClick={handleSaveFinTabs}
                disabled={!hasFinTabChanges || isSavingFinTabs}
                className="btn-gold"
              >
                {isSavingFinTabs ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Salvar Configuração
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {FINANCIAL_TABS.map((tab) => (
                  <label
                    key={tab.key}
                    className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                  >
                    <Checkbox
                      checked={enabledFinTabs.has(tab.key)}
                      onCheckedChange={() => handleToggleFinTab(tab.key)}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{tab.label}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                <p className="text-xs text-muted-foreground">
                  <strong>Nota:</strong> As abas "Rotina", "PDV" e "Notas Emitidas" são controladas por outras configurações (módulos da empresa).
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <Tabs defaultValue="obrigacoes" className="space-y-4">
      <TabsList>
        <TabsTrigger value="obrigacoes" className="gap-2">
          <FileCheck className="h-4 w-4" />
          Obrigações
        </TabsTrigger>
      </TabsList>


      {/* Obrigações Sub-Tab */}
      <TabsContent value="obrigacoes" className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              {selectedObligations.size} obrigação(ões) selecionada(s)
            </span>
          </div>
          <Button 
            className="btn-gold" 
            onClick={handleSave} 
            disabled={!hasChanges || isSaving}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar Obrigações
          </Button>
        </div>

        <div className="grid gap-4">
          {DEPARTMENT_ORDER.map(dept => {
            const obligations = groupedByDepartment[dept];
            if (!obligations?.length) return null;

            return (
              <Card key={dept}>
                <CardHeader className="py-3">
                  <CardTitle className="text-base flex items-center justify-between">
                    {DEPARTMENT_LABELS[dept]}
                    <Badge variant="outline">
                      {obligations.filter(o => selectedObligations.has(o.id)).length}/{obligations.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="py-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {obligations.map(obligation => (
                      <label
                        key={obligation.id}
                        className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                      >
                        <Checkbox
                          checked={selectedObligations.has(obligation.id)}
                          onCheckedChange={() => handleToggle(obligation.id)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{obligation.nome}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {obligation.periodicidade}
                            {obligation.vencimento_padrao && ` • Dia ${obligation.vencimento_padrao}`}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </TabsContent>

    </Tabs>
  );
}
