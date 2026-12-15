import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Building2, Trash2, ExternalLink, Settings2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface FiliaisTabProps {
  companyId: string;
  empresa: any;
}

type ModuleKey = "produtos" | "movimentacoes" | "compras" | "armazens";

const STOCK_MODULES: { key: ModuleKey; label: string; description: string }[] = [
  { key: "produtos", label: "Produtos", description: "Catálogo de produtos da filial" },
  { key: "movimentacoes", label: "Movimentações de estoque", description: "Entradas, saídas e ajustes" },
  { key: "compras", label: "Compras", description: "Pedidos de compra e recebimento" },
  { key: "armazens", label: "Armazéns / Locais", description: "Zonas, corredores e prateleiras" },
];

const DEFAULT_MODULES: Record<ModuleKey, boolean> = {
  produtos: true,
  movimentacoes: true,
  compras: true,
  armazens: true,
};

export const FiliaisTab = ({ companyId, empresa }: FiliaisTabProps) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Link flow
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [hasStock, setHasStock] = useState(true);
  const [controlledByMatriz, setControlledByMatriz] = useState(true);
  const [modules, setModules] = useState<Record<ModuleKey, boolean>>({ ...DEFAULT_MODULES });

  // Configure existing branch flow
  const [configOpen, setConfigOpen] = useState(false);
  const [configBranch, setConfigBranch] = useState<{ id: string; name: string } | null>(null);
  const [configHasStock, setConfigHasStock] = useState(true);
  const [configControlled, setConfigControlled] = useState(true);
  const [configModules, setConfigModules] = useState<Record<ModuleKey, boolean>>({ ...DEFAULT_MODULES });

  const resetLinkFlow = () => {
    setStep(1);
    setSelectedCompanyId("");
    setHasStock(true);
    setControlledByMatriz(true);
    setModules({ ...DEFAULT_MODULES });
  };

  const { data: subsidiaries, isLoading } = useQuery({
    queryKey: ["company-subsidiaries", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, cnpj, status, endereco_cidade, endereco_uf")
        .eq("matriz_id", companyId)
        .order("razao_social");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const { data: availableCompanies } = useQuery({
    queryKey: ["available-subsidiaries", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, cnpj")
        .is("matriz_id", null)
        .neq("id", companyId)
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
    enabled: dialogOpen,
  });

  const applyBranchModules = async (
    branchId: string,
    enabledKeys: ModuleKey[],
    disabledKeys: ModuleKey[],
  ) => {
    if (enabledKeys.length > 0) {
      const rows = enabledKeys.map((k) => ({
        company_id: companyId,
        branch_id: branchId,
        module_key: k,
        enabled: true,
      }));
      const { error } = await (supabase as any)
        .from("branch_modules")
        .upsert(rows, { onConflict: "branch_id,module_key" });
      if (error) throw error;
    }
    if (disabledKeys.length > 0) {
      const { error } = await (supabase as any)
        .from("branch_modules")
        .delete()
        .eq("branch_id", branchId)
        .in("module_key", disabledKeys);
      if (error) throw error;
    }
  };

  const addSubsidiaryMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompanyId) throw new Error("Selecione uma empresa");
      const { error } = await supabase
        .from("companies")
        .update({ matriz_id: companyId })
        .eq("id", selectedCompanyId);
      if (error) throw error;

      const enabled: ModuleKey[] = hasStock && controlledByMatriz
        ? (Object.keys(modules) as ModuleKey[]).filter((k) => modules[k])
        : [];
      const disabled: ModuleKey[] = (Object.keys(modules) as ModuleKey[]).filter(
        (k) => !enabled.includes(k),
      );
      await applyBranchModules(selectedCompanyId, enabled, disabled);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-subsidiaries", companyId] });
      queryClient.invalidateQueries({ queryKey: ["available-subsidiaries", companyId] });
      queryClient.invalidateQueries({ queryKey: ["branch-list"] });
      queryClient.invalidateQueries({ queryKey: ["all-branch-modules"] });
      toast.success("Filial vinculada com sucesso!");
      setDialogOpen(false);
      resetLinkFlow();
    },
    onError: (e: any) => {
      toast.error(e?.message || "Erro ao vincular filial");
    },
  });

  const removeSubsidiaryMutation = useMutation({
    mutationFn: async (subsidiaryId: string) => {
      const { error } = await supabase
        .from("companies")
        .update({ matriz_id: null })
        .eq("id", subsidiaryId);
      if (error) throw error;
      await (supabase as any)
        .from("branch_modules")
        .delete()
        .eq("branch_id", subsidiaryId)
        .eq("company_id", companyId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-subsidiaries", companyId] });
      queryClient.invalidateQueries({ queryKey: ["available-subsidiaries", companyId] });
      queryClient.invalidateQueries({ queryKey: ["branch-list"] });
      queryClient.invalidateQueries({ queryKey: ["all-branch-modules"] });
      toast.success("Filial desvinculada!");
    },
    onError: () => {
      toast.error("Erro ao desvincular filial");
    },
  });

  // Load existing modules for the branch when opening config
  useEffect(() => {
    if (!configOpen || !configBranch) return;
    (async () => {
      const { data, error } = await (supabase as any)
        .from("branch_modules")
        .select("module_key, enabled")
        .eq("company_id", companyId)
        .eq("branch_id", configBranch.id);
      if (error) {
        toast.error("Erro ao carregar configuração da filial");
        return;
      }
      const existing = new Set(
        (data || []).filter((r: any) => r.enabled).map((r: any) => r.module_key as ModuleKey),
      );
      const anyEnabled = existing.size > 0;
      setConfigHasStock(anyEnabled);
      setConfigControlled(anyEnabled);
      setConfigModules({
        produtos: anyEnabled ? existing.has("produtos") : true,
        movimentacoes: anyEnabled ? existing.has("movimentacoes") : true,
        compras: anyEnabled ? existing.has("compras") : true,
        armazens: anyEnabled ? existing.has("armazens") : true,
      });
    })();
  }, [configOpen, configBranch, companyId]);

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      if (!configBranch) return;
      const enabled: ModuleKey[] = configHasStock && configControlled
        ? (Object.keys(configModules) as ModuleKey[]).filter((k) => configModules[k])
        : [];
      const disabled: ModuleKey[] = (Object.keys(configModules) as ModuleKey[]).filter(
        (k) => !enabled.includes(k),
      );
      await applyBranchModules(configBranch.id, enabled, disabled);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branch-list"] });
      queryClient.invalidateQueries({ queryKey: ["all-branch-modules"] });
      toast.success("Configuração atualizada!");
      setConfigOpen(false);
      setConfigBranch(null);
    },
    onError: (e: any) => {
      toast.error(e?.message || "Erro ao salvar configuração");
    },
  });

  const isSubsidiary = !!empresa?.matriz_id;

  const renderStockConfigFields = (
    hasStockVal: boolean,
    setHasStockVal: (v: boolean) => void,
    controlledVal: boolean,
    setControlledVal: (v: boolean) => void,
    modulesVal: Record<ModuleKey, boolean>,
    setModulesVal: (v: Record<ModuleKey, boolean>) => void,
  ) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <p className="font-medium text-sm">Esta filial possui estoque próprio?</p>
          <p className="text-xs text-muted-foreground">
            Marque se a filial mantém produtos em estoque.
          </p>
        </div>
        <Switch checked={hasStockVal} onCheckedChange={setHasStockVal} />
      </div>

      {hasStockVal && (
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="font-medium text-sm">O estoque é controlado pela matriz?</p>
            <p className="text-xs text-muted-foreground">
              Se sim, o armazém da filial aparecerá em Gestão de Armazém.
            </p>
          </div>
          <Switch checked={controlledVal} onCheckedChange={setControlledVal} />
        </div>
      )}

      {hasStockVal && controlledVal && (
        <div className="rounded-lg border p-3 space-y-3">
          <p className="text-sm font-medium">Módulos habilitados para a filial</p>
          {STOCK_MODULES.map((m) => (
            <div key={m.key} className="flex items-start gap-3">
              <Checkbox
                id={`mod-${m.key}`}
                checked={modulesVal[m.key]}
                onCheckedChange={(checked) =>
                  setModulesVal({ ...modulesVal, [m.key]: checked === true })
                }
              />
              <div className="grid gap-0.5">
                <Label htmlFor={`mod-${m.key}`} className="text-sm cursor-pointer">
                  {m.label}
                </Label>
                <span className="text-xs text-muted-foreground">{m.description}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">Filiais</CardTitle>
        {!isSubsidiary && (
          <Dialog
            open={dialogOpen}
            onOpenChange={(o) => {
              setDialogOpen(o);
              if (!o) resetLinkFlow();
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm" className="btn-gold">
                <Plus className="h-4 w-4 mr-2" />
                Vincular Filial
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {step === 1 ? "Vincular Empresa como Filial" : "Configurar Filial"}
                </DialogTitle>
              </DialogHeader>

              {step === 1 && (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Selecione uma empresa já cadastrada no sistema para vinculá-la como filial desta matriz.
                  </p>
                  <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecionar empresa" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableCompanies?.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.razao_social} ({company.cnpj})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {availableCompanies?.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-2">
                      Não há empresas disponíveis para vincular.
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button
                      onClick={() => setStep(2)}
                      disabled={!selectedCompanyId}
                    >
                      Avançar
                    </Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  {renderStockConfigFields(
                    hasStock,
                    setHasStock,
                    controlledByMatriz,
                    setControlledByMatriz,
                    modules,
                    setModules,
                  )}
                  <div className="flex justify-between gap-2">
                    <Button variant="outline" onClick={() => setStep(1)}>
                      Voltar
                    </Button>
                    <Button
                      onClick={() => addSubsidiaryMutation.mutate()}
                      disabled={addSubsidiaryMutation.isPending}
                    >
                      {addSubsidiaryMutation.isPending ? "Vinculando..." : "Concluir vínculo"}
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>
      <CardContent>
        {isSubsidiary && (
          <div className="mb-4 p-4 bg-muted rounded-lg">
            <p className="text-sm text-muted-foreground">
              Esta empresa está vinculada como filial de outra matriz. Para gerenciar filiais, acesse a empresa matriz.
            </p>
          </div>
        )}

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : !subsidiaries?.length ? (
          <p className="text-center text-muted-foreground py-8">
            {isSubsidiary
              ? "Esta empresa é uma filial e não pode ter suas próprias filiais."
              : "Nenhuma filial vinculada. Clique em \"Vincular Filial\" para adicionar."}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {subsidiaries.map((subsidiary) => (
              <Card key={subsidiary.id}>
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                      <div>
                        <p className="font-medium">{subsidiary.razao_social}</p>
                        <p className="text-sm text-muted-foreground font-mono">{subsidiary.cnpj}</p>
                        {subsidiary.endereco_cidade && (
                          <p className="text-sm text-muted-foreground">
                            {subsidiary.endereco_cidade}/{subsidiary.endereco_uf}
                          </p>
                        )}
                        <Badge
                          variant={subsidiary.status === "ativo" ? "default" : "secondary"}
                          className="mt-2"
                        >
                          {subsidiary.status === "ativo" ? "Ativo" : "Inativo"}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Configurar estoque"
                        onClick={() => {
                          setConfigBranch({ id: subsidiary.id, name: subsidiary.razao_social });
                          setConfigOpen(true);
                        }}
                      >
                        <Settings2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => navigate(`/app/empresas/${subsidiary.id}`)}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Desvincular filial?</AlertDialogTitle>
                            <AlertDialogDescription>
                              A empresa continuará no sistema, mas não será mais considerada uma filial desta matriz.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => removeSubsidiaryMutation.mutate(subsidiary.id)}>
                              Confirmar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Configure existing branch dialog */}
        <Dialog
          open={configOpen}
          onOpenChange={(o) => {
            setConfigOpen(o);
            if (!o) setConfigBranch(null);
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                Configurar estoque — {configBranch?.name}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {renderStockConfigFields(
                configHasStock,
                setConfigHasStock,
                configControlled,
                setConfigControlled,
                configModules,
                setConfigModules,
              )}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfigOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  onClick={() => saveConfigMutation.mutate()}
                  disabled={saveConfigMutation.isPending}
                >
                  {saveConfigMutation.isPending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};
