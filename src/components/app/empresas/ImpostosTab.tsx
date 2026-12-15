import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Receipt } from "lucide-react";

interface ImpostosTabProps {
  companyId: string;
  isMei?: boolean;
}

interface Tax {
  id: string;
  codigo: string;
  nome: string;
  tipo: string;
  periodicidade: string;
  vencimento_padrao: number | null;
  descricao: string | null;
  is_declaracao?: boolean | null;
}

interface CompanyTax {
  id: string;
  company_id: string;
  tax_id: string;
  habilitado: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  federal: "Federais",
  estadual: "Estaduais",
  municipal: "Municipais",
  folha: "Encargos de Folha",
};

const TYPE_ORDER = ["federal", "estadual", "municipal", "folha"];

export function ImpostosTab({ companyId, isMei }: ImpostosTabProps) {
  const queryClient = useQueryClient();
  const [selectedTaxes, setSelectedTaxes] = useState<Set<string>>(new Set());
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch all taxes from catalog
  const { data: catalog, isLoading: loadingCatalog } = useQuery({
    queryKey: ["tax-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tax_catalog")
        .select("*")
        .eq("ativo", true)
        .order("tipo")
        .order("nome");
      
      if (error) throw error;
      return data as Tax[];
    },
  });

  // Fetch company's current taxes
  const { data: companyTaxes, isLoading: loadingCompanyTaxes } = useQuery({
    queryKey: ["company-taxes", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select("*")
        .eq("company_id", companyId);
      
      if (error) throw error;
      return data as CompanyTax[];
    },
    enabled: !!companyId,
  });

  // Initialize selected taxes when data loads
  useEffect(() => {
    if (companyTaxes) {
      const enabled = new Set(
        companyTaxes
          .filter(ct => ct.habilitado)
          .map(ct => ct.tax_id)
      );
      setSelectedTaxes(enabled);
      setHasChanges(false);
    }
  }, [companyTaxes]);

  const handleToggle = (taxId: string) => {
    setSelectedTaxes(prev => {
      const next = new Set(prev);
      if (next.has(taxId)) {
        next.delete(taxId);
      } else {
        next.add(taxId);
      }
      return next;
    });
    setHasChanges(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const toInsert: { company_id: string; tax_id: string; habilitado: boolean }[] = [];
      const toUpdate: { id: string; habilitado: boolean }[] = [];
      
      catalog?.forEach(tax => {
        const isSelected = selectedTaxes.has(tax.id);
        const existing = companyTaxes?.find(ct => ct.tax_id === tax.id);
        
        if (existing) {
          if (existing.habilitado !== isSelected) {
            toUpdate.push({ id: existing.id, habilitado: isSelected });
          }
        } else if (isSelected) {
          toInsert.push({
            company_id: companyId,
            tax_id: tax.id,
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

      toast.success("Impostos salvos com sucesso!");
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: ["company-taxes", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar impostos");
    } finally {
      setIsSaving(false);
    }
  };

  // Filter out declarations - they are managed in ObrigacoesTab
  const regularTaxes = catalog?.filter(t => !t.is_declaracao) || [];

  const groupedByType = regularTaxes.reduce((acc, tax) => {
    if (!acc[tax.tipo]) {
      acc[tax.tipo] = [];
    }
    acc[tax.tipo].push(tax);
    return acc;
  }, {} as Record<string, Tax[]>);

  if (loadingCatalog || loadingCompanyTaxes) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">
            {selectedTaxes.size} imposto(s) selecionado(s)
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
          Salvar
        </Button>
      </div>

      {/* Regular taxes by type */}
      <div className="grid gap-4">
        {TYPE_ORDER.map(tipo => {
          const taxes = groupedByType[tipo];
          if (!taxes?.length) return null;

          return (
            <Card key={tipo}>
              <CardHeader className="py-3">
                <CardTitle className="text-base flex items-center justify-between">
                  {TYPE_LABELS[tipo]}
                  <Badge variant="outline">
                    {taxes.filter(t => selectedTaxes.has(t.id)).length}/{taxes.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="py-2">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {taxes.map(tax => (
                    <label
                      key={tax.id}
                      className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <Checkbox
                        checked={selectedTaxes.has(tax.id)}
                        onCheckedChange={() => handleToggle(tax.id)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{tax.nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {tax.periodicidade}
                          {tax.vencimento_padrao && ` • Dia ${tax.vencimento_padrao}`}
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
    </div>
  );
}
